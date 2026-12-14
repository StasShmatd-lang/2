import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export function newToken() {
  return randomBytes(24).toString("base64url");
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function tokenMatches(token: string, hash: string) {
  if (!token || !hash) return false;
  const a = Buffer.from(hashToken(token), "hex");
  const b = Buffer.from(hash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

export function bearer(req: Request) {
  const h = req.headers.get("authorization") || "";
  return h.startsWith("Bearer ") ? h.slice(7).trim() : "";
}

/** Device id that the guest's phone generated. Only letters/digits; never trusted for anything but limits. */
export function cleanDevice(v: unknown) {
  const s = typeof v === "string" ? v : "";
  return /^[A-Za-z0-9_-]{8,64}$/.test(s) ? s : "";
}
