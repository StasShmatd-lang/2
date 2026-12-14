"use client";

import { APEX_Y, BASE_Y, CX, halfWidthAt, rng, VB_H, VB_W } from "./geometry";
import type { TreeStyle } from "./types";

/**
 * Paints a lush fir tree once into a canvas: thousands of needles, depth shading,
 * tinsel, snow on the tips (frost) and gifts underneath. Animated things (lights,
 * glints, the star, guests) live in SVG/DOM on top, so this runs only when the
 * style or the size changes.
 */

type Palette = {
  needle: (t: number, r: number) => string; // t: 0 inner → 1 tip
  mass: [string, string];
  tinsel: string[];
  snow: number; // 0..1
  glow: boolean;
  gifts: { box: string; box2: string; ribbon: string }[];
  trunk: [string, string];
};

const PALETTES: Record<TreeStyle, Palette> = {
  classic: {
    needle: (t, r) => `hsl(${138 + r * 14 - t * 6}, ${44 + r * 16}%, ${9 + t * 25 + r * 7}%)`,
    mass: ["#0b3b1f", "#03170b"],
    tinsel: ["#fff3c4", "#f7cf5e", "#d9a326", "#ffe58c", "#b98416"],
    snow: 0,
    glow: false,
    gifts: [
      { box: "#b3132c", box2: "#6e0716", ribbon: "#f5c451" },
      { box: "#f2efe6", box2: "#b9b2a0", ribbon: "#c81d3a" },
      { box: "#1d5c3a", box2: "#0b2d1b", ribbon: "#f5c451" },
      { box: "#d9a326", box2: "#8a6210", ribbon: "#8b1020" },
      { box: "#1b3f7a", box2: "#0c1f40", ribbon: "#e9eef7" },
    ],
    trunk: ["#6b3f1d", "#2e1a0b"],
  },
  gold: {
    needle: (t, r) => `hsl(${40 + r * 8}, ${55 + r * 25}%, ${18 + t * 46 + r * 10}%)`,
    mass: ["#5a3d0c", "#241703"],
    tinsel: ["#ffffff", "#f3f6ff", "#d6dcea", "#ffffff", "#c2c9d8"],
    snow: 0,
    glow: false,
    gifts: [
      { box: "#f4efe3", box2: "#bdb39a", ribbon: "#c9962c" },
      { box: "#1a1a1a", box2: "#000000", ribbon: "#e8c060" },
      { box: "#7a1626", box2: "#3d0811", ribbon: "#f2d48a" },
      { box: "#d9b25a", box2: "#8a6a20", ribbon: "#ffffff" },
    ],
    trunk: ["#4a3112", "#1e1307"],
  },
  frost: {
    needle: (t, r) => `hsl(${172 + r * 22}, ${16 + r * 18}%, ${20 + t * 34 + r * 8}%)`,
    mass: ["#1a3c48", "#0b1d26"],
    tinsel: ["#ffffff", "#dff4ff", "#a9d8f5", "#ffffff", "#c7e6ff"],
    snow: 1,
    glow: false,
    gifts: [
      { box: "#e9f4ff", box2: "#9fbad3", ribbon: "#5cc8ff" },
      { box: "#2c5d8f", box2: "#12304f", ribbon: "#ffffff" },
      { box: "#c7d2fe", box2: "#7f8cc9", ribbon: "#ffffff" },
      { box: "#ffffff", box2: "#b8c7d9", ribbon: "#3f86c7" },
    ],
    trunk: ["#6d6a70", "#2a2a30"],
  },
  neon: {
    needle: (t, r) => (r < 0.5 ? `hsla(${160 + r * 20}, 100%, ${40 + t * 12}%, ${0.14 + t * 0.42})` : `hsla(${305 + r * 20}, 100%, ${48 + t * 10}%, ${0.12 + t * 0.4})`),
    mass: ["#070a1c", "#03040c"],
    tinsel: ["#fff36b", "#ff4fd8", "#39ffb6", "#5cc8ff"],
    snow: 0,
    glow: true,
    gifts: [
      { box: "#160a2c", box2: "#07030f", ribbon: "#ff4fd8" },
      { box: "#06221c", box2: "#020c0a", ribbon: "#39ffb6" },
      { box: "#0a1830", box2: "#030812", ribbon: "#5cc8ff" },
    ],
    trunk: ["#1a0a24", "#07030c"],
  },
  spiral: {
    needle: () => "transparent",
    mass: ["transparent", "transparent"],
    tinsel: [],
    snow: 0,
    glow: false,
    gifts: [
      { box: "#b3132c", box2: "#6e0716", ribbon: "#f5c451" },
      { box: "#f2efe6", box2: "#b9b2a0", ribbon: "#c81d3a" },
      { box: "#d9a326", box2: "#8a6210", ribbon: "#8b1020" },
    ],
    trunk: ["transparent", "transparent"],
  },
};

export const TIERS = 6;

/** Top and bottom of every tier in tree units (shared with the lights so they sit on the branches). */
export function tierBounds() {
  const out: { top: number; bot: number; w: number }[] = [];
  const H = BASE_Y - APEX_Y;
  for (let i = 0; i < TIERS; i++) {
    const top = i === 0 ? APEX_Y - 10 : APEX_Y + H * ((i - 0.55) / TIERS);
    const bot = APEX_Y + H * ((i + 1) / TIERS);
    out.push({ top, bot, w: halfWidthAt(bot) * 1.07 + 14 });
  }
  return out;
}

/** Tinsel drapes: [x0,y0] → sag → [x1,y1]. Also used by the shimmer overlay. */
export function tinselCurves() {
  const res: { x0: number; y0: number; cx: number; cy: number; x1: number; y1: number }[] = [];
  const H = BASE_Y - APEX_Y;
  const rows = [0.3, 0.52, 0.74, 0.93];
  rows.forEach((f, i) => {
    const y = APEX_Y + H * f;
    const hw = halfWidthAt(y) * 0.96;
    const left = i % 2 === 0;
    const y0 = y + (left ? -34 : 26);
    const y1 = y + (left ? 26 : -34);
    res.push({ x0: CX - hw, y0, cx: CX + (left ? 30 : -30), cy: y + 70 + i * 10, x1: CX + hw, y1 });
  });
  return res;
}

function quad(c: { x0: number; y0: number; cx: number; cy: number; x1: number; y1: number }, t: number) {
  const a = (1 - t) * (1 - t);
  const b = 2 * (1 - t) * t;
  const d = t * t;
  return { x: a * c.x0 + b * c.cx + d * c.x1, y: a * c.y0 + b * c.cy + d * c.y1 };
}

export function paintTree(canvas: HTMLCanvasElement, style: TreeStyle, cssWidth: number, seed = 7) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = Math.round(cssWidth * dpr);
  const H = Math.round((cssWidth * VB_H) / VB_W * dpr);
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const s = W / VB_W;
  ctx.setTransform(s, 0, 0, s, 0, 0);
  ctx.clearRect(0, 0, VB_W, VB_H);
  const pal = PALETTES[style];
  const rand = rng(seed * 31 + style.length);
  // Fewer needles on small previews: same look, faster.
  const density = Math.min(1, Math.max(0.35, cssWidth / 700));

  // floor shadow + glow
  const floor = ctx.createRadialGradient(CX, BASE_Y + 95, 10, CX, BASE_Y + 95, 420);
  floor.addColorStop(0, "rgba(0,0,0,0.55)");
  floor.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = floor;
  ctx.beginPath();
  ctx.ellipse(CX, BASE_Y + 95, 420, 46, 0, 0, Math.PI * 2);
  ctx.fill();

  if (style !== "spiral") {
    // trunk
    const tg = ctx.createLinearGradient(CX - 40, 0, CX + 40, 0);
    tg.addColorStop(0, pal.trunk[1]);
    tg.addColorStop(0.45, pal.trunk[0]);
    tg.addColorStop(1, pal.trunk[1]);
    ctx.fillStyle = tg;
    ctx.fillRect(CX - 38, BASE_Y - 40, 76, 140);

    const tiers = tierBounds();
    // bottom tier first: upper tiers overlap lower ones
    for (let i = TIERS - 1; i >= 0; i--) paintTier(ctx, tiers[i], i, pal, rand, density, style);

    // tinsel over the branches
    if (pal.tinsel.length) paintTinsel(ctx, pal, rand, density);
  }

  paintGifts(ctx, pal, rand, style);
}

function paintTier(
  ctx: CanvasRenderingContext2D,
  tier: { top: number; bot: number; w: number },
  index: number,
  pal: Palette,
  rand: () => number,
  density: number,
  style: TreeStyle,
) {
  const h = tier.bot - tier.top;
  const branches = Math.round((16 + index * 7) * (0.7 + density * 0.3));
  const tips: { x: number; y: number }[] = [];
  for (let b = 0; b <= branches; b++) {
    const u = b / branches; // 0..1 across
    const xt = (u * 2 - 1) * tier.w * (0.96 + rand() * 0.08);
    const edge = Math.abs(u * 2 - 1);
    tips.push({ x: CX + xt, y: tier.bot + 8 + edge * 14 + (rand() - 0.5) * 16 - Math.pow(1 - edge, 2) * 4 });
  }

  // 1) dark mass so there are never holes
  const mass = ctx.createLinearGradient(0, tier.top, 0, tier.bot);
  mass.addColorStop(0, pal.mass[1]);
  mass.addColorStop(1, pal.mass[0]);
  ctx.fillStyle = mass;
  ctx.beginPath();
  ctx.moveTo(CX, tier.top);
  tips.forEach((p) => ctx.lineTo(CX + (p.x - CX) * 0.9, p.y - 10));
  ctx.closePath();
  ctx.fill();

  // 2) needles, inner (dark) first, tips (light) last — batched by colour bucket
  const buckets = new Map<string, Path2D>();
  const add = (col: string) => {
    let p = buckets.get(col);
    if (!p) {
      p = new Path2D();
      buckets.set(col, p);
    }
    return p;
  };
  const order = tips.map((t, i) => ({ t, i, r: rand() })).sort((a, b) => Math.abs(b.t.x - CX) - Math.abs(a.t.x - CX));
  // also a few branches pointing at the viewer (shorter, from the middle) for depth
  const extra = Math.round(branches * 0.7);
  const all: { bx: number; by: number; tx: number; ty: number }[] = [];
  order.forEach(({ t }) => {
    all.push({ bx: CX + (t.x - CX) * 0.08, by: tier.top + h * (0.12 + Math.abs(t.x - CX) / tier.w * 0.12), tx: t.x, ty: t.y });
  });
  for (let k = 0; k < extra; k++) {
    const yy = tier.top + h * (0.35 + rand() * 0.55);
    const reach = (halfWidthAt(yy) + 10) * (0.35 + rand() * 0.55) * (rand() < 0.5 ? -1 : 1);
    all.push({ bx: CX + reach * 0.15, by: yy - h * 0.18, tx: CX + reach, ty: yy + 10 + rand() * 14 });
  }
  const step = 5.2 / (0.6 + density * 0.4);
  for (const br of all) {
    const dx = br.tx - br.bx;
    const dy = br.ty - br.by;
    const len = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    const sag = 10 + len * 0.06;
    for (let d = len * 0.1; d <= len; d += step) {
      const t = d / len;
      const x = br.bx + dx * t;
      const y = br.by + dy * t + Math.sin(t * Math.PI) * sag * 0.4;
      const n = 2 + Math.round(rand() * 2);
      for (let k = 0; k < n; k++) {
        const side = k % 2 ? 1 : -1;
        const a = ang + side * (0.55 + rand() * 0.55) + (rand() - 0.5) * 0.3 + 0.35; // droop down
        const L = (7 + rand() * 12) * (0.55 + 0.45 * t) * (style === "neon" ? 0.9 : 1);
        const r = rand();
        const light = Math.min(1, t * (0.75 + 0.25 * r) + (y < tier.top + h * 0.3 ? -0.15 : 0));
        const col = pal.needle(Math.round(Math.max(0, light) * 6) / 6, Math.round(r * 3) / 3);
        const p = add(col);
        p.moveTo(x, y);
        p.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L);
      }
    }
  }
  ctx.lineCap = "round";
  ctx.lineWidth = style === "neon" ? 1.3 : 2.1;
  if (pal.glow) ctx.shadowBlur = 5;
  // darker buckets first
  [...buckets.entries()]
    .sort((a, b) => lightness(a[0]) - lightness(b[0]))
    .forEach(([col, p]) => {
      ctx.strokeStyle = col;
      if (pal.glow) ctx.shadowColor = col;
      ctx.stroke(p);
    });
  ctx.globalCompositeOperation = "source-over";
  ctx.shadowBlur = 0;

  // 3) shadow cast by the tier above (depth)
  if (index > 0) {
    const sh = ctx.createLinearGradient(0, tier.top, 0, tier.top + h * 0.45);
    sh.addColorStop(0, "rgba(0,0,0,0.5)");
    sh.addColorStop(1, "rgba(0,0,0,0)");
    ctx.save();
    ctx.globalCompositeOperation = "source-atop";
    ctx.fillStyle = sh;
    ctx.fillRect(CX - tier.w - 30, tier.top, tier.w * 2 + 60, h * 0.45);
    ctx.restore();
  }

  // 4) side light from the upper left + a darker right side = volume
  ctx.save();
  ctx.globalCompositeOperation = "source-atop";
  const side = ctx.createLinearGradient(CX - tier.w, 0, CX + tier.w, 0);
  side.addColorStop(0, "rgba(255,240,200,0.10)");
  side.addColorStop(0.45, "rgba(255,240,200,0.0)");
  side.addColorStop(1, "rgba(0,0,0,0.28)");
  ctx.fillStyle = side;
  ctx.fillRect(CX - tier.w - 30, tier.top, tier.w * 2 + 60, h + 40);
  ctx.restore();

  // 5) snow on the tips
  if (pal.snow > 0) {
    // soft snow lying on the upper side of the outer branches
    for (const t of tips) {
      for (let k = 0; k < 2; k++) {
        const f = 0.7 + rand() * 0.28;
        const x = CX + (t.x - CX) * f;
        const y = tier.top + (t.y - tier.top) * f - 9;
        const g = ctx.createRadialGradient(x, y, 0, x, y, 9);
        g.addColorStop(0, "rgba(255,255,255,0.95)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(x, y, 10 + rand() * 6, 4 + rand() * 2, Math.atan2(t.y - tier.top, t.x - CX) * 0.15, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function lightness(hsl: string) {
  const parts = hsl.match(/([\d.]+)%/g);
  return parts && parts[1] ? parseFloat(parts[1]) : 50;
}

function paintTinsel(ctx: CanvasRenderingContext2D, pal: Palette, rand: () => number, density: number) {
  const curves = tinselCurves();
  for (const c of curves) {
    const len = Math.hypot(c.x1 - c.x0, c.y1 - c.y0) * 1.15;
    const samples = Math.round(len / (1.6 / density));
    // soft shadow under the tinsel
    ctx.strokeStyle = "rgba(0,0,0,0.35)";
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.moveTo(c.x0, c.y0 + 6);
    ctx.quadraticCurveTo(c.cx, c.cy + 6, c.x1, c.y1 + 6);
    ctx.stroke();
    const paths = pal.tinsel.map(() => new Path2D());
    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const p = quad(c, t);
      const strands = 3;
      for (let k = 0; k < strands; k++) {
        const a = rand() * Math.PI * 2;
        const L = 4 + rand() * 9;
        const j = Math.floor(rand() * paths.length);
        paths[j].moveTo(p.x + (rand() - 0.5) * 4, p.y + (rand() - 0.5) * 4);
        paths[j].lineTo(p.x + Math.cos(a) * L, p.y + Math.sin(a) * L * 0.8);
      }
    }
    ctx.lineWidth = 1.3;
    ctx.lineCap = "round";
    paths.forEach((p, i) => {
      ctx.strokeStyle = pal.tinsel[i];
      ctx.stroke(p);
    });
    // glints
    ctx.fillStyle = "rgba(255,255,255,0.95)";
    for (let i = 0; i < samples / 9; i++) {
      const p = quad(c, rand());
      ctx.beginPath();
      ctx.arc(p.x + (rand() - 0.5) * 8, p.y + (rand() - 0.5) * 8, 0.8 + rand() * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function paintGifts(ctx: CanvasRenderingContext2D, pal: Palette, rand: () => number, style: TreeStyle) {
  const base = BASE_Y + 118;
  const layout =
    style === "spiral"
      ? [
          { x: CX - 210, w: 120, h: 92 },
          { x: CX + 95, w: 130, h: 104 },
          { x: CX - 70, w: 96, h: 70 },
        ]
      : [
          { x: CX - 300, w: 120, h: 96 },
          { x: CX - 175, w: 92, h: 128 },
          { x: CX + 96, w: 140, h: 102 },
          { x: CX + 228, w: 86, h: 74 },
          { x: CX - 62, w: 112, h: 78 },
        ];
  layout.forEach((g, i) => {
    const c = pal.gifts[i % pal.gifts.length];
    const x = g.x;
    const y = base - g.h;
    // box with light from the left
    const grd = ctx.createLinearGradient(x, 0, x + g.w, 0);
    grd.addColorStop(0, c.box);
    grd.addColorStop(1, c.box2);
    ctx.fillStyle = grd;
    roundRect(ctx, x, y, g.w, g.h, 5);
    ctx.fill();
    // lid
    ctx.fillStyle = c.box;
    roundRect(ctx, x - 6, y - 14, g.w + 12, 20, 4);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    ctx.fillRect(x - 6, y - 14, g.w + 12, 5);
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.fillRect(x, y + 6, g.w, 6);
    // ribbon
    ctx.fillStyle = c.ribbon;
    ctx.fillRect(x + g.w / 2 - 7, y - 14, 14, g.h + 14);
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.fillRect(x + g.w / 2 + 3, y - 14, 4, g.h + 14);
    // bow
    ctx.fillStyle = c.ribbon;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(x + g.w / 2 + side * 17, y - 24, 18, 10, side * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(x + g.w / 2 + side * 17, y - 24, 8, 4, side * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = c.ribbon;
    ctx.beginPath();
    ctx.arc(x + g.w / 2, y - 22, 7, 0, Math.PI * 2);
    ctx.fill();
    void rand;
  });
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
