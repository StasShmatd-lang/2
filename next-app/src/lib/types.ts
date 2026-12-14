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

export const FRAME_COLORS: Record<Frame, { ring: string; glow: string; label: string }> = {
  gold: { ring: "#f5c451", glow: "rgba(245,196,81,.75)", label: "Золото" },
  red: { ring: "#ff3b4f", glow: "rgba(255,59,79,.7)", label: "Красный" },
  silver: { ring: "#e6edf7", glow: "rgba(230,237,247,.7)", label: "Серебро" },
  green: { ring: "#3ee08f", glow: "rgba(62,224,143,.65)", label: "Зелёный" },
  blue: { ring: "#5cc8ff", glow: "rgba(92,200,255,.7)", label: "Голубой" },
  pink: { ring: "#ff7ad9", glow: "rgba(255,122,217,.7)", label: "Розовый" },
};
