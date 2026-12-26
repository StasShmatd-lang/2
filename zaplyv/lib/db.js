// Postgres (Neon) на Vercel, встроенная PGlite локально.
let ready;

async function connect() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (url) {
    const { default: pg } = await import('pg');
    const pool = new pg.Pool({ connectionString: url, max: 8, idleTimeoutMillis: 10000, connectionTimeoutMillis: 8000 });
    pool.on('error', () => {});
    return (q, p) => pool.query(q, p);
  }
  if (process.env.VERCEL) throw Object.assign(new Error('Не подключена база: Vercel → Storage → Neon, затем Redeploy'), { status: 503 });
  const name = '@electric-sql/pglite';
  const { PGlite } = await import(name);
  const db = new PGlite();
  return (q, p) => db.query(q, p);
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS sw_games (
     id text PRIMARY KEY, key text NOT NULL, data jsonb NOT NULL, created timestamptz NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS sw_players (
     id text PRIMARY KEY, game text NOT NULL REFERENCES sw_games(id) ON DELETE CASCADE,
     token text NOT NULL, name text NOT NULL, bot boolean NOT NULL DEFAULT false,
     joined bigint NOT NULL, seen bigint NOT NULL,
     race int NOT NULL DEFAULT 0, dist real NOT NULL DEFAULT 0, total real NOT NULL DEFAULT 0, lvl real NOT NULL DEFAULT 0)`,
  `CREATE INDEX IF NOT EXISTS sw_players_game ON sw_players(game)`,
];

export async function db() {
  if (!ready) {
    ready = (async () => {
      const q = await connect();
      for (const s of SCHEMA) {
        // Две функции могут создавать таблицу одновременно: вторая попытка пройдёт.
        try { await q(s); } catch { await new Promise(r => setTimeout(r, 200)); await q(s); }
      }
      return q;
    })();
    ready.catch(() => { ready = null; });
  }
  return ready;
}
