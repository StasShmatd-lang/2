import { BACKGROUNDS, FRAMES, ORNAMENTS, QR_MODES, TREE_STYLES, type Frame, type Settings } from "./types";
import { MAX_TITLE } from "./limits";

export const DEFAULT_SETTINGS: Settings = {
  title: "Новогодняя ёлка",
  subtitle: "",
  star: "2027",
  style: "classic",
  bg: "night",
  ornament: "circle",
  qr: "big",
  snow: false,
  garland: true,
  names: true,
  wishes: true,
  ticker: true,
  videos: true,
  sound: false,
  lit: true,
  perDevice: 3,
  seed: 1,
};

function str(v: unknown, max: number, fallback: string) {
  if (typeof v !== "string") return fallback;
  return v
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .trim()
    .slice(0, max);
}

function pick<T extends string>(v: unknown, list: readonly T[], fallback: T): T {
  return typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T) : fallback;
}

function bool(v: unknown, fallback: boolean) {
  return typeof v === "boolean" ? v : fallback;
}

/** Merge a partial update from the host into the current settings, dropping anything unexpected. */
export function cleanSettings(input: unknown, base: Settings = DEFAULT_SETTINGS): Settings {
  const s = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const has = (k: string) => Object.prototype.hasOwnProperty.call(s, k);
  const perDevice = Number(s.perDevice);
  const seed = Number(s.seed);
  return {
    title: has("title") ? str(s.title, MAX_TITLE, base.title) : base.title,
    subtitle: has("subtitle") ? str(s.subtitle, 80, base.subtitle) : base.subtitle,
    star: has("star") ? str(s.star, 8, base.star) : base.star,
    style: pick(s.style, TREE_STYLES, base.style),
    bg: pick(s.bg, BACKGROUNDS, base.bg),
    ornament: pick(s.ornament, ORNAMENTS, base.ornament),
    qr: pick(s.qr, QR_MODES, base.qr),
    snow: bool(s.snow, base.snow),
    garland: bool(s.garland, base.garland),
    names: bool(s.names, base.names),
    wishes: bool(s.wishes, base.wishes),
    ticker: bool(s.ticker, base.ticker),
    videos: bool(s.videos, base.videos),
    sound: bool(s.sound, base.sound),
    lit: bool(s.lit, base.lit),
    perDevice: [1, 2, 3, 5, 10].includes(perDevice) ? perDevice : base.perDevice,
    seed: Number.isInteger(seed) && seed > 0 && seed < 1e9 ? seed : base.seed,
  };
}

export function cleanFrame(v: unknown): Frame {
  return pick(v, FRAMES, "gold");
}

export function cleanText(v: unknown, max: number) {
  return str(v, max, "");
}
