"use client";

/**
 * One full-screen canvas for snow, fireworks, confetti and sparkles.
 * Kept cheap: device-pixel-ratio capped, particles capped, nothing drawn when idle.
 */
type P = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  kind: "spark" | "confetti" | "rocket";
  rot?: number;
  vr?: number;
  target?: number;
};

type Flake = { x: number; y: number; r: number; s: number; w: number; p: number };

const PALETTE = ["#ffd166", "#ff4f6d", "#7be0ff", "#c8f542", "#ff7ad9", "#ffffff", "#ffb347"];
const MAX_PARTICLES = 2600;

export class FxCanvas {
  private ctx: CanvasRenderingContext2D;
  private parts: P[] = [];
  private flakes: Flake[] = [];
  private raf = 0;
  private last = 0;
  private w = 0;
  private h = 0;
  private dpr = 1;
  snow = true;
  storm = 0; // ms left of a snowstorm

  constructor(private canvas: HTMLCanvasElement) {
    const c = canvas.getContext("2d");
    if (!c) throw new Error("no canvas");
    this.ctx = c;
    this.resize();
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  resize() {
    this.dpr = Math.min(1.5, window.devicePixelRatio || 1);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.canvas.style.width = `${this.w}px`;
    this.canvas.style.height = `${this.h}px`;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const want = Math.round((this.w * this.h) / 9000);
    while (this.flakes.length < want) this.flakes.push(this.flake(true));
    this.flakes.length = Math.min(this.flakes.length, want);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
  }

  private flake(anywhere: boolean): Flake {
    return {
      x: Math.random() * this.w,
      y: anywhere ? Math.random() * this.h : -10,
      r: 0.8 + Math.random() * 2.6,
      s: 18 + Math.random() * 45,
      w: 0.4 + Math.random() * 1.2,
      p: Math.random() * Math.PI * 2,
    };
  }

  private add(p: P) {
    if (this.parts.length < MAX_PARTICLES) this.parts.push(p);
  }

  /** Sparkle burst at a screen point (a new ornament landing on the tree). */
  sparkle(x: number, y: number, color = "#ffd166", n = 34) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 60 + Math.random() * 220;
      this.add({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 0,
        max: 0.6 + Math.random() * 0.7,
        size: 1.5 + Math.random() * 2.5,
        color: Math.random() < 0.6 ? color : "#ffffff",
        kind: "spark",
      });
    }
  }

  firework(x?: number, y?: number) {
    const tx = x ?? this.w * (0.12 + Math.random() * 0.76);
    const ty = y ?? this.h * (0.12 + Math.random() * 0.35);
    this.add({
      x: tx + (Math.random() - 0.5) * 80,
      y: this.h + 10,
      vx: 0,
      vy: -(this.h - ty) * 1.6,
      life: 0,
      max: 0.62,
      size: 2.5,
      color: "#fff3c4",
      kind: "rocket",
      target: ty,
    });
  }

  private explode(x: number, y: number) {
    const color = PALETTE[Math.floor(Math.random() * PALETTE.length)];
    const color2 = PALETTE[Math.floor(Math.random() * PALETTE.length)];
    const n = 90;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.1;
      const v = 140 + Math.random() * 220;
      this.add({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 0,
        max: 1.2 + Math.random() * 0.8,
        size: 1.8 + Math.random() * 2,
        color: i % 3 ? color : color2,
        kind: "spark",
      });
    }
  }

  confetti(n = 220) {
    for (let i = 0; i < n; i++) {
      this.add({
        x: Math.random() * this.w,
        y: -20 - Math.random() * this.h * 0.4,
        vx: (Math.random() - 0.5) * 120,
        vy: 120 + Math.random() * 200,
        life: 0,
        max: 5 + Math.random() * 2,
        size: 6 + Math.random() * 7,
        color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
        kind: "confetti",
        rot: Math.random() * 6,
        vr: (Math.random() - 0.5) * 10,
      });
    }
  }

  show(seconds: number) {
    const count = Math.round(seconds * 2.2);
    for (let i = 0; i < count; i++) window.setTimeout(() => this.firework(), (i / count) * seconds * 1000 + Math.random() * 300);
  }

  private loop(t: number) {
    const dt = Math.min(0.05, (t - (this.last || t)) / 1000);
    this.last = t;
    const c = this.ctx;
    c.clearRect(0, 0, this.w, this.h);

    // Snow
    const stormK = this.storm > 0 ? 3 : 1;
    if (this.storm > 0) this.storm -= dt * 1000;
    if (this.snow || this.storm > 0) {
      c.fillStyle = "rgba(255,255,255,0.85)";
      c.beginPath();
      const visible = this.snow ? this.flakes.length : Math.round(this.flakes.length * Math.min(1, this.storm / 1500));
      for (let i = 0; i < this.flakes.length; i++) {
        const f = this.flakes[i];
        f.p += dt * f.w;
        f.y += f.s * dt * stormK;
        f.x += (Math.sin(f.p) * 14 + (stormK > 1 ? 90 : 0)) * dt;
        if (f.y > this.h + 6 || f.x > this.w + 20) Object.assign(f, this.flake(false), { x: Math.random() * this.w * (stormK > 1 ? 0.8 : 1) });
        if (i >= visible) continue;
        c.moveTo(f.x + f.r, f.y);
        c.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      }
      c.fill();
    }

    // Particles
    if (this.parts.length) {
      c.globalCompositeOperation = "lighter";
      const keep: P[] = [];
      for (const p of this.parts) {
        p.life += dt;
        if (p.kind === "rocket") {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vy *= 0.985;
          if (p.y <= (p.target ?? 0) || p.life >= p.max) {
            this.explode(p.x, p.y);
            continue;
          }
          c.fillStyle = p.color;
          c.beginPath();
          c.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          c.fill();
          keep.push(p);
          continue;
        }
        if (p.life >= p.max || p.y > this.h + 40) continue;
        const k = 1 - p.life / p.max;
        if (p.kind === "spark") {
          p.vx *= 0.975;
          p.vy = p.vy * 0.975 + 160 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          c.globalAlpha = Math.max(0, k);
          c.fillStyle = p.color;
          c.beginPath();
          c.arc(p.x, p.y, p.size * (0.5 + k * 0.5), 0, Math.PI * 2);
          c.fill();
        } else {
          c.globalCompositeOperation = "source-over";
          p.x += (p.vx + Math.sin(p.life * 3 + p.size) * 40) * dt;
          p.y += p.vy * dt;
          p.rot = (p.rot ?? 0) + (p.vr ?? 0) * dt;
          c.globalAlpha = Math.min(1, k * 3);
          c.save();
          c.translate(p.x, p.y);
          c.rotate(p.rot);
          c.scale(1, Math.abs(Math.cos(p.rot * 1.3)) + 0.2);
          c.fillStyle = p.color;
          c.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
          c.restore();
          c.globalCompositeOperation = "lighter";
        }
        keep.push(p);
      }
      this.parts = keep;
      c.globalAlpha = 1;
      c.globalCompositeOperation = "source-over";
    }
    this.raf = requestAnimationFrame(this.loop);
  }
}
