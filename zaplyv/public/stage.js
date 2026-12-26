// Экран зала целиком: лобби, старт, заплыв, итоги. Используется и в игре, и в демо.
import { Pool, W, H } from './pool.js';
import { ranking, score, isTotal, endOf, capOf, metres, guests } from './rules.js';
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };

let ac; // звук включается первым касанием
export function sound() { ac ||= new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); }
function tone(f, at, len, type = 'square', v = .12) { if (!ac || ac.state !== 'running') return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len); }

export function mountStage(root, { joinUrl, joinText }) {
  root.classList.add('stage');
  root.innerHTML = `<canvas></canvas><div class="lobby"><img class="logo" src="logo.png" alt="Aquastars swimming club"><h1>Кричи&nbsp;— и&nbsp;плыви!</h1><p class="how">Наведи камеру, впиши имя, разреши микрофон. Плывут все сразу, побеждает самый громкий и упорный.</p><div class="qr"></div><div class="who"><b></b><div class="names"></div></div></div>
  <div class="hud"><img src="logo.png" alt=""><div class="ttl"></div><div class="clock"></div><div class="lead"></div></div>
  <div class="big"></div><div class="res"><div class="ray"></div><p class="k"></p><h2></h2><p class="m"></p><ol></ol><p class="you"></p></div><canvas class="snow"></canvas>`;
  const $ = s => root.querySelector(s), pool = new Pool($('canvas'));
  const fit = () => { const k = Math.min(root.parentElement.clientWidth / W, root.parentElement.clientHeight / H); root.style.transform = `translate(-50%,-50%) scale(${k})`; };
  new ResizeObserver(fit).observe(root.parentElement); fit();
  if (joinUrl) { const q = qrcode(0, 'M'); q.addData(joinUrl); q.make(); $('.qr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); if (joinText) $('.qr').append(el('span', '', joinText)); } else $('.qr').remove();

  const sn = $('.snow'); sn.width = W / 2; sn.height = H / 2; const sg = sn.getContext('2d');
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const flakes = Array.from({ length: 90 }, () => ({ x: Math.random() * W / 2, y: Math.random() * H / 2, r: .6 + Math.random() * 2, v: 14 + Math.random() * 32, p: Math.random() * 6 })); let party = [];
  const COL = ['#ffd98a', '#fff', '#4fd8ff', '#ff4d5e'];

  let S = null, off = 0, last = performance.now(), key = '', nk = '', raf;
  function names(ps) {
    const k = ps.map(p => p.id).join(); if (k === nk) return; const old = new Set(nk.split(',')); nk = k;
    $('.who b').textContent = ps.length ? 'В раздевалке ' + guests(ps.length) : 'Раздевалка пока пустая. Кто первый?';
    $('.names').replaceChildren(...ps.slice(-22).reverse().map((p, i) => { const s = el('span', old.has(p.id) ? '' : 'new', p.name); s.style.setProperty('--c', capOf(p.id)); return s; }));
  }
  function results(r) {
    const o = ranking(S.players, r), w = o[0], hit = w && score(w, r) > .5;
    $('.res .k').textContent = r.of > 1 && !isTotal(r) ? 'Победа в раунде ' + r.n : 'Самый громкий пловец вечера';
    $('.res h2').textContent = hit ? w.name : 'Все молчали'; $('.res h2').style.fontSize = hit && w.name.length > 11 ? '140px' : ''; $('.res .m').textContent = hit ? metres(score(w, r)) + (isTotal(r) ? ' за ' + r.of + ' раунда' : '') : 'Победила тишина';
    $('.res ol').replaceChildren(...(hit ? o.slice(1, 9) : []).map((p, i) => { const li = el('li'); li.append(el('i', '', i + 2), el('span', '', p.name), el('b', '', metres(score(p, r)))); return li; }));
    $('.res .you').textContent = o.length > 9 ? 'Плыли ' + o.length + '. Своё место смотри на телефоне' : '';
    if (hit) { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .14, i === 3 ? .9 : .2, 'triangle', .3)); if (!calm) party = Array.from({ length: 200 }, () => ({ x: W / 4 + (Math.random() - .5) * 200, y: H / 2, vx: (Math.random() - .5) * 620, vy: -260 - Math.random() * 420, c: COL[Math.random() * 4 | 0], a: 3.5 + Math.random() * 2, r: Math.random() * 6 })); }
  }
  function frame(t) {
    raf = requestAnimationFrame(frame); const dt = Math.min(.05, (t - last) / 1000); last = t; if (!S) return;
    const now = Date.now() + off, r = S.race; let st = 'lobby', big = '';
    if (r) {
      const d = pool.draw(S.players, r, now, dt); st = d.st;
      if (st === 'count') { const s = Math.ceil((r.startAt - now) / 1000); big = s > 7 ? 'На старт!' : s > 3 ? 'Телефон ко рту' : String(s); }
      if (st === 'swim' && now - r.startAt < 1300) big = 'ОРИ!';
      const left = Math.max(0, (st === 'swim' ? endOf(r) - now : st === 'judge' ? 0 : r.dur * 1000) / 1000);
      $('.clock').textContent = Math.ceil(left); $('.clock').classList.toggle('hot', st === 'swim' && left <= 10);
      $('.lead').textContent = st === 'judge' ? 'Считаем метры…' : 'Плывут ' + d.n;
      $('.ttl').textContent = r.of > 1 ? 'Раунд ' + r.n + ' из ' + r.of : 'Большой заплыв';
    } else names(S.players);
    const k = (r?.n || 0) + ':' + (r?.startAt || 0) + st + big;
    if (k !== key) {
      const pr = root.dataset.st; root.dataset.st = st; key = k; const b = $('.big'); b.textContent = big; b.classList.remove('pop'); void b.offsetWidth; if (big) b.classList.add('pop'); b.classList.toggle('num', big.length === 1);
      if (/^[123]$/.test(big)) tone(660, 0, .16); if (big === 'ОРИ!') tone(1320, 0, .7); if (st === 'judge' && pr === 'swim') { tone(1900, 0, .25); tone(1900, .3, .5); }
      if (st === 'done') results(r); else party = [];
    }
    if (!calm) {
      sg.clearRect(0, 0, W / 2, H / 2);
      if (st === 'lobby' || st === 'done') { sg.fillStyle = '#fff'; for (const f of flakes) { f.y += f.v * dt; f.x += Math.sin(t / 1400 + f.p) * 9 * dt; if (f.y > H / 2) { f.y = -4; f.x = Math.random() * W / 2; } sg.globalAlpha = .35 + f.r * .22; sg.beginPath(); sg.arc(f.x, f.y, f.r, 0, 7); sg.fill(); } }
      for (const c of party) { c.vy += 420 * dt; c.vx *= .985; c.vy = Math.min(c.vy, 120); c.x += c.vx * dt; c.y += c.vy * dt; c.a -= dt; c.r += dt * 6; sg.globalAlpha = Math.max(0, Math.min(1, c.a)); sg.fillStyle = c.c; sg.save(); sg.translate(c.x, c.y); sg.rotate(c.r); sg.fillRect(-4, -2.5 * Math.cos(c.r * 2), 8, 5 * Math.cos(c.r * 2)); sg.restore(); }
      party = party.filter(c => c.a > 0);
    }
  }
  raf = requestAnimationFrame(frame);
  return { update(s, offset = 0) { S = s; off = offset; } };
}
