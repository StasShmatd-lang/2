// Правила заплыва. Общие для сервера, телефона и экрана.
export const POOL = 100;            // метров: столько проплывёт тот, кто орёт на максимуме без единого вдоха
export const COUNTDOWN = 10000;     // мс от кнопки «Старт» до свистка: за это время о старте узнают все телефоны
export const GRACE = 4000;          // мс на последние метры со всех телефонов
export const CAPS = ['#ff4d5e', '#ffc53d', '#3ddc84', '#ff8a3d', '#c77dff', '#ff6fb5', '#f4f7ff', '#36e0e0'];

export const vmax = dur => POOL / dur;
export const endOf = r => Math.min(r.startAt + r.dur * 1000, r.endAt || Infinity);
export function hash(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995) >>> 0; return (h ^ (h >>> 15)) >>> 0; }
export const capOf = id => CAPS[hash(id) % CAPS.length];

export function stage(r, now) {
  if (!r) return 'lobby';
  if (now < r.startAt) return 'count';
  if (now < endOf(r)) return 'swim';
  return now < endOf(r) + GRACE ? 'judge' : 'done';
}
// Итог: в игре из одного раунда считаются его метры, после последнего из нескольких — сумма.
export const isTotal = r => r.of > 1 && r.n >= r.of;
export const score = (p, r) => p.dist + (isTotal(r) ? p.total : 0);
export const ranking = (players, r) => players.filter(p => p.race === r.n).sort((a, b) => score(b, r) - score(a, r) || (a.id < b.id ? -1 : 1));
export const metres = v => v.toFixed(1).replace('.', ',') + ' м';
export const guests = n => n + ' ' + (n % 10 === 1 && n % 100 !== 11 ? 'пловец' : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? 'пловца' : 'пловцов');

// Виртуальный крикун: сила крика в секунду s.
export function botLevel(id, n, s) {
  const h = hash(id + n), r = k => { const x = Math.sin((h % 9973) * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
  const breath = Math.sin((.8 + r(1) * .7) * s + r(2) * 6) > .72 ? 0 : 1;
  return Math.max(0, Math.min(1, (.38 + r(3) * .5 + .18 * Math.sin((.2 + r(4) * .4) * s + r(5) * 6)) * breath));
}
