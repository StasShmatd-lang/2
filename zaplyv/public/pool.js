// Рисует ночной бассейн на холсте 1920×1080.
import { POOL, stage, capOf, hash, ranking, metres } from './rules.js';
export const W = 1920, H = 1080;
const X0 = 520, X1 = 1760, L0 = 440, FX = 1838, TOP = 160, BOT = 1056, TAU = Math.PI * 2;

// Блики воды: бесшовная плитка, считается один раз.
function caustics() {
  const n = 256, c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d'), im = g.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const px = (x / n) * TAU - 250, py = (y / n) * TAU - 250; let i = px, j = py, s = 1;
    for (let k = 0; k < 5; k++) {
      const t = 23 * (1 - 3.5 / (k + 1)), a = px + Math.cos(t - i) + Math.sin(t + j); j = py + Math.sin(t - j) + Math.cos(t + i); i = a;
      s += 1 / Math.hypot(px / (Math.sin(i + t) / 0.005), py / (Math.cos(j + t) / 0.005));
    }
    s = Math.abs(1.17 - Math.pow(s / 5, 1.4)) ** 8;
    const o = (y * n + x) * 4; im.data[o] = 190; im.data[o + 1] = 240; im.data[o + 2] = 255; im.data[o + 3] = Math.min(255, s * 255);
  }
  g.putImageData(im, 0, 0); return c;
}

function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }

// Пловец кролем, вид сверху, голова вправо. ph — фаза гребка, e — сила крика 0…1.
function swimmer(g, x, y, k, ph, e, cap, idle) {
  g.save(); g.translate(x, y); g.scale(k, k); g.lineCap = 'round'; g.lineJoin = 'round';
  g.fillStyle = 'rgba(0,25,70,.35)'; g.beginPath(); g.ellipse(-34, 14, 74, 20, 0, 0, TAU); g.fill();
  const roll = Math.sin(ph) * 3, skin = '#f3c6a0', dark = '#d99f78';
  for (const s of [-1, 1]) { // ноги
    const kick = Math.sin(ph * 3 + (s > 0 ? Math.PI : 0)) * (idle ? 2 : 6);
    g.strokeStyle = s > 0 ? dark : skin; g.lineWidth = 11;
    g.beginPath(); g.moveTo(-56, s * 7); g.quadraticCurveTo(-82, s * 9 + kick * .4, -108, s * 8 + kick); g.stroke();
  }
  const arm = s => {
    const a = ph + (s > 0 ? Math.PI : 0), up = Math.sin(a) > 0; // up — рука над водой
    const hx = 4 + Math.cos(a) * 50, sw = up ? 34 * Math.sin(a) : 9 * Math.sin(a);
    const hy = s * (20 + (idle ? 22 : sw)) + roll, ex = (hx + 2) / 2 + (up ? 5 : -5), ey = s * (24 + (up ? 15 * Math.sin(a) : 0)) + roll;
    g.globalAlpha = up ? 1 : .55; g.strokeStyle = up ? skin : dark; g.lineWidth = 12;
    g.beginPath(); g.moveTo(0, s * 15 + roll); g.lineTo(ex, ey); g.lineTo(hx, hy); g.stroke();
    g.fillStyle = up ? skin : dark; g.beginPath(); g.ellipse(hx + 4, hy, 9, 6.5, 0, 0, TAU); g.fill(); g.globalAlpha = 1;
    return { x: hx, y: hy, up };
  };
  const h1 = arm(-1), h2 = arm(1);
  g.fillStyle = skin; g.beginPath(); g.moveTo(10, -17 + roll); g.quadraticCurveTo(-24, -18, -60, -11); g.lineTo(-60, 11); g.quadraticCurveTo(-24, 18, 10, 17 + roll); g.quadraticCurveTo(20, 0, 10, -17 + roll); g.fill();
  g.fillStyle = cap; g.beginPath(); g.moveTo(-40, -15); g.lineTo(-64, -12); g.lineTo(-64, 12); g.lineTo(-40, 15); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(160,90,50,.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(4, roll); g.lineTo(-38, 0); g.stroke();
  // голова в новогоднем колпаке
  g.save(); g.translate(30, roll * .6); g.rotate(Math.sin(ph) * .12);
  g.fillStyle = skin; g.beginPath(); g.arc(0, 0, 16, 0, TAU); g.fill();
  if (e > .08) { g.fillStyle = '#7a1530'; g.beginPath(); g.ellipse(14, 0, 2 + 4 * e, 3 + 6 * e, 0, 0, TAU); g.fill(); }
  g.fillStyle = cap; g.beginPath(); g.moveTo(4, -16); g.quadraticCurveTo(-18, -18, -40, -8 + Math.sin(ph * 2) * 4); g.quadraticCurveTo(-20, 16, 4, 16); g.closePath(); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 7; g.beginPath(); g.moveTo(4, -15); g.quadraticCurveTo(9, 0, 4, 15); g.stroke();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(-42, -8 + Math.sin(ph * 2) * 4, 7.5, 0, TAU); g.fill();
  g.restore(); g.restore();
  return [h1, h2];
}


// Спрайты: 150 пловцов рисуются готовыми картинками, поэтому слабый ноутбук не тормозит.
const cache = new Map(), PH = 20, SW = 260, SH = 170;
function sprite(cap, ph, shout, idle) {
  const i = Math.floor((((ph % TAU) + TAU) % TAU) / TAU * PH), key = cap + i + shout + idle; let c = cache.get(key);
  if (!c) { c = document.createElement('canvas'); c.width = SW; c.height = SH; swimmer(c.getContext('2d'), 150, SH / 2, 1, i / PH * TAU, shout ? .8 : 0, cap, idle); cache.set(key, c); }
  return c;
}

export class Pool {
  constructor(canvas) {
    canvas.width = W; canvas.height = H; this.g = canvas.getContext('2d'); this.t = 0; this.sw = new Map(); this.drops = []; this.tile = caustics();
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const wg = g.createLinearGradient(0, TOP, 0, BOT); wg.addColorStop(0, '#0f8fd0'); wg.addColorStop(.5, '#0a74bd'); wg.addColorStop(1, '#0a5ba6');
    g.fillStyle = '#041334'; g.fillRect(0, 0, W, H); g.fillStyle = wg; g.fillRect(L0, TOP, FX - L0, BOT - TOP); this.water = c;
  }
  draw(players, race, now, dt) {
    const g = this.g, st = stage(race, now), T = (this.t += dt), k0 = race.n + ':' + race.startAt;
    if (this.k0 !== k0) { this.k0 = k0; this.sw.clear(); this.drops = []; }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.drawImage(this.water, 0, 0);
    g.save(); g.beginPath(); g.rect(L0, TOP, FX - L0, BOT - TOP); g.clip(); g.globalCompositeOperation = 'lighter';
    for (const [sc, vx, vy, al] of [[2.1, 14, 7, .34], [3.3, -10, 5, .22]]) {
      const s = 256 * sc, ox = ((T * vx) % s + s) % s, oy = (T * vy) % s; g.globalAlpha = al;
      for (let x = L0 - s + ox; x < FX; x += s) for (let y = TOP - s + oy; y < BOT; y += s) g.drawImage(this.tile, x, y, s, s);
    }
    g.restore();
    g.fillStyle = '#fff'; g.font = '700 22px "Exo 2",sans-serif'; g.textAlign = 'center';
    for (let m = 20; m < POOL; m += 20) { const x = X0 + (X1 - X0) * m / POOL; g.globalAlpha = .16; g.fillRect(x - 2, TOP, 4, BOT - TOP); g.globalAlpha = .8; g.fillText(m + ' м', x, TOP - 16); }
    g.globalAlpha = 1; g.fillStyle = '#ffd98a'; g.fillRect(FX, TOP, 14, BOT - TOP);
    g.save(); g.translate(W - 24, (TOP + BOT) / 2); g.rotate(Math.PI / 2); g.font = 'italic 900 40px "Exo 2",sans-serif'; g.fillText('100 МЕТРОВ', 0, 12); g.restore();
    for (const y0 of [TOP, BOT]) { // гирлянды по бортам
      g.globalCompositeOperation = 'lighter';
      for (let x = L0 + 14, q = 0; x < FX; x += 38, q++) { const on = .55 + .45 * Math.sin(T * 2.2 + q * 1.9 + y0), y = y0 + Math.sin(x * .02) * 4; g.fillStyle = `rgba(255,190,90,${.2 * on})`; g.beginPath(); g.arc(x, y, 17, 0, TAU); g.fill(); g.fillStyle = `rgba(255,226,160,${.55 + .45 * on})`; g.beginPath(); g.arc(x, y, 6, 0, TAU); g.fill(); }
      g.globalCompositeOperation = 'source-over';
    }
    // движение
    const inn = players.filter(p => p.race === race.n), n = inn.length, k = Math.max(.42, Math.min(1.15, 5.2 / Math.sqrt(n + 8))), pad = 60 * k + 8, info = [];
    inn.forEach(p => {
      let s = this.sw.get(p.id); if (!s) this.sw.set(p.id, s = { d: p.dist, v: 0, ph: hash(p.id) % 60 / 10, e: 0, h: hash(p.id + 'y') });
      const live = st === 'swim' || st === 'judge';
      if (p.dist !== s.last) { s.last = p.dist; s.v2 = Math.max(0, p.dist - s.d) / 2.3; } // метры приходят раз в 2 с: растягиваем их в ровный ход
      const want = live && s.d < p.dist ? s.v2 : 0;
      s.v += (want - s.v) * Math.min(1, dt * 4); s.d = Math.min(Math.max(s.d, p.dist), s.d + s.v * dt); if (st === 'done') s.d += (p.dist - s.d) * Math.min(1, dt * 4);
      s.e += ((st === 'swim' ? p.lvl : 0) - s.e) * Math.min(1, dt * 5);
      const go = Math.min(1, s.v / (POOL / race.dur) * 1.3); s.ph += dt * (1.6 + go * 9);
      info.push({ p, s, go });
    });
    // места по вертикали: ровно и вперемешку, у каждого своё до конца раунда
    [...info].sort((a, b) => a.s.h - b.s.h).forEach((o, i) => { const span = BOT - TOP - pad * 2; o.y = TOP + pad + (n > 1 ? span * i / (n - 1) : span / 2) + Math.sin(T * 1.7 + o.s.h) * 3; o.x = X0 + (X1 - X0) * o.s.d / POOL + (n > 20 ? (o.s.h % 7 - 3) * 5 : 0); });
    const order = [...info].sort((a, b) => b.s.d - a.s.d || a.s.h - b.s.h), moving = order[0]?.s.d > .5, top = new Set(moving ? order.slice(0, n > 12 ? 5 : 3) : []);
    const paint = (o, z) => {
      const { p, s, go, x, y } = o, kk = k * z, cap = capOf(p.id), idle = go < .08;
      if (!idle) { const l = (60 + 300 * go) * kk; g.globalAlpha = z > 1 ? .3 : n > 40 ? .1 : .24; g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x - 46 * kk, y); g.lineTo(x - 60 * kk - l, y - 26 * kk); g.lineTo(x - 60 * kk - l, y + 26 * kk); g.fill(); g.globalAlpha = 1; if (Math.random() < dt * 14 * go) this.splash(x + 40 * kk, y + (Math.random() - .5) * 50 * kk, 1, kk); if (Math.random() < dt * 12 * go) this.splash(x - 108 * kk, y, 1, kk); }
      g.drawImage(sprite(cap, s.ph, s.e > .1, idle), x - 150 * kk, y - SH / 2 * kk, SW * kk, SH * kk);
      if (s.e > .15 && z > 1) { g.strokeStyle = cap; g.lineWidth = 4; for (let q = 0; q < 3; q++) { const f = (T * 1.8 + q / 3) % 1; g.globalAlpha = (1 - f) * s.e; g.beginPath(); g.arc(x + 48 * kk, y, (16 + f * 50) * kk, -.6, .6); g.stroke(); } g.globalAlpha = 1; }
    };
    const back = info.filter(o => !top.has(o)).sort((a, b) => a.y - b.y); for (const o of back) paint(o, 1);
    for (const d of this.drops) { d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 260 * dt; d.a -= dt * 2; if (d.a > 0) { g.globalAlpha = Math.min(1, d.a); g.fillStyle = '#eaffff'; g.fillRect(d.x, d.y, d.r * 1.8, d.r * 1.8); } }
    this.drops = this.drops.filter(d => d.a > 0).slice(-300); g.globalAlpha = 1;
    const lead = [...top].reverse(); for (const o of lead) paint(o, Math.min(1.7, 1.15 / k));
    // подписи лидеров, без наложений
    const used = [];
    for (const o of [...lead].reverse()) {
      const i = order.indexOf(o), tx = (i + 1) + '  ' + o.p.name; g.font = `800 ${i ? 26 : 34}px "Exo 2",sans-serif`; const w = g.measureText(tx).width + 32, h = i ? 40 : 52; let x = o.x + 84 * Math.max(k, .7), y = o.y - h / 2;
      if (x + w > FX - 6) x = o.x - 130 - w; for (let q = 0; q < 12; q++) { const c = used.find(u => x < u.x + u.w && x + w > u.x && y < u.y + u.h && y + h > u.y); if (!c) break; y = c.y + c.h + 4; } y = Math.max(TOP + 4, Math.min(BOT - h - 4, y)); used.push({ x, y, w, h });
      g.fillStyle = i ? 'rgba(4,19,52,.82)' : '#ffd98a'; rr(g, x, y, w, h, h / 2); g.fill(); g.fillStyle = i ? '#fff' : '#041334'; g.textAlign = 'left'; g.fillText(tx, x + 16, y + h * .7);
    }
    // таблица лидеров
    g.textAlign = 'left'; const rows = 10, rh = (BOT - TOP) / rows;
    for (let i = 0; i < rows; i++) {
      const o = moving ? order[i] : null, y = TOP + rh * i; g.fillStyle = i === 0 && o ? '#0c3a7c' : i % 2 ? '#06204a' : '#07264f'; g.fillRect(0, y, L0 - 14, rh); if (!o) continue;
      g.fillStyle = capOf(o.p.id); g.fillRect(0, y, 12, rh); g.fillStyle = i ? '#8fd8ff' : '#ffd98a'; g.font = 'italic 900 40px "Exo 2",sans-serif'; g.fillText(i + 1, 28, y + rh / 2 + 14);
      const m = metres(o.s.d); g.fillStyle = '#fff'; g.font = '700 28px "Exo 2",sans-serif'; const mw = g.measureText(m).width; g.fillText(m, L0 - 32 - mw, y + rh / 2 + 10);
      let fs = 32; do g.font = `800 ${fs}px "Exo 2",sans-serif`; while (g.measureText(o.p.name).width > 296 - mw && --fs > 16); g.fillText(o.p.name, 88, y + rh / 2 + 10);
    }
    return { st, lead: moving ? order[0].p.name : '', n };
  }
  splash(x, y, n, k) { for (let i = 0; i < n; i++) this.drops.push({ x, y, vx: (Math.random() - .65) * 190 * k, vy: (Math.random() - .8) * 170 * k, r: (1.5 + Math.random() * 4) * k, a: .6 + Math.random() * .5 }); }
}
