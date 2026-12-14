"use client";

import { readJson } from "./json-client";

export async function api<T>(path: string, opts?: { method?: string; body?: unknown; token?: string; timeoutMs?: number }): Promise<T> {
  const headers: Record<string, string> = {};
  if (opts?.body !== undefined) headers["Content-Type"] = "application/json";
  if (opts?.token) headers.Authorization = `Bearer ${opts.token}`;
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), opts?.timeoutMs ?? 20_000);
  let res: Response;
  try {
    res = await fetch(path, {
      method: opts?.method ?? (opts?.body !== undefined ? "POST" : "GET"),
      headers,
      body: opts?.body !== undefined ? JSON.stringify(opts.body) : undefined,
      cache: "no-store",
      signal: ctrl.signal,
    });
  } catch {
    throw new Error(ctrl.signal.aborted ? "Интернет медленный — попробуйте ещё раз" : "Нет связи с сервером — проверьте интернет");
  } finally {
    window.clearTimeout(timer);
  }
  const data = await readJson<T & { error?: string }>(res);
  if (!res.ok) throw new Error(data.error || `Ошибка ${res.status}`);
  return data;
}

/* ---- storage that never throws (private mode, in-app browsers) ---- */
const memory = new Map<string, string>();
export function store(key: string, value?: string | null): string {
  try {
    if (value === null) localStorage.removeItem(key);
    else if (value !== undefined) localStorage.setItem(key, value);
    return localStorage.getItem(key) ?? memory.get(key) ?? "";
  } catch {
    if (value === null) memory.delete(key);
    else if (value !== undefined) memory.set(key, value);
    return memory.get(key) ?? "";
  }
}

export function deviceId() {
  let id = store("elka-device");
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(id)) {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    id = Array.from(bytes, (b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join("");
    store("elka-device", id);
  }
  return id;
}

export type SavedTree = { id: string; title: string; token: string; at: number };

export function savedTrees(): SavedTree[] {
  try {
    const list = JSON.parse(store("elka-trees") || "[]") as SavedTree[];
    return Array.isArray(list) ? list.filter((t) => t && t.id && t.token) : [];
  } catch {
    return [];
  }
}

export function saveTree(t: SavedTree) {
  const list = savedTrees().filter((x) => x.id !== t.id);
  list.unshift(t);
  store("elka-trees", JSON.stringify(list.slice(0, 20)));
}

export function forgetTree(id: string) {
  store("elka-trees", JSON.stringify(savedTrees().filter((x) => x.id !== id)));
}

export function hostTokenFor(id: string) {
  return savedTrees().find((t) => t.id === id)?.token ?? "";
}

export function readHash(name: string) {
  if (typeof window === "undefined") return "";
  return (new URLSearchParams(window.location.hash.replace(/^#/, "")).get(name) || "").trim();
}
