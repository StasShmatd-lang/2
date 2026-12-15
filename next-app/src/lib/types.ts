export const TREE_STYLES = ["classic", "neon", "gold", "frost", "spiral"] as const;
export const BACKGROUNDS = ["night", "aurora", "velvet", "midnight", "frost"] as const;
export const ORNAMENTS = ["bauble", "circle", "star"] as const;
export const FRAMES = ["gold", "red", "silver", "green", "blue", "pink"] as const;
export const QR_MODES = ["big", "small", "off"] as const;
export const FX_KINDS = ["light", "dark", "raffle", "fireworks", "snowstorm", "shuffle", "close"] as const;

export type TreeStyle = (typeof TREE_STYLES)[number];
export type Background = (typeof BACKGROUNDS)[number];
export type Ornament = (typeof ORNAMENTS)[number];
export type Frame = (typeof FRAMES)[number];
export type QrMode = (typeof QR_MODES)[number];
export type FxKind = (typeof FX_KINDS)[number];

export type Settings = {
  title: string;
  subtitle: string;
  star: string;
  style: TreeStyle;
  bg: Background;
  ornament: Ornament;
  qr: QrMode;
  snow: boolean;
  garland: boolean;
  names: boolean;
  wishes: boolean;
  ticker: boolean;
  /** Play guest videos on the hall screen (off = first frame only, for weak laptops). */
  videos: boolean;
  sound: boolean;
  lit: boolean;
  perDevice: number;
  seed: number;
};

export type Fx = {
  seq: number;
  kind: FxKind;
  at: number;
  winner?: PublicPhoto | null;
};

export type PublicPhoto = {
  id: string;
  name: string;
  wish: string;
  frame: Frame;
  src: string;
  /** Short looping video, if the guest recorded one. `src` is then its first frame. */
  video?: string;
  at: number;
};

export type TreeState = {
  id: string;
  rev: number;
  now: number;
  settings: Settings;
  fx: Fx | null;
  count: number;
  /** Only when the revision changed since the caller's `rev`. */
  photos?: PublicPhoto[];
};

export const FRAME_COLORS: Record<Frame, { ring: string; light: string; dark: string; glow: string; label: string }> = {
  gold: { ring: "#c8f542", light: "#e9ff9e", dark: "#6f8c12", glow: "rgba(200,245,66,.55)", label: "Лайм" },
  red: { ring: "#ff5a3d", light: "#ffb3a3", dark: "#8a2414", glow: "rgba(255,90,61,.55)", label: "Коралл" },
  silver: { ring: "#eef3fb", light: "#ffffff", dark: "#8b97ad", glow: "rgba(238,243,251,.5)", label: "Белый" },
  green: { ring: "#3ee08f", light: "#a6f5cc", dark: "#127a48", glow: "rgba(62,224,143,.5)", label: "Мята" },
  blue: { ring: "#7be0ff", light: "#d2f5ff", dark: "#1f7fa3", glow: "rgba(123,224,255,.55)", label: "Лёд" },
  pink: { ring: "#ff7ad9", light: "#ffc8ef", dark: "#8f2a74", glow: "rgba(255,122,217,.5)", label: "Розовый" },
};

/** CSS variables for a frame colour (ring, metallic light/dark, glow). */
export function frameVars(f: Frame | string) {
  const c = FRAME_COLORS[f as Frame] ?? FRAME_COLORS.gold;
  return { "--ring": c.ring, "--ring-l": c.light, "--ring-d": c.dark, "--glow": c.glow } as Record<string, string>;
}
