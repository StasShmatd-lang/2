/** Tree drawing space. Everything on the hall screen is laid out in these units, then scaled. */
export const VB_W = 1000;
export const VB_H = 1200;
export const APEX_Y = 165;
export const BASE_Y = 1035;
export const HALF_BASE = 445;
export const CX = VB_W / 2;

export type Slot = { x: number; y: number; r: number };

/** Places on the tree grow in steps, so the tree only rearranges now and then, not on every photo. */
// Starts at 30 places: the first guests are spread over the whole tree, never one giant column.
const TIERS = [30, 45, 64, 90, 120, 160, 210, 270, 340, 420, 520, 640];

export function tierFor(count: number) {
  return TIERS.find((t) => t >= count) ?? Math.ceil(count / 100) * 100;
}

export function halfWidthAt(y: number) {
  return (HALF_BASE * Math.max(0, y - APEX_Y)) / (BASE_Y - APEX_Y);
}

export function rng(seed: number) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function grid(d: number): { x: number; y: number }[] {
  const pts: { x: number; y: number }[] = [];
  const rowH = d * 0.88;
  let row = 0;
  for (let y = APEX_Y + d * 1.05; y <= BASE_Y - d * 0.5; y += rowH, row++) {
    const hw = halfWidthAt(y) - d * 0.48;
    if (hw < 0) continue;
    const off = row % 2 ? 0.5 : 0;
    const kMax = Math.floor(hw / d + 1);
    for (let k = -kMax; k <= kMax; k++) {
      const x = CX + (k + off) * d;
      if (Math.abs(x - CX) <= hw + 0.01) pts.push({ x, y });
    }
  }
  return pts;
}

/** Largest ornaments that still give at least `capacity` places, in a stable shuffled order. */
export function makeSlots(capacity: number, seed: number): Slot[] {
  let lo = 6;
  let hi = 420;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (grid(mid).length >= capacity) lo = mid;
    else hi = mid;
  }
  const d = lo;
  const rand = rng(seed * 7919 + capacity);
  const pts = grid(d).map((p) => ({
    x: p.x + (rand() - 0.5) * d * 0.16,
    y: p.y + (rand() - 0.5) * d * 0.16,
    r: d * 0.43,
  }));
  // Order: each next guest goes to the place farthest from everyone already hanging,
  // so 1, 5 or 50 people always look evenly spread over the whole tree.
  const n = pts.length;
  const order: Slot[] = [];
  const used = new Uint8Array(n);
  const minD = new Float64Array(n).fill(Infinity);
  let cur = 0;
  let best = Infinity;
  const startY = APEX_Y + (BASE_Y - APEX_Y) * 0.58;
  for (let i = 0; i < n; i++) {
    const dd = Math.hypot(pts[i].x - CX, pts[i].y - startY) + rand() * d * 0.5;
    if (dd < best) {
      best = dd;
      cur = i;
    }
  }
  for (let k = 0; k < n; k++) {
    used[cur] = 1;
    order.push(pts[cur]);
    let next = -1;
    let far = -1;
    for (let i = 0; i < n; i++) {
      if (used[i]) continue;
      // spread sideways a bit more than up/down, so the first guests decorate the whole width
      const dist = Math.hypot(pts[i].x - pts[cur].x, (pts[i].y - pts[cur].y) * 0.9);
      if (dist < minD[i]) minD[i] = dist;
      const score = minD[i] + rand() * d * 0.35;
      if (score > far) {
        far = score;
        next = i;
      }
    }
    if (next < 0) break;
    cur = next;
  }
  return order;
}

/** Tree layers: from the top, each a bit wider, bottom edge scalloped like fir branches. */
export function layerPaths(): string[] {
  const layers = 5;
  const out: string[] = [];
  for (let i = 0; i < layers; i++) {
    const yTop = i === 0 ? APEX_Y - 18 : APEX_Y + ((BASE_Y - APEX_Y) * (i - 0.2)) / layers;
    const yBot = APEX_Y + ((BASE_Y - APEX_Y) * (i + 1)) / layers + 8;
    const wb = halfWidthAt(yBot) * 1.06 + 10;
    const wt = i === 0 ? 0 : halfWidthAt(yTop) * 0.42;
    const bumps = 3 + i;
    const step = (wb * 2) / bumps;
    let d = `M ${CX - wt} ${yTop} L ${CX - wb} ${yBot}`;
    for (let b = 0; b < bumps; b++) {
      const x0 = CX - wb + b * step;
      d += ` Q ${x0 + step / 2} ${yBot + 26 + i * 3} ${x0 + step} ${yBot}`;
    }
    d += ` L ${CX + wt} ${yTop} Z`;
    out.push(d);
  }
  return out;
}

/** Garland swags across the tree: a few drooping curves with bulbs along them. */
export function garland(): { path: string; bulbs: { x: number; y: number }[] }[] {
  const res: { path: string; bulbs: { x: number; y: number }[] }[] = [];
  const rows = 5;
  for (let i = 0; i < rows; i++) {
    const y = APEX_Y + ((BASE_Y - APEX_Y) * (i + 0.75)) / (rows + 0.2);
    const tilt = i % 2 ? 40 : -40;
    const hw = halfWidthAt(y) * 0.98;
    const x0 = CX - hw;
    const y0 = y + tilt * 0.5;
    const x1 = CX + hw;
    const y1 = y - tilt * 0.5 + 40;
    const cy = Math.max(y0, y1) + 60 + i * 6;
    const path = `M ${x0} ${y0} Q ${CX} ${cy} ${x1} ${y1}`;
    const n = 7 + i * 3;
    const bulbs: { x: number; y: number }[] = [];
    for (let k = 1; k < n; k++) {
      const t = k / n;
      bulbs.push({
        x: (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * CX + t * t * x1,
        y: (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * cy + t * t * y1,
      });
    }
    res.push({ path, bulbs });
  }
  return res;
}

/** Spiral ribbon for the «Спираль огней» style. */
export function spiralPath(turns = 6.5, samples = 420): { path: string; pts: { x: number; y: number; front: boolean }[] } {
  const pts: { x: number; y: number; front: boolean }[] = [];
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const y = APEX_Y + (BASE_Y - APEX_Y) * t;
    const a = t * turns * Math.PI * 2;
    pts.push({ x: CX + Math.sin(a) * halfWidthAt(y), y: y + Math.cos(a) * 14 * t, front: Math.cos(a) > 0 });
  }
  const path = pts.map((p, i) => `${i ? "L" : "M"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  return { path, pts };
}
