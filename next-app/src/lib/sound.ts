"use client";

/** Tiny synthesized sounds (no files to load). Browsers allow sound only after a click on the page. */
let ctx: AudioContext | null = null;

export function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx ??= new AC();
    return ctx;
  } catch {
    return null;
  }
}

export function unlockAudio() {
  const a = audio();
  if (a && a.state === "suspended") void a.resume().catch(() => undefined);
  return a?.state === "running";
}

function tone(freq: number, start: number, dur: number, gain = 0.12, type: OscillatorType = "sine") {
  const a = audio();
  if (!a || a.state !== "running") return;
  const t0 = a.currentTime + start;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(a.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

export function chime() {
  [1318.5, 1568, 2093].forEach((f, i) => tone(f, i * 0.09, 0.9, 0.07, "triangle"));
}

export function tick() {
  tone(1900, 0, 0.05, 0.05, "square");
}

export function fanfare() {
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.14, 0.6, 0.1, "triangle"));
  tone(1046.5, 0.6, 1.4, 0.1, "triangle");
  tone(1318.5, 0.6, 1.4, 0.06, "sine");
}

export function boom() {
  tone(90, 0, 0.5, 0.15, "sine");
}
