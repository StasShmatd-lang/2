import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import pg from "pg";

const databaseUrl = process.env.DATABASE_URL?.trim() || process.env.POSTGRES_URL?.trim() || "";

/** On Vercel without a database every request could land on a different server → photos would vanish. */
export const dbMode: "postgres" | "memory" | "missing" =
  databaseUrl !== "" ? "postgres" : process.env.VERCEL ? "missing" : "memory";

export const DB_MISSING_MESSAGE =
  "База данных не подключена. Vercel → проект → Storage → Neon (Postgres) → Connect, затем Redeploy.";

type GlobalDb = { __elkaPool?: pg.Pool; __elkaLocal?: Promise<PGlite> };
const g = globalThis as typeof globalThis & GlobalDb;

export type Query = <T = Record<string, unknown>>(text: string, params?: unknown[]) => Promise<T[]>;

function getPool() {
  g.__elkaPool ??= new pg.Pool({ connectionString: databaseUrl, max: Number(process.env.PG_POOL_MAX) || 5, idleTimeoutMillis: 10_000 });
  return g.__elkaPool;
}

function getLocal() {
  // Survives Next.js dev recompiles (a module-level `let` would reset per chunk).
  g.__elkaLocal ??= startLocal().catch((error: unknown) => {
    g.__elkaLocal = undefined;
    throw error;
  });
  return g.__elkaLocal;
}

export class DbMissingError extends Error {
  constructor() {
    super(DB_MISSING_MESSAGE);
  }
}

export async function sql<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  if (dbMode === "missing") throw new DbMissingError();
  if (dbMode === "postgres") return (await getPool().query(text, params)).rows as T[];
  return (await (await getLocal()).query<T>(text, params)).rows;
}

export async function withTx<T>(fn: (q: Query) => Promise<T>): Promise<T> {
  if (dbMode === "missing") throw new DbMissingError();
  if (dbMode === "postgres") {
    const client = await getPool().connect();
    try {
      await client.query("begin");
      const q: Query = async (text, params = []) => (await client.query(text, params)).rows;
      const result = await fn(q);
      await client.query("commit");
      return result;
    } catch (error) {
      try {
        await client.query("rollback");
      } catch {
        /* connection already broken */
      }
      throw error;
    } finally {
      client.release();
    }
  }
  const db = await getLocal();
  return db.transaction(async (tx) => {
    const q: Query = async (text, params = []) => (await tx.query(text, params)).rows as never;
    return fn(q);
  });
}

async function startLocal(): Promise<PGlite> {
  const { PGlite } = await import("@electric-sql/pglite");
  const db = new PGlite();
  const dir = path.join(process.cwd(), "migrations");
  const files = (await readdir(dir).catch(() => [] as string[])).filter((f) => f.endsWith(".sql")).sort();
  for (const file of files) await db.exec(await readFile(path.join(dir, file), "utf8"));
  return db;
}
