import { randomBytes } from 'node:crypto';
import { db } from '../lib/db.js';
import { POOL, COUNTDOWN, GRACE, endOf, stage, ranking, score } from '../public/rules.js';

const ABC = 'abcdefghjkmnpqrstuvwxyz23456789';
const rnd = n => [...randomBytes(n)].map(b => ABC[b % ABC.length]).join('');
const fail = (status, msg) => { throw Object.assign(new Error(msg), { status }); };
const num = (v, lo, hi, d) => (v !== undefined && Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : d);
const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u200b-\u200f\u2028-\u202e]/g, ' ').replace(/\s+/g, ' ').trim().split(/(?:)/u).slice(0, n).join('').trim();
const MAX_PLAYERS = 400;

async function game(q, id) {
  const g = (await q('SELECT id, key, data FROM sw_games WHERE id=$1', [text(id, 12)])).rows[0];
  if (!g) fail(404, 'Игра не найдена');
  return g;
}
const players = async (q, id) => (await q('SELECT id, name, bot, race, dist, total, lvl, seen FROM sw_players WHERE game=$1 ORDER BY joined, id', [id])).rows
  .map(p => ({ ...p, seen: +p.seen }));

async function auth(q, b) {
  const g = await game(q, b.g);
  if (!b.key || g.key !== b.key) fail(403, 'Нет доступа к пульту ведущего');
  return g;
}
const save = (q, id, d) => q('UPDATE sw_games SET data=$2 WHERE id=$1', [id, JSON.stringify(d)]);

const actions = {
  async create(q, b) {
    await q(`DELETE FROM sw_games WHERE created < now() - interval '30 days'`);
    const id = rnd(5), key = rnd(24);
    const d = { title: text(b.title, 60) || 'Новогодний заплыв', dur: 60, sens: 1, rounds: 1, n: 0, race: null };
    await q('INSERT INTO sw_games(id, key, data) VALUES($1,$2,$3)', [id, key, JSON.stringify(d)]);
    return { id, key };
  },

  // Кто успел войти до свистка, тот плывёт.
  async join(q, b, now) {
    const name = text(b.name, 16), id = rnd(8), token = rnd(20);
    if (!name) fail(400, 'Напиши имя');
    const g = await game(q, b.g), r = g.data.race, bot = !!b.bot && b.key === g.key;
    const ok = await q(`INSERT INTO sw_players(id, game, token, name, bot, joined, seen, race)
      SELECT $1,$2,$3,$4,$5,$6,$6,$7 WHERE (SELECT count(*) FROM sw_players WHERE game=$2) < $8 RETURNING id`,
      [id, g.id, token, name, bot, now, r && now < r.startAt ? r.n : 0, MAX_PLAYERS]);
    if (!ok.rows.length) fail(409, 'Все места заняты');
    return { id, token, now: Date.now() };
  },

  async beat(q, b, now) {
    const r = await q('UPDATE sw_players SET seen=$3 WHERE id=$1 AND token=$2 RETURNING id', [text(b.id, 12), text(b.token, 30), now]);
    if (!r.rows.length) fail(410, 'Регистрация сброшена');
    return { now: Date.now() };
  },

  // Метры с телефона раз в 2 секунды. Один запрос к базе: запись, защита от читерства и место в ответ.
  async swim(q, b, now) {
    const { rows } = await q(`WITH u AS (
        UPDATE sw_players p SET seen=$6::bigint, lvl=$5::real,
          dist=GREATEST(p.dist, LEAST($4::real, $7::real, ($7::real / (g.data->'race'->>'dur')::real / 1000) *
            GREATEST(0, LEAST($6::bigint, (g.data->'race'->>'startAt')::bigint + (g.data->'race'->>'dur')::int * 1000, COALESCE((g.data->'race'->>'endAt')::bigint, $6::bigint))
              - (g.data->'race'->>'startAt')::bigint + 900)::real))
        FROM sw_games g
        WHERE p.id=$1 AND p.token=$2 AND g.id=p.game AND p.race=$3::int AND (g.data->'race'->>'n')::int=$3::int
          AND (g.data->'race'->>'startAt')::bigint = $9::bigint
          AND $6::bigint < LEAST((g.data->'race'->>'startAt')::bigint + (g.data->'race'->>'dur')::int * 1000, COALESCE((g.data->'race'->>'endAt')::bigint, $6::bigint + 1)) + $8::int
        RETURNING p.id, p.game, p.dist)
      SELECT u.dist, 1 + (SELECT count(*)::int FROM sw_players o WHERE o.game=u.game AND o.race=$3::int AND o.dist > u.dist AND o.id <> u.id) AS place FROM u`,
      [text(b.id, 12), text(b.token, 30), Math.round(num(b.n, 0, 999, 0)), num(b.dist, 0, POOL, 0), num(b.lvl, 0, 1, 0), now, POOL, GRACE + 500, Math.round(num(b.at, 0, 1e15, 0))]);
    if (!rows.length) fail(409, 'Раунд закончился');
    return { now: Date.now(), place: rows[0].place };
  },

  async settings(q, b) {
    const g = await auth(q, b), d = g.data;
    d.dur = Math.round(num(b.dur, 10, 120, d.dur)); d.sens = Math.round(num(b.sens, 1, 3, d.sens)); d.rounds = Math.round(num(b.rounds, 1, 3, d.rounds));
    if (d.race) d.race.of = Math.max(d.rounds, d.race.n);
    await save(q, g.id, d);
  },

  // Плывут все, кто в игре. redo — переиграть раунд, метры прошлой попытки сгорают.
  async start(q, b, now) {
    const g = await auth(q, b), d = g.data;
    if (d.race && stage(d.race, now) !== 'done') fail(409, 'Раунд уже идёт');
    const redo = !!b.redo && d.race;
    if (!redo && d.n >= d.rounds) fail(409, 'Все раунды сыграны. Нажми «Новая игра»');
    if (!redo) d.n += 1;
    const r = await q(`UPDATE sw_players SET total=total${redo ? '' : '+dist'}, dist=0, lvl=0, race=$2 WHERE game=$1`, [g.id, d.n]);
    if (!(r.rowCount ?? r.affectedRows)) fail(400, 'Пока никто не вошёл');
    d.race = { n: d.n, of: d.rounds, dur: d.dur, sens: d.sens, startAt: now + COUNTDOWN };
    await save(q, g.id, d);
  },
  async stop(q, b, now) {
    const g = await auth(q, b), d = g.data;
    if (!d.race) return;
    if (now < d.race.startAt) { d.race = null; d.n -= 1; await q('UPDATE sw_players SET race=0 WHERE game=$1', [g.id]); }
    else if (now < endOf(d.race)) d.race.endAt = now;
    await save(q, g.id, d);
  },
  async reset(q, b) {
    const g = await auth(q, b);
    g.data.race = null; g.data.n = 0;
    await q('UPDATE sw_players SET race=0, dist=0, total=0, lvl=0 WHERE game=$1', [g.id]);
    await save(q, g.id, g.data);
  },
  async kick(q, b) {
    const g = await auth(q, b);
    await q('DELETE FROM sw_players WHERE id=$1 AND game=$2', [text(b.id, 12), g.id]);
  },
  async nobots(q, b) {
    const g = await auth(q, b);
    await q('DELETE FROM sw_players WHERE game=$1 AND bot', [g.id]);
    // Плыли одни виртуальные: пробный раунд не считается, игра сразу готова к старту.
    const d = g.data;
    if (d.race && !(await q('SELECT 1 FROM sw_players WHERE game=$1 AND race=$2 LIMIT 1', [g.id, d.race.n])).rows.length) { d.race = null; d.n = Math.max(0, d.n - 1); await save(q, g.id, d); }
  },
};

export default async function handler(req, res) {
  const now = Date.now();
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  const send = (code, body) => { res.statusCode = code; res.end(JSON.stringify(body)); };
  try {
    const q = await db();
    if (req.method === 'GET') {
      const u = new URL(req.url, 'http://x'), g = await game(q, u.searchParams.get('g')), d = g.data;
      if (u.searchParams.has('live')) { // экран и пульт
        const ps = await players(q, g.id);
        return send(200, { id: g.id, title: d.title, dur: d.dur, sens: d.sens, rounds: d.rounds, n: d.n, race: d.race, now,
          players: ps.map(({ seen, ...p }) => ({ ...p, on: now - seen < 75000 })) });
      }
      // Телефоны: короткий общий ответ, который Vercel раздаёт из кэша. Базу он трогает раз в секунду, а не 150 раз.
      res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=1');
      const st = stage(d.race, now), ps = d.race ? await players(q, g.id) : [];
      return send(200, { now, race: d.race, rank: d.race ? ranking(ps, d.race).map(p => [p.id, st === 'done' ? +score(p, d.race).toFixed(2) : +p.dist.toFixed(2)]) : [] });
    }
    if (req.method !== 'POST') fail(405, 'Только GET и POST');
    let b = req.body;
    if (b === undefined) { b = ''; for await (const c of req) { b += c; if (b.length > 5000) fail(413, 'Слишком много данных'); } }
    if (typeof b === 'string') { try { b = JSON.parse(b); } catch { fail(400, 'Неверный запрос'); } }
    if (!b || !Object.hasOwn(actions, b.a)) fail(400, 'Неизвестное действие');
    send(200, (await actions[b.a](q, b, now)) || { ok: true, now: Date.now() });
  } catch (e) {
    if (!e.status) console.error(e);
    send(e.status || 500, { error: e.status ? e.message : 'Сервер не ответил, попробуй ещё раз' });
  }
}
