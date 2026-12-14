import { sql } from "./db";

/**
 * One atomic upsert per check, shared by all servers.
 *
 * IMPORTANT (lesson from «Нетворкинг»): the whole hall scans the same QR from the
 * same venue Wi-Fi, so NEVER limit by IP or by the shared QR. Limit per phone
 * (device id) and keep a generous cap for the whole event.
 */
export async function limit(key: string, max: number, windowMs: number): Promise<boolean> {
  const rows = await sql<{ hits: number }>(
    `insert into rate_limits (bucket_key, hits, reset_at)
       values ($1, 1, now() + ($2::int * interval '1 millisecond'))
     on conflict (bucket_key) do update set
       hits = case when rate_limits.reset_at < now() then 1 else rate_limits.hits + 1 end,
       reset_at = case when rate_limits.reset_at < now()
                       then now() + ($2::int * interval '1 millisecond')
                       else rate_limits.reset_at end
     returning hits`,
    [key, windowMs],
  );
  return (rows[0]?.hits ?? 0) <= max;
}

export async function pruneLimits() {
  await sql("delete from rate_limits where reset_at < now() - interval '1 hour'");
}
