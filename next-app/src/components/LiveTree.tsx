"use client";

import { useEffect, useRef, type MutableRefObject } from "react";
import { FRAME_COLORS, type PublicPhoto, type Settings, type TreeStyle } from "@/lib/types";

/**
 * A living tree of light: spirals of glowing points slowly turn in 3D, dust twinkles
 * inside, a star breathes on top. Guests hang on the cone and turn with it — those
 * behind get smaller and dimmer. Everything is one canvas, drawn every frame.
 * With nobody joined, there are no ornaments at all.
 */

export type TreeApi = {
  /** Where a guest is on the page right now (for the fly-in card and sparkles). */
  pointOf: (id: string) => { x: number; y: number; r: number } | null;
};

type Palette = { strands: string[]; dust: string[]; star: string; glow: string };

export const PALETTES: Record<TreeStyle, Palette> = {
  classic: { strands: ["#c8f542", "#7be0ff", "#eef3fb"], dust: ["#eef3fb", "#c8f542", "#7be0ff"], star: "#e4ff8a", glow: "200,245,66" },
  neon: { strands: ["#ff5a3d", "#c8f542", "#7be0ff", "#ff7ad9"], dust: ["#ff7ad9", "#7be0ff", "#c8f542", "#ff5a3d"], star: "#ffffff", glow: "255,90,61" },
  gold: { strands: ["#ffd27a", "#fff3d0", "#f5b62f"], dust: ["#fff3d0", "#ffd27a", "#ffffff"], star: "#fff1c0", glow: "255,200,90" },
  frost: { strands: ["#ffffff", "#bfe9ff", "#7be0ff"], dust: ["#ffffff", "#bfe9ff", "#7be0ff"], star: "#ffffff", glow: "123,224,255" },
  spiral: { strands: ["#ffd9a0", "#fff1dc", "#ffb36b"], dust: ["#fff1dc", "#ffd9a0", "#ffc98a"], star: "#fff4dc", glow: "255,190,120" },
};

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const TURN_SECONDS = 46;

type Particle = { h: number; a: number; rr: number; size: number; color: string; phase: number; speed: number };

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeParticles(style: TreeStyle, small: boolean) {
  const pal = PALETTES[style];
  const r = rng(17);
  const strands: Particle[] = [];
  const nStr = 3;
  const per = small ? 110 : 240;
  for (let s = 0; s < nStr; s++) {
    for (let i = 0; i < per; i++) {
      const h = i / per;
      strands.push({
        h: 0.02 + h * 0.98,
        a: h * 5.2 * Math.PI * 2 + (s * Math.PI * 2) / nStr,
        rr: 1,
        size: 1.1 + r() * 1.4,
        color: pal.strands[(s + (i % 7 === 0 ? 1 : 0)) % pal.strands.length],
        phase: r() * Math.PI * 2,
        speed: 1 + r() * 2.5,
      });
    }
  }
  const dust: Particle[] = [];
  const nDust = small ? 380 : 1100;
  for (let i = 0; i < nDust; i++) {
    const h = Math.sqrt(r()); // more at the bottom, like a real tree
    dust.push({
      h,
      a: r() * Math.PI * 2,
      rr: Math.pow(r(), 0.45),
      size: 0.5 + r() * 1.3,
      color: pal.dust[Math.floor(r() * pal.dust.length)],
      phase: r() * Math.PI * 2,
      speed: 0.6 + r() * 2.2,
    });
  }
  const floor: Particle[] = [];
  for (let i = 0; i < (small ? 50 : 140); i++) {
    floor.push({
      h: 1.02,
      a: (i / (small ? 50 : 140)) * Math.PI * 2,
      rr: 1.18 + r() * 0.25,
      size: 0.6 + r() * 1.1,
      color: pal.dust[i % pal.dust.length],
      phase: r() * 6,
      speed: 1 + r(),
    });
  }
  return { strands, dust, floor };
}

/** Pre-drawn soft dots and glows: drawing an image is far cheaper than a gradient per point. */
const spriteCache = new Map<string, HTMLCanvasElement>();
function sprite(kind: "dot" | "glow" | "shine", color: string) {
  const key = kind + color;
  let c = spriteCache.get(key);
  if (c) return c;
  c = document.createElement("canvas");
  const n = kind === "dot" ? 32 : 128;
  c.width = n;
  c.height = n;
  const x = c.getContext("2d");
  if (x) {
    const g =
      kind === "shine"
        ? x.createRadialGradient(n * 0.32, n * 0.27, 0, n * 0.32, n * 0.27, n * 0.45)
        : x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    if (kind === "dot") {
      g.addColorStop(0, "#ffffff");
      g.addColorStop(0.18, color);
      g.addColorStop(0.45, hexA(color, 0.35));
      g.addColorStop(1, hexA(color, 0));
    } else if (kind === "glow") {
      g.addColorStop(0.45, hexA(color, 0.45));
      g.addColorStop(1, hexA(color, 0));
    } else {
      g.addColorStop(0, "rgba(255,255,255,0.34)");
      g.addColorStop(1, "rgba(255,255,255,0)");
    }
    x.fillStyle = g;
    x.fillRect(0, 0, n, n);
  }
  spriteCache.set(key, c);
  return c;
}

/** A guest photo as a ready circle (cached), or a live video element. */
type Face = { img?: HTMLCanvasElement; imgSmall?: HTMLCanvasElement; video?: HTMLVideoElement; ready: boolean };

function circleBitmap(src: CanvasImageSource, w: number, h: number, size: number) {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const x = c.getContext("2d");
  if (!x) return c;
  x.beginPath();
  x.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
  x.clip();
  const s = Math.max(size / w, size / h);
  x.drawImage(src, (size - w * s) / 2, (size - h * s) / 2, w * s, h * s);
  // glass highlight baked in once
  const g = x.createRadialGradient(size * 0.32, size * 0.27, 0, size * 0.32, size * 0.27, size * 0.45);
  g.addColorStop(0, "rgba(255,255,255,0.34)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, size, size);
  return c;
}

export type LiveTreeProps = {
  settings: Settings;
  photos: PublicPhoto[];
  hidden?: Set<string>;
  highlight?: string | null;
  /** Ids that just landed: they pop in. */
  popId?: Set<string>;
  dark?: boolean;
  small?: boolean;
  /** Video ids allowed to play (the rest show their first frame). */
  playVideos?: Set<string> | "all";
  apiRef?: MutableRefObject<TreeApi | null>;
  className?: string;
};

export function LiveTree({ settings, photos, hidden, highlight, popId, dark, small, playVideos = "all", apiRef, className }: LiveTreeProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  // Everything the frame loop reads lives in a ref, so React re-renders never restart the animation.
  const live = useRef({ settings, photos, hidden, highlight, popId, dark, small, playVideos });
  live.current = { settings, photos, hidden, highlight, popId, dark, small, playVideos };
  const faces = useRef(new Map<string, Face>());
  const pops = useRef(new Map<string, number>());
  const positions = useRef(new Map<string, { x: number; y: number; r: number }>());
  const ease = useRef(new Map<string, { h: number; a: number }>());

  // Load / drop guest faces as the list changes.
  useEffect(() => {
    const map = faces.current;
    const ids = new Set(photos.map((p) => p.id));
    for (const [id, f] of map) {
      if (!ids.has(id)) {
        f.video?.pause();
        if (f.video) f.video.src = "";
        map.delete(id);
      }
    }
    const size = small ? 96 : 220;
    for (const p of photos) {
      if (map.has(p.id)) continue;
      const face: Face = { ready: false };
      map.set(p.id, face);
      const img = new Image();
      img.decoding = "async";
      img.onload = () => {
        face.img = circleBitmap(img, img.naturalWidth, img.naturalHeight, size);
        face.imgSmall = circleBitmap(img, img.naturalWidth, img.naturalHeight, 80);
        face.ready = true;
      };
      img.src = p.src;
    }
  }, [photos, small]);

  // Start / stop guest videos (only a limited number play at once).
  useEffect(() => {
    for (const p of photos) {
      const f = faces.current.get(p.id);
      if (!f) continue;
      const allowed = Boolean(p.video) && !small && (playVideos === "all" || playVideos.has(p.id));
      if (allowed && !f.video) {
        const v = document.createElement("video");
        v.muted = true;
        v.loop = true;
        v.playsInline = true;
        v.setAttribute("playsinline", "");
        v.preload = "auto";
        v.src = p.video as string;
        void v.play().catch(() => undefined);
        f.video = v;
      } else if (!allowed && f.video) {
        f.video.pause();
        f.video.src = "";
        f.video = undefined;
      }
    }
  }, [photos, playVideos, small]);

  useEffect(() => {
    if (apiRef) {
      apiRef.current = {
        pointOf: (id) => {
          const p = positions.current.get(id);
          const c = canvasRef.current;
          if (!p || !c) return null;
          const b = c.getBoundingClientRect();
          return { x: b.left + p.x, y: b.top + p.y, r: p.r };
        },
      };
    }
  }, [apiRef]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    let W = 0;
    let H = 0;
    let dpr = 1;
    let style: TreeStyle | null = null;
    let parts = makeParticles("classic", Boolean(small));
    let bright = live.current.settings.lit && !live.current.dark ? 1 : 0.2;
    let rot = 0;
    let last = performance.now();
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    const resize = () => {
      const b = canvas.getBoundingClientRect();
      dpr = Math.min(small ? 2 : 1.5, window.devicePixelRatio || 1);
      W = Math.max(1, b.width);
      H = Math.max(1, b.height);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const frame = (now: number) => {
      // Never let one bad frame stop the tree: always schedule the next one.
      raf = requestAnimationFrame(frame);
      try {
        draw(now);
      } catch (e) {
        console.warn("tree frame", e);
      }
    };
    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const L = live.current;
      if (L.settings.style !== style) {
        style = L.settings.style;
        parts = makeParticles(style, Boolean(L.small));
      }
      const pal = PALETTES[style];
      const target = L.settings.lit && !L.dark ? 1 : 0.16;
      bright += (target - bright) * Math.min(1, dt * 1.6);
      rot += ((dt * Math.PI * 2) / TURN_SECONDS) * (0.35 + 0.65 * bright) * (reduce ? 0.2 : 1);
      const t = now / 1000;

      // geometry: the tree fills the canvas height, keeps its proportions
      const treeH = Math.min(H * 0.8, W * 1.2);
      const baseR = treeH * 0.37;
      const cx = W / 2;
      const top = (H - treeH) / 2 + treeH * 0.02;
      const tilt = 0.16; // we look slightly from above
      const breathe = 1 + Math.sin(t * 0.8) * 0.012;
      const project = (h: number, a: number, rr: number) => {
        const R = baseR * h * rr * breathe;
        const ang = a + rot + Math.sin(t * 0.6 + h * 3) * 0.02 * h; // a little wind
        const x = Math.sin(ang) * R;
        const z = Math.cos(ang) * R; // + towards us
        const zN = z / (baseR || 1);
        const persp = 1 + zN * 0.12;
        return { x: cx + x * persp, y: top + h * treeH + z * tilt, z: zN, s: persp };
      };

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      // soft glow behind the tree
      const g = ctx.createRadialGradient(cx, top + treeH * 0.62, 0, cx, top + treeH * 0.62, treeH * 0.75);
      g.addColorStop(0, `rgba(${pal.glow},${0.13 * bright})`);
      g.addColorStop(1, `rgba(${pal.glow},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      const pointScale = Math.max(0.6, treeH / 760);
      const drawParticles = (list: Particle[], front: boolean, alphaK: number) => {
        ctx.globalCompositeOperation = "lighter";
        for (const p of list) {
          const q = project(p.h, p.a, p.rr);
          if (front !== q.z >= 0) continue;
          const tw = 0.55 + 0.45 * Math.sin(t * p.speed + p.phase);
          const depth = 0.35 + 0.65 * ((q.z + 1) / 2);
          const al = alphaK * tw * depth * bright;
          if (al < 0.02) continue;
          ctx.globalAlpha = Math.min(1, al);
          const s = p.size * q.s * pointScale * (0.7 + 0.5 * depth) * 2.6;
          ctx.drawImage(sprite("dot", p.color), q.x - s, q.y - s, s * 2, s * 2);
        }
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
      };

      // floor ring
      drawParticles(parts.floor, false, 0.5);
      drawParticles(parts.floor, true, 0.7);

      // guests: positions on the cone, golden-angle spread, eased when the crowd grows
      const ph = L.photos;
      const n = ph.length;
      const M = Math.max(n, 10);
      const orn = Math.max(small ? 4 : 10, Math.min(small ? 14 : 56, (treeH * 0.3) / Math.sqrt(M + 6)));
      const placed: { p: (typeof ph)[number]; x: number; y: number; z: number; r: number; i: number }[] = [];
      const seed = L.settings.seed;
      for (let i = 0; i < n; i++) {
        const p = ph[i];
        const hT = 0.14 + 0.84 * Math.sqrt((i + 0.6) / M);
        const aT = i * GOLDEN + seed * 0.7;
        let e = ease.current.get(p.id);
        if (!e) {
          e = { h: hT, a: aT };
          ease.current.set(p.id, e);
        }
        e.h += (hT - e.h) * Math.min(1, dt * 2);
        e.a += (aT - e.a) * Math.min(1, dt * 2);
        const q = project(e.h, e.a, 0.98);
        const r = orn * (0.62 + 0.38 * ((q.z + 1) / 2)) * q.s;
        placed.push({ p, x: q.x, y: q.y, z: q.z, r, i });
        positions.current.set(p.id, { x: q.x, y: q.y, r });
      }
      if (ease.current.size > n + 50) {
        const keep = new Set(ph.map((p) => p.id));
        for (const k of ease.current.keys()) if (!keep.has(k)) ease.current.delete(k);
      }
      placed.sort((a, b) => a.z - b.z);

      const drawGuest = (g0: (typeof placed)[number]) => {
        const { p } = g0;
        if (L.hidden?.has(p.id)) return;
        const f = faces.current.get(p.id);
        let k = 1;
        if (L.popId?.has(p.id)) {
          if (!pops.current.has(p.id)) pops.current.set(p.id, now);
          const u = Math.min(1, (now - (pops.current.get(p.id) as number)) / 900);
          k = Math.max(0, 1 + 2.7 * Math.pow(u - 1, 3) + 1.7 * Math.pow(u - 1, 2)); // ease-out-back: 0 → 1.1 → 1
        } else if (pops.current.has(p.id)) pops.current.delete(p.id);
        const hl = L.highlight === p.id;
        const r = g0.r * k * (hl ? 1.9 : 1);
        if (r < 0.5) return;
        const depth = (g0.z + 1) / 2;
        const ring = (FRAME_COLORS[p.frame] ?? FRAME_COLORS.gold).ring;
        ctx.globalAlpha = hl ? 1 : (0.38 + 0.62 * depth) * (0.35 + 0.65 * bright);
        // hanging thread
        ctx.strokeStyle = "rgba(238,243,251,0.25)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(g0.x, g0.y - r);
        ctx.lineTo(g0.x, g0.y - r - r * 0.5);
        ctx.stroke();
        // glow + ring
        if (depth > 0.6 || hl) {
          const gr = r * (hl ? 2.4 : 1.45);
          const a0 = ctx.globalAlpha;
          ctx.globalAlpha = a0 * (hl ? 1 : 0.8 * bright);
          ctx.drawImage(sprite("glow", hl ? "#ffffff" : ring), g0.x - gr, g0.y - gr, gr * 2, gr * 2);
          ctx.globalAlpha = a0;
        }
        const shape = live.current.settings.ornament;
        const v = f?.video;
        const live2 = v && v.readyState >= 2 && v.videoWidth;
        if (live2 || shape === "star") {
          // videos and stars need a clip; plain circles use the ready round bitmap (much faster)
          ctx.save();
          pathFor(ctx, shape, g0.x, g0.y, r);
          ctx.fillStyle = "#101826";
          ctx.fill();
          ctx.clip();
          if (live2 && v) {
            const s = Math.max((2 * r) / v.videoWidth, (2 * r) / v.videoHeight);
            ctx.drawImage(v, g0.x - (v.videoWidth * s) / 2, g0.y - (v.videoHeight * s) / 2, v.videoWidth * s, v.videoHeight * s);
            ctx.drawImage(sprite("shine", "#fff"), g0.x - r, g0.y - r, r * 2, r * 2);
          } else if (f?.img) {
            const r2 = r * 1.15;
            ctx.drawImage(r < 40 && f.imgSmall ? f.imgSmall : f.img, g0.x - r2, g0.y - r2, r2 * 2, r2 * 2);
          }
          ctx.restore();
        } else if (f?.img) {
          ctx.drawImage(r < 40 && f.imgSmall ? f.imgSmall : f.img, g0.x - r, g0.y - r, r * 2, r * 2);
        } else {
          ctx.fillStyle = "#101826";
          ctx.beginPath();
          ctx.arc(g0.x, g0.y, r, 0, Math.PI * 2);
          ctx.fill();
        }
        pathFor(ctx, shape, g0.x, g0.y, r);
        ctx.lineWidth = Math.max(1.5, r * (hl ? 0.14 : 0.1));
        ctx.strokeStyle = hl ? "#ffffff" : ring;
        ctx.stroke();
        if (shape === "bauble") {
          ctx.fillStyle = ring;
          ctx.fillRect(g0.x - r * 0.18, g0.y - r * 1.12, r * 0.36, r * 0.18);
        }
        // name under the front ones
        if (!L.small && L.settings.names && p.name && (hl || (r >= 22 && depth > 0.62))) {
          const fs = Math.max(11, Math.min(18, r * 0.42)) * (hl ? 1.3 : 1);
          ctx.font = `600 ${fs}px Onest, system-ui, sans-serif`;
          const tw = ctx.measureText(p.name).width;
          const y = g0.y + r + fs * 0.9;
          ctx.fillStyle = "rgba(6,9,18,0.7)";
          roundRect(ctx, g0.x - tw / 2 - fs * 0.5, y - fs * 0.8, tw + fs, fs * 1.4, fs * 0.7);
          ctx.fill();
          ctx.fillStyle = "#eef3fb";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(p.name, g0.x, y - fs * 0.08);
        }
        ctx.globalAlpha = 1;
      };

      // back → front: dust & strands behind, guests behind, then the front half
      drawParticles(parts.dust, false, 0.55);
      drawParticles(parts.strands, false, 0.55);
      for (const g1 of placed) if (g1.z < 0 && L.highlight !== g1.p.id) drawGuest(g1);
      drawParticles(parts.dust, true, 0.8);
      drawParticles(parts.strands, true, 1);
      for (const g1 of placed) if (g1.z >= 0 && L.highlight !== g1.p.id) drawGuest(g1);
      const hlG = placed.find((g1) => g1.p.id === L.highlight);
      if (hlG) drawGuest(hlG);

      // star: a breathing sparkle
      const sx = cx;
      const sy = top - treeH * 0.01;
      const pulse = 0.85 + 0.15 * Math.sin(t * 2.1);
      const sr = treeH * 0.05 * pulse;
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.15 + 0.45 * bright;
      ctx.drawImage(sprite("glow", pal.star), sx - sr * 2.4, sy - sr * 2.4, sr * 4.8, sr * 4.8);
      ctx.globalAlpha = 1;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(t * 0.15);
      ctx.fillStyle = pal.star;
      ctx.globalAlpha = 0.35 + 0.65 * bright;
      for (let k2 = 0; k2 < 2; k2++) {
        ctx.rotate(k2 ? Math.PI / 4 : 0);
        const len = k2 ? sr * 1.2 : sr * 2.1;
        const wid = k2 ? sr * 0.16 : sr * 0.24;
        for (let j = 0; j < 4; j++) {
          ctx.rotate(Math.PI / 2);
          ctx.beginPath();
          ctx.moveTo(0, -wid);
          ctx.quadraticCurveTo(wid * 0.3, -wid * 0.3, len, 0);
          ctx.quadraticCurveTo(wid * 0.3, wid * 0.3, 0, wid);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.beginPath();
      ctx.arc(0, 0, sr * 0.28, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.restore();
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      // the year under the star
      if (live.current.settings.star && !L.small) {
        ctx.font = `700 ${Math.max(11, treeH * 0.022)}px Unbounded, system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = `rgba(238,243,251,${0.35 + 0.5 * bright})`;
        ctx.fillText(live.current.settings.star.toUpperCase(), sx, top + treeH * 1.075);
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [small]);

  useEffect(
    () => () => {
      for (const f of faces.current.values()) {
        f.video?.pause();
        if (f.video) f.video.src = "";
      }
    },
    [],
  );

  return <canvas ref={canvasRef} className={className ?? "live-tree"} aria-hidden />;
}

function pathFor(ctx: CanvasRenderingContext2D, shape: string, x: number, y: number, r: number) {
  ctx.beginPath();
  if (shape === "star") {
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rad = i % 2 ? r * 0.55 : r * 1.12;
      const px = x + Math.cos(a) * rad;
      const py = y + Math.sin(a) * rad + r * 0.08;
      if (i) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    }
    ctx.closePath();
  } else {
    ctx.arc(x, y, r, 0, Math.PI * 2);
  }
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

function hexA(hex: string, a: number) {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return `rgba(255,255,255,${a})`;
  return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${a})`;
}
