"use client";

import { memo, useEffect, useId, useMemo, useRef } from "react";
import { APEX_Y, BASE_Y, CX, halfWidthAt, makeSlots, rng, spiralPath, tierFor, VB_H, VB_W } from "@/lib/geometry";
import { paintTree, tinselCurves } from "@/lib/paintTree";
import { frameVars, type PublicPhoto, type Settings, type TreeStyle } from "@/lib/types";

type Look = { bulbs: string[]; fairy: string; star: [string, string, string]; spiral?: string; shimmer: string };

const LOOKS: Record<TreeStyle, Look> = {
  classic: { bulbs: ["#ffcf5a", "#ff3b4f", "#4fc3ff", "#7dff9a", "#ff8a3d", "#fff1c9"], fairy: "#ffe9a8", star: ["#fff4b0", "#f2b52a", "#a8700c"], shimmer: "#fff6d0" },
  gold: { bulbs: ["#fff3d0", "#ffe08a", "#ffffff", "#ffd27a"], fairy: "#fff6dc", star: ["#ffffff", "#f3e3b5", "#b9974a"], shimmer: "#ffffff" },
  frost: { bulbs: ["#bfe9ff", "#ffffff", "#7fc8ff", "#d7c8ff"], fairy: "#e6f6ff", star: ["#ffffff", "#bfe3ff", "#5b8fbf"], shimmer: "#ffffff" },
  neon: { bulbs: ["#39ffb6", "#ff4fd8", "#5cc8ff", "#fff36b"], fairy: "#fff36b", star: ["#fffbd0", "#fff36b", "#c9a400"], shimmer: "#ff9cf0" },
  spiral: { bulbs: ["#ffd166", "#ffffff", "#ffb347"], fairy: "#ffe3a3", star: ["#fff4b0", "#f2b52a", "#a8700c"], spiral: "#ffd166", shimmer: "#fff6d0" },
};

/** Garland wires hang between the tinsel rows. */
function garlandCurves() {
  const H = BASE_Y - APEX_Y;
  return [0.19, 0.41, 0.63, 0.84].map((f, i) => {
    const y = APEX_Y + H * f;
    const hw = halfWidthAt(y) * 0.98;
    const right = i % 2 === 0;
    const y0 = y + (right ? 28 : -26);
    const y1 = y + (right ? -26 : 28);
    return { x0: CX - hw, y0, cx: CX + (right ? -40 : 40), cy: y + 62 + i * 8, x1: CX + hw, y1 };
  });
}

function onQuad(c: { x0: number; y0: number; cx: number; cy: number; x1: number; y1: number }, t: number) {
  const a = (1 - t) * (1 - t);
  const b = 2 * (1 - t) * t;
  const d = t * t;
  const x = a * c.x0 + b * c.cx + d * c.x1;
  const y = a * c.y0 + b * c.cy + d * c.y1;
  // tangent → bulbs hang perpendicular, pointing down
  const tx = 2 * (1 - t) * (c.cx - c.x0) + 2 * t * (c.x1 - c.cx);
  const ty = 2 * (1 - t) * (c.cy - c.y0) + 2 * t * (c.y1 - c.cy);
  return { x, y, angle: (Math.atan2(ty, tx) * 180) / Math.PI };
}

function starPoints(cx: number, cy: number, R: number, r: number) {
  const outer: [number, number][] = [];
  const inner: [number, number][] = [];
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
    const b = a + Math.PI / 5;
    outer.push([cx + Math.cos(a) * R, cy + Math.sin(a) * R]);
    inner.push([cx + Math.cos(b) * r, cy + Math.sin(b) * r]);
  }
  return { outer, inner };
}

const SPIRAL = spiralPath(6.5, 420);

/** The painted tree (canvas) — repainted only when the style or size changes. */
const PaintedTree = memo(function PaintedTree({ style, width, seed }: { style: TreeStyle; width: number; seed: number }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (ref.current && width > 0) paintTree(ref.current, style, width, seed);
  }, [style, width, seed]);
  return <canvas ref={ref} className="tree-canvas" aria-hidden />;
});

/** Lights, tinsel glints, spiral and the star — animated with CSS only. */
const TreeLights = memo(function TreeLights({ style, garlandOn, star, small }: { style: TreeStyle; garlandOn: boolean; star: string; small: boolean }) {
  const look = LOOKS[style];
  const u = useId().replace(/[^a-zA-Z0-9]/g, "");
  const id = (n: string) => `${n}${u}`;
  const url = (n: string) => `url(#${n}${u})`;

  const garland = useMemo(() => {
    if (style === "spiral") {
      return SPIRAL.pts
        .filter((_, i) => i % 6 === 0)
        .map((p, i) => ({ x: p.x, y: p.y, angle: 0, c: look.bulbs[i % look.bulbs.length], back: !p.front }));
    }
    return garlandCurves().flatMap((c, row) => {
      const n = 9 + row * 3;
      return Array.from({ length: n - 1 }, (_, k) => {
        const p = onQuad(c, (k + 1) / n);
        return { ...p, c: look.bulbs[(k + row) % look.bulbs.length], back: false };
      });
    });
  }, [style, look.bulbs]);

  const fairy = useMemo(() => {
    const r = rng(42);
    const pts: { x: number; y: number; d: number; s: number }[] = [];
    const n = small ? 40 : 110;
    while (pts.length < n) {
      const y = APEX_Y + 40 + r() * (BASE_Y - APEX_Y - 40);
      const hw = halfWidthAt(y) * 0.95;
      pts.push({ x: CX + (r() * 2 - 1) * hw, y, d: r() * 3, s: 0.6 + r() * 0.9 });
    }
    return pts;
  }, [small]);

  const starY = APEX_Y - 52;
  const { outer, inner } = starPoints(CX, starY, 74, 31);

  return (
    <svg className="tree-svg" viewBox={`0 0 ${VB_W} ${VB_H}`} preserveAspectRatio="xMidYMid meet" aria-hidden>
      <defs>
        <radialGradient id={id("halo")}>
          <stop offset="0" stopColor="#fff" stopOpacity="0.9" />
          <stop offset="0.25" stopColor="#fff" stopOpacity="0.35" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={id("treeGlow")} cx="0.5" cy="0.55" r="0.5">
          <stop offset="0" stopColor={look.star[1]} stopOpacity="0.32" />
          <stop offset="1" stopColor={look.star[1]} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id("ray")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={look.star[0]} stopOpacity="0.9" />
          <stop offset="1" stopColor={look.star[0]} stopOpacity="0" />
        </linearGradient>
        <filter id={id("blur")} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
        <filter id={id("glow")} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="4" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* warm light around the tree (behind everything thanks to mix-blend on the canvas layer) */}
      <ellipse className="tree-halo" cx={CX} cy={(APEX_Y + BASE_Y) / 2 + 40} rx={520} ry={600} fill={url("treeGlow")} />

      {style === "spiral" ? (
        <g className="spiral">
          <path d={`M ${CX} ${APEX_Y} L ${CX - 445} ${BASE_Y} L ${CX + 445} ${BASE_Y} Z`} fill="rgba(255,209,102,0.04)" stroke="rgba(255,209,102,0.18)" strokeWidth="2" />
          <path d={SPIRAL.path} fill="none" stroke={look.spiral} strokeWidth="5" strokeLinecap="round" filter={url("glow")} className="spiral-line" />
        </g>
      ) : null}

      {/* fairy lights: tiny warm points all over the branches */}
      <g className="fairy">
        {fairy.map((p, i) => (
          <g key={i} className="fl" style={{ animationDelay: `${p.d}s` }}>
            <circle cx={p.x} cy={p.y} r={9 * p.s} fill={url("halo")} opacity="0.55" style={{ mixBlendMode: "screen" }} />
            <circle cx={p.x} cy={p.y} r={2.1 * p.s} fill={look.fairy} />
          </g>
        ))}
      </g>

      {/* tinsel glints running along the drapes */}
      {style !== "spiral" ? (
        <g className="shimmer">
          {tinselCurves().map((c, i) => (
            <path
              key={i}
              d={`M ${c.x0} ${c.y0} Q ${c.cx} ${c.cy} ${c.x1} ${c.y1}`}
              fill="none"
              stroke={look.shimmer}
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray="1.5 38"
              filter={url("glow")}
              style={{ animationDelay: `${i * -1.3}s` }}
            />
          ))}
        </g>
      ) : null}

      {/* garland: wire + glass bulbs with halos */}
      {garlandOn ? (
        <g className="garland">
          {style !== "spiral"
            ? garlandCurves().map((c, i) => (
                <path key={i} d={`M ${c.x0} ${c.y0} Q ${c.cx} ${c.cy} ${c.x1} ${c.y1}`} fill="none" stroke="rgba(20,30,20,0.85)" strokeWidth="2.2" />
              ))
            : null}
          {garland.map((b, i) => (
            <g key={i} className="bulb" style={{ animationDelay: `${((i * 0.29) % 2.6).toFixed(2)}s`, opacity: b.back ? 0.45 : 1 }}>
              <circle cx={b.x} cy={b.y + 9} r={small ? 16 : 24} fill={b.c} opacity="0.35" filter={url("blur")} className="bulb-halo" />
              <g transform={`translate(${b.x} ${b.y}) rotate(${b.angle})`}>
                <rect x={-3.2} y={-1} width={6.4} height={6} rx={1.2} fill="#2a3a2a" />
                <ellipse cx={0} cy={13} rx={5.6} ry={9.5} fill={b.c} />
                <ellipse cx={-1.8} cy={10} rx={1.6} ry={4} fill="#fff" opacity="0.75" />
              </g>
            </g>
          ))}
        </g>
      ) : null}

      {/* star */}
      <g className="star">
        <g className="star-rays" style={{ transformOrigin: `${CX}px ${starY}px` }}>
          {Array.from({ length: 12 }, (_, i) => (
            <polygon
              key={i}
              points={`${CX - 6},${starY} ${CX + 6},${starY} ${CX},${starY - (i % 2 ? 150 : 210)}`}
              fill={url("ray")}
              opacity={i % 2 ? 0.35 : 0.55}
              transform={`rotate(${i * 30} ${CX} ${starY})`}
            />
          ))}
        </g>
        <circle cx={CX} cy={starY} r={70} fill={look.star[1]} opacity="0.45" filter={url("blur")} />
        {outer.map((o, i) => {
          const inPrev = inner[(i + 4) % 5];
          const inNext = inner[i];
          return (
            <g key={i}>
              <polygon points={`${CX},${starY} ${inPrev[0]},${inPrev[1]} ${o[0]},${o[1]}`} fill={look.star[0]} />
              <polygon points={`${CX},${starY} ${o[0]},${o[1]} ${inNext[0]},${inNext[1]}`} fill={look.star[2]} />
            </g>
          );
        })}
        <polygon
          points={outer.flatMap((o, i) => [`${o[0]},${o[1]}`, `${inner[i][0]},${inner[i][1]}`]).join(" ")}
          fill="none"
          stroke={look.star[0]}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        {star ? (
          <g>
            <rect x={CX - (star.length * 9 + 14)} y={starY + 70} width={star.length * 18 + 28} height={34} rx={17} fill="rgba(10,8,2,0.55)" stroke={look.star[1]} strokeWidth="2" />
            <text x={CX} y={starY + 94} textAnchor="middle" className="star-text" fill={look.star[0]}>
              {star}
            </text>
          </g>
        ) : null}
      </g>
    </svg>
  );
});

export type TreeViewProps = {
  settings: Settings;
  photos: PublicPhoto[];
  /** Tree box in CSS px (keeps 1000×1200 proportions inside). */
  width: number;
  height: number;
  hidden?: Set<string>;
  highlight?: string | null;
  popId?: Set<string>;
  /** Which video ornaments may play right now (the rest show their first frame). */
  playVideos?: Set<string> | "all";
  dark?: boolean;
  preview?: boolean;
};

export function TreeView({ settings, photos, width, height, hidden, highlight, popId, playVideos = "all", dark, preview }: TreeViewProps) {
  const slots = useMemo(() => makeSlots(tierFor(photos.length), settings.seed), [photos.length, settings.seed]);
  const lit = settings.lit && !dark;
  const scale = width / VB_W;
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;

  return (
    <div className={`tree-box style-${settings.style}${lit ? " lit" : " unlit"}${preview ? " preview" : ""}`} style={{ width, height }}>
      <PaintedTree style={settings.style} width={width} seed={7} />
      <TreeLights style={settings.style} garlandOn={settings.garland} star={settings.star} small={Boolean(preview) || width < 400} />
      <div className="orn-layer">
        {photos.map((p, i) => {
          const s = slots[i];
          if (!s) return null;
          const px = s.r * 2 * scale;
          const isHidden = hidden?.has(p.id);
          const play = p.video && !isHidden && (playVideos === "all" || playVideos.has(p.id));
          return (
            <div
              key={p.id}
              data-orn={p.id}
              className={`orn orn-${settings.ornament}${highlight === p.id ? " hl" : ""}${popId?.has(p.id) ? " pop" : ""}${px < 34 ? " tiny" : ""}`}
              style={{
                left: pct(s.x - s.r, VB_W),
                top: pct(s.y - s.r, VB_H),
                width: pct(s.r * 2, VB_W),
                opacity: isHidden ? 0 : 1,
                animationDelay: `${((i * 0.37) % 3).toFixed(2)}s`,
                ["--bw" as string]: `${Math.max(1.5, px * 0.075).toFixed(1)}px`,
                ...frameVars(p.frame),
              }}
            >
              {settings.ornament === "bauble" ? (
                <>
                  <span className="orn-string" />
                  <span className="orn-cap" />
                </>
              ) : null}
              <div className="orn-ball">
                <div className="orn-face">
                  {play ? (
                    <video src={p.video} poster={p.src} muted loop playsInline autoPlay preload="auto" />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.src} alt="" draggable={false} decoding="async" />
                  )}
                </div>
              </div>
              {p.video && px >= 40 ? <span className="orn-live">●</span> : null}
              {settings.names && px >= 60 && p.name ? (
                <span className="orn-name" style={{ fontSize: Math.max(11, Math.min(20, px * 0.17)) }}>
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
