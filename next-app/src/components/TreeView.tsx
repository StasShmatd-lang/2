"use client";

import { memo, useId, useMemo } from "react";
import {
  APEX_Y,
  BASE_Y,
  CX,
  garland,
  layerPaths,
  makeSlots,
  spiralPath,
  tierFor,
  VB_H,
  VB_W,
} from "@/lib/geometry";
import { FRAME_COLORS, type PublicPhoto, type Settings, type TreeStyle } from "@/lib/types";

type Look = {
  fillA: string;
  fillB: string;
  edge: string;
  glow?: string;
  trunk: string;
  star: string;
  starGlow: string;
  bulbs: string[];
  emptyBall: string[];
};

export const LOOKS: Record<TreeStyle, Look> = {
  classic: {
    fillA: "#2f9a4c",
    fillB: "#0b4421",
    edge: "rgba(180,255,190,0.18)",
    trunk: "#6b3f1d",
    star: "#ffd54a",
    starGlow: "rgba(255,213,74,0.9)",
    bulbs: ["#ffd166", "#ff4f6d", "#7be0ff", "#ffffff"],
    emptyBall: ["#e63946", "#f4c430", "#4cc9f0", "#f1faee"],
  },
  neon: {
    fillA: "rgba(57,255,182,0.10)",
    fillB: "rgba(255,79,216,0.06)",
    edge: "#39ffb6",
    glow: "#39ffb6",
    trunk: "#ff4fd8",
    star: "#fff36b",
    starGlow: "rgba(255,243,107,1)",
    bulbs: ["#39ffb6", "#ff4fd8", "#5cc8ff", "#fff36b"],
    emptyBall: ["#39ffb6", "#ff4fd8", "#5cc8ff", "#fff36b"],
  },
  gold: {
    fillA: "#f7dc8a",
    fillB: "#9b6b18",
    edge: "rgba(255,245,210,0.55)",
    trunk: "#5a3a12",
    star: "#fffaf0",
    starGlow: "rgba(255,240,200,1)",
    bulbs: ["#fff6d6", "#ffe08a", "#ffffff"],
    emptyBall: ["#ffffff", "#7a1626", "#1f3b2d", "#fff1c1"],
  },
  frost: {
    fillA: "#f3fbff",
    fillB: "#7fa9cc",
    edge: "rgba(255,255,255,0.8)",
    trunk: "#7d8da3",
    star: "#dff4ff",
    starGlow: "rgba(160,220,255,1)",
    bulbs: ["#bfe9ff", "#ffffff", "#9ad0ff"],
    emptyBall: ["#5cc8ff", "#c7d2fe", "#ffffff", "#93c5fd"],
  },
  spiral: {
    fillA: "rgba(255,214,102,0.05)",
    fillB: "rgba(255,214,102,0.0)",
    edge: "rgba(255,214,102,0.25)",
    glow: "#ffd166",
    trunk: "transparent",
    star: "#ffd166",
    starGlow: "rgba(255,209,102,1)",
    bulbs: ["#ffd166", "#ffffff", "#ffb347"],
    emptyBall: ["#ffd166", "#ff4f6d", "#ffffff", "#7be0ff"],
  },
};

function starPoints(cx: number, cy: number, R: number, r: number) {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 ? r : R;
    pts.push(`${(cx + Math.cos(a) * rad).toFixed(1)},${(cy + Math.sin(a) * rad).toFixed(1)}`);
  }
  return pts.join(" ");
}

const LAYERS = layerPaths();
const GARLAND = garland();
const SPIRAL = spiralPath();

/** The tree drawing itself (no photos). Memoized: it only changes with style / lights. */
const TreeArt = memo(function TreeArt({ style, lit, garlandOn, star }: { style: TreeStyle; lit: boolean; garlandOn: boolean; star: string }) {
  const look = LOOKS[style];
  const outline = style === "neon" || style === "spiral";
  const starY = APEX_Y - 48;
  const u = useId().replace(/[^a-zA-Z0-9]/g, "");
  const id = (n: string) => `${n}${u}`;
  const ref = (n: string) => `url(#${n}${u})`;
  return (
    <svg className="tree-svg" viewBox={`0 0 ${VB_W} ${VB_H}`} preserveAspectRatio="xMidYMid meet" aria-hidden>
      <defs>
        <linearGradient id={id("tg")} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={look.fillA} />
          <stop offset="1" stopColor={look.fillB} />
        </linearGradient>
        <radialGradient id={id("halo")} cx="0.5" cy="0.55" r="0.5">
          <stop offset="0" stopColor={look.starGlow} stopOpacity="0.28" />
          <stop offset="1" stopColor={look.starGlow} stopOpacity="0" />
        </radialGradient>
        <filter id={id("glow")} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="6" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <filter id={id("soft")} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="3" />
        </filter>
      </defs>

      {/* warm glow behind the tree */}
      <ellipse cx={CX} cy={(APEX_Y + BASE_Y) / 2 + 60} rx={560} ry={560} fill={ref("halo")} className="tree-halo" />

      {/* trunk + floor shadow */}
      <ellipse cx={CX} cy={BASE_Y + 110} rx={330} ry={26} fill="rgba(0,0,0,0.35)" />
      {style !== "spiral" ? (
        <rect x={CX - 48} y={BASE_Y - 10} width={96} height={110} rx={10} fill={look.trunk} stroke={outline ? look.edge : "none"} strokeWidth={outline ? 4 : 0} filter={outline ? ref("glow") : undefined} />
      ) : null}

      {style === "spiral" ? (
        <g>
          <path d={`M ${CX} ${APEX_Y} L ${CX - 445} ${BASE_Y} L ${CX + 445} ${BASE_Y} Z`} fill={ref("tg")} stroke={look.edge} strokeWidth="2" />
          <path d={SPIRAL.path} fill="none" stroke={look.glow} strokeWidth="5" strokeLinecap="round" filter={ref("glow")} className="spiral-line" opacity={lit ? 0.9 : 0.2} />
        </g>
      ) : (
        <g filter={outline ? ref("glow") : undefined}>
          {LAYERS.map((d, i) => (
            <path
              key={i}
              d={d}
              fill={ref("tg")}
              stroke={outline ? (i % 2 ? "#ff4fd8" : look.edge) : look.edge}
              strokeWidth={outline ? 5 : 2}
              strokeLinejoin="round"
            />
          ))}
          {style === "frost" || style === "classic"
            ? LAYERS.map((d, i) => (
                <path key={`s${i}`} d={d} fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth={style === "frost" ? 9 : 0} strokeDasharray="2 26" strokeLinecap="round" />
              ))
            : null}
        </g>
      )}

      {garlandOn ? (
        <g className={lit ? "garland on" : "garland"}>
          {style !== "spiral"
            ? GARLAND.map((g, i) => <path key={i} d={g.path} fill="none" stroke="rgba(255,240,200,0.35)" strokeWidth="2.5" />)
            : null}
          {(style === "spiral"
            ? SPIRAL.pts.filter((_, i) => i % 7 === 0).map((p) => ({ x: p.x, y: p.y }))
            : GARLAND.flatMap((g) => g.bulbs)
          ).map((b, i) => {
            const c = look.bulbs[i % look.bulbs.length];
            return (
              <g key={i} className="bulb" style={{ animationDelay: `${(i * 0.137) % 2.4}s` }}>
                <circle cx={b.x} cy={b.y} r={13} fill={c} filter={ref("soft")} opacity="0.8" />
                <circle cx={b.x} cy={b.y} r={5.5} fill={c} />
              </g>
            );
          })}
        </g>
      ) : null}

      {/* star */}
      <g className={lit ? "star on" : "star"}>
        <polygon points={starPoints(CX, starY, 78, 34)} fill={look.starGlow} filter={ref("soft")} opacity="0.7" />
        <polygon points={starPoints(CX, starY, 70, 30)} fill={look.star} stroke="rgba(255,255,255,0.9)" strokeWidth="3" />
        {star ? (
          <text x={CX} y={starY + 9} textAnchor="middle" className="star-text" fontSize={star.length > 4 ? 18 : 24}>
            {star}
          </text>
        ) : null}
      </g>
    </svg>
  );
});

export type TreeViewProps = {
  settings: Settings;
  photos: PublicPhoto[];
  /** Tree box in CSS px (the tree keeps 1000×1200 proportions inside). */
  width: number;
  height: number;
  hidden?: Set<string>;
  highlight?: string | null;
  popId?: Set<string>;
  dark?: boolean;
  preview?: boolean;
};

export function TreeView({ settings, photos, width, height, hidden, highlight, popId, dark, preview }: TreeViewProps) {
  const slots = useMemo(() => makeSlots(tierFor(photos.length), settings.seed), [photos.length, settings.seed]);
  const lit = settings.lit && !dark;
  const look = LOOKS[settings.style];
  const scale = width / VB_W;
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;

  return (
    <div className={`tree-box${lit ? " lit" : " unlit"}${preview ? " preview" : ""}`} style={{ width, height }}>
      <TreeArt style={settings.style} lit={lit} garlandOn={settings.garland} star={settings.star} />
      <div className="orn-layer">
        {slots.slice(photos.length).map((s, i) => (
          <span
            key={`e${i}`}
            className="orn-empty"
            style={{
              left: pct(s.x - s.r * 0.32, VB_W),
              top: pct(s.y - s.r * 0.32, VB_H),
              width: pct(s.r * 0.64, VB_W),
              background: `radial-gradient(circle at 35% 30%, #fff 0 8%, ${look.emptyBall[i % look.emptyBall.length]} 30%, rgba(0,0,0,0.35) 100%)`,
            }}
          />
        ))}
        {photos.map((p, i) => {
          const s = slots[i];
          if (!s) return null;
          const px = s.r * 2 * scale;
          const frame = FRAME_COLORS[p.frame] ?? FRAME_COLORS.gold;
          const isHidden = hidden?.has(p.id);
          return (
            <div
              key={p.id}
              data-orn={p.id}
              className={`orn orn-${settings.ornament}${highlight === p.id ? " hl" : ""}${popId?.has(p.id) ? " pop" : ""}`}
              style={{
                left: pct(s.x - s.r, VB_W),
                top: pct(s.y - s.r, VB_H),
                width: pct(s.r * 2, VB_W),
                opacity: isHidden ? 0 : 1,
                animationDelay: `${(i * 0.37) % 3}s`,
                ["--ring" as string]: frame.ring,
                ["--glow" as string]: frame.glow,
                ["--bw" as string]: `${Math.max(2, px * 0.06)}px`,
              }}
            >
              <div className="orn-ball">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.src} alt="" draggable={false} loading="eager" decoding="async" />
              </div>
              {settings.names && px >= 46 ? (
                <span className="orn-name" style={{ fontSize: Math.max(10, Math.min(22, px * 0.2)) }}>
                  {p.name}
                </span>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
