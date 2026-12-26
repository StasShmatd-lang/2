export const qs = new URLSearchParams(location.search);
export async function post(body) {
  const r = await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({ error: 'Сервер не ответил' })); if (!r.ok) throw Object.assign(new Error(j.error), { status: r.status }); return j;
}
export async function state(g, live) {
  const r = await fetch(`/api?g=${encodeURIComponent(g)}${live ? '&live' : ''}`, live ? { cache: 'no-store' } : {});
  const j = await r.json().catch(() => ({ error: 'Сервер не ответил' })); if (!r.ok) throw Object.assign(new Error(j.error), { status: r.status }); return j;
}
// Разница часов телефона и сервера по самому быстрому ответу.
export const clock = { off: 0, rtt: Infinity, feed(t0, server) { const t1 = Date.now(), rtt = t1 - t0; if (rtt < this.rtt) { this.rtt = rtt; this.off = server - (t0 + t1) / 2; } } };
export const now = () => Date.now() + clock.off;
export const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
export async function awake() { try { const l = await navigator.wakeLock.request('screen'); return l; } catch {} }
export function keepAwake() { awake(); document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && awake()); }
