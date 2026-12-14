"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { FsHint, FsIcon, useFullscreen } from "@/components/Fullscreen";
import { TreeView } from "@/components/TreeView";
import { useTree } from "@/hooks/useTree";
import { api, hostTokenFor } from "@/lib/client";
import { FxCanvas } from "@/lib/fxCanvas";
import { VB_H, VB_W } from "@/lib/geometry";
import { audio, boom, chime, fanfare, tick, unlockAudio } from "@/lib/sound";
import { FRAME_COLORS, type Fx, type FxKind, type PublicPhoto } from "@/lib/types";

type Arrival = { photo: PublicPhoto; phase: "show" | "fly"; ms: number };
type Raffle = { phase: "spin" | "win"; winner: PublicPhoto; hl: string | null };

const IDLE_MS = 2500;

export function ScreenInner() {
  const { id } = useParams<{ id: string }>();
  const { tree, error, offline } = useTree(id, 1500);
  const [hostToken, setHostToken] = useState("");
  const [origin, setOrigin] = useState("");
  const areaRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cardImgRef = useRef<HTMLDivElement | null>(null);
  const engine = useRef<FxCanvas | null>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });

  const known = useRef<Set<string> | null>(null);
  const [queue, setQueue] = useState<PublicPhoto[]>([]);
  const [current, setCurrent] = useState<Arrival | null>(null);
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
  const [pop, setPop] = useState<Set<string>>(() => new Set());

  const seenSeq = useRef<number | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [flash, setFlash] = useState(false);
  const [raffle, setRaffle] = useState<Raffle | null>(null);
  const timers = useRef<number[]>([]);

  const [idle, setIdle] = useState(false);
  const [soundBlocked, setSoundBlocked] = useState(false);
  const [busyFx, setBusyFx] = useState<string | null>(null);
  const { active: fsActive, hint: fsHint, toggle: fsToggle } = useFullscreen(unlockAudio);

  const settings = tree?.settings;
  const photos = useMemo(() => tree?.photos ?? [], [tree?.photos]);
  const latestWishes = useMemo(() => photos.filter((p) => p.wish).slice(-30).reverse(), [photos]);
  // The running line swaps its text only when a loop ends — no jumps when a new wish arrives.
  const [shownWishes, setShownWishes] = useState<PublicPhoto[]>([]);
  const latestRef = useRef(latestWishes);
  latestRef.current = latestWishes;
  useEffect(() => {
    if (!shownWishes.length && latestWishes.length) setShownWishes(latestWishes);
    if (shownWishes.length && !latestWishes.length) setShownWishes([]);
    // also drop deleted wishes right away
    if (shownWishes.some((w) => !latestWishes.find((x) => x.id === w.id))) setShownWishes(latestWishes);
  }, [latestWishes, shownWishes]);
  const soundOn = Boolean(settings?.sound);
  const soundRef = useRef(soundOn);
  soundRef.current = soundOn;

  useEffect(() => {
    setOrigin(window.location.origin);
    setHostToken(hostTokenFor(id));
  }, [id]);

  /* ---------- keep the laptop screen awake during the party ---------- */
  useEffect(() => {
    type WL = { release: () => Promise<void> };
    let lock: WL | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<WL> } };
    const take = () => {
      if (document.visibilityState !== "visible" || !nav.wakeLock) return;
      nav.wakeLock.request("screen").then((l) => (lock = l)).catch(() => undefined);
    };
    take();
    document.addEventListener("visibilitychange", take);
    return () => {
      document.removeEventListener("visibilitychange", take);
      void lock?.release().catch(() => undefined);
    };
  }, []);

  /* ---------- canvas effects ---------- */
  useEffect(() => {
    if (!canvasRef.current) return;
    const fx = new FxCanvas(canvasRef.current);
    engine.current = fx;
    const onResize = () => fx.resize();
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      fx.destroy();
      engine.current = null;
    };
  }, []);

  useEffect(() => {
    if (engine.current) engine.current.snow = Boolean(settings?.snow);
  }, [settings?.snow]);

  /* ---------- tree size: as big as fits, never scrolls ---------- */
  const qrDep = tree?.settings.qr;
  const tickerDep = Boolean(tree?.settings.ticker && tree.photos.some((p) => p.wish));
  const hasTree = Boolean(tree);
  useLayoutEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      const ratio = VB_H / VB_W;
      const w = Math.max(50, Math.min(r.width, r.height / ratio));
      setBox({ w: Math.floor(w), h: Math.floor(w * ratio) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [qrDep, tickerDep, hasTree]);

  /* ---------- idle cursor / controls ---------- */
  useEffect(() => {
    let t = 0;
    const wake = () => {
      setIdle(false);
      window.clearTimeout(t);
      t = window.setTimeout(() => setIdle(true), IDLE_MS);
    };
    wake();
    window.addEventListener("mousemove", wake);
    window.addEventListener("touchstart", wake);
    window.addEventListener("keydown", wake);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("mousemove", wake);
      window.removeEventListener("touchstart", wake);
      window.removeEventListener("keydown", wake);
    };
  }, []);

  /* ---------- sound unlock ---------- */
  useEffect(() => {
    if (!soundOn) return setSoundBlocked(false);
    const check = () => setSoundBlocked(audio()?.state !== "running");
    check();
    const onAny = () => {
      unlockAudio();
      window.setTimeout(check, 200);
    };
    window.addEventListener("pointerdown", onAny);
    window.addEventListener("keydown", onAny);
    return () => {
      window.removeEventListener("pointerdown", onAny);
      window.removeEventListener("keydown", onAny);
    };
  }, [soundOn]);

  /* ---------- new photos → arrival queue ---------- */
  useEffect(() => {
    if (!tree) return;
    if (!known.current) {
      // First load: everything already on the tree, no animation (a reload must not replay the whole party).
      known.current = new Set(photos.map((p) => p.id));
      return;
    }
    const fresh = photos.filter((p) => !known.current!.has(p.id));
    if (!fresh.length) return;
    fresh.forEach((p) => known.current!.add(p.id));
    setHidden((h) => {
      const n = new Set(h);
      fresh.forEach((p) => n.add(p.id));
      return n;
    });
    setQueue((q) => [...q, ...fresh]);
  }, [photos, tree]);

  const later = useCallback((fn: () => void, ms: number) => {
    const t = window.setTimeout(fn, ms);
    timers.current.push(t);
    return t;
  }, []);

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  const land = useCallback(
    (list: PublicPhoto[]) => {
      const ids = new Set(list.map((p) => p.id));
      setHidden((h) => new Set([...h].filter((x) => !ids.has(x))));
      setPop((s) => new Set([...s, ...ids]));
      later(() => setPop((s) => new Set([...s].filter((x) => !ids.has(x)))), 1400);
      // Sparkles after React has placed the ornaments.
      window.requestAnimationFrame(() => {
        list.slice(-14).forEach((p) => {
          const el = document.querySelector(`[data-orn="${p.id}"]`);
          if (el && engine.current) {
            const r = el.getBoundingClientRect();
            engine.current.sparkle(r.left + r.width / 2, r.top + r.height / 2, FRAME_COLORS[p.frame]?.ring, list.length > 3 ? 18 : 40);
          }
        });
      });
    },
    [later],
  );

  // Take the next arrival. A crowd at once → shorter cards; a big crowd → straight onto the tree.
  useEffect(() => {
    if (current || !queue.length || raffle || countdown !== null) return;
    const cardsOn = settings?.wishes !== false;
    if (!cardsOn || queue.length > 8) {
      // Crowd: hang everyone at once, keep cards only for the last few.
      const keep = cardsOn ? 3 : 0;
      setQueue(queue.slice(queue.length - keep));
      land(queue.slice(0, queue.length - keep));
      if (soundRef.current) chime();
      return;
    }
    const [next, ...rest] = queue;
    setQueue(rest);
    const waiting = rest.length;
    const ms = waiting === 0 ? 3600 : waiting <= 2 ? 2400 : 1500;
    if (soundRef.current) chime();
    setCurrent({ photo: next, phase: "show", ms });
  }, [queue, current, raffle, countdown, settings?.wishes, land]);

  useEffect(() => {
    if (!current) return;
    if (current.phase === "show") {
      const t = window.setTimeout(() => setCurrent((c) => (c ? { ...c, phase: "fly" } : c)), current.ms);
      return () => window.clearTimeout(t);
    }
    // fly: animate the big circle into its place on the tree
    const p = current.photo;
    const from = cardImgRef.current;
    const target = document.querySelector(`[data-orn="${p.id}"]`);
    const done = () => {
      land([p]);
      setCurrent(null);
    };
    if (!from || !target || typeof from.animate !== "function") {
      done();
      return;
    }
    const a = from.getBoundingClientRect();
    const b = target.getBoundingClientRect();
    const dx = b.left + b.width / 2 - (a.left + a.width / 2);
    const dy = b.top + b.height / 2 - (a.top + a.height / 2);
    const s = Math.max(0.02, b.width / a.width);
    const anim = from.animate(
      [
        { transform: "translate(0,0) scale(1)", opacity: 1 },
        { transform: `translate(${dx}px, ${dy}px) scale(${s})`, opacity: 1 },
      ],
      { duration: 850, easing: "cubic-bezier(.6,-0.05,.3,1)", fill: "forwards" },
    );
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      done();
    };
    anim.onfinish = finish;
    const safety = window.setTimeout(finish, 1300);
    return () => window.clearTimeout(safety);
  }, [current, land]);

  /* ---------- host effects (light / raffle / fireworks …) ---------- */
  const playFx = useCallback(
    (fx: Fx) => {
      const e = engine.current;
      switch (fx.kind) {
        case "light": {
          setRaffle(null);
          setCountdown(3);
          if (soundRef.current) tick();
          later(() => {
            setCountdown(2);
            if (soundRef.current) tick();
          }, 1000);
          later(() => {
            setCountdown(1);
            if (soundRef.current) tick();
          }, 2000);
          later(() => {
            setCountdown(null);
            setFlash(true);
            if (soundRef.current) fanfare();
            e?.show(6);
            e?.confetti(260);
          }, 3000);
          later(() => setFlash(false), 4600);
          break;
        }
        case "fireworks":
          e?.show(7);
          if (soundRef.current) [0, 700, 1500, 2600, 3900].forEach((d) => later(boom, d + 600));
          break;
        case "snowstorm":
          if (e) e.storm = 12_000;
          break;
        case "shuffle":
          e?.confetti(80);
          break;
        case "close":
          setRaffle(null);
          break;
        case "raffle": {
          if (!fx.winner) break;
          const winner = fx.winner;
          const ids = (tree?.photos ?? []).map((p) => p.id);
          setCurrent(null);
          setRaffle({ phase: "spin", winner, hl: null });
          let t = 0;
          let step = 0;
          const total = 5200;
          while (t < total) {
            const delay = 45 + Math.pow(t / total, 2.4) * 420;
            t += delay;
            const pick = ids.length ? ids[Math.floor(Math.random() * ids.length)] : null;
            const at = t;
            const last = t >= total;
            step++;
            later(() => {
              setRaffle((r) => (r ? { ...r, hl: last ? winner.id : pick } : r));
              if (soundRef.current) tick();
            }, at);
          }
          void step;
          later(() => {
            setRaffle((r) => (r ? { ...r, phase: "win", hl: winner.id } : r));
            if (soundRef.current) fanfare();
            e?.confetti(300);
            e?.show(4);
          }, t + 700);
          later(() => setRaffle((r) => (r?.winner.id === winner.id ? null : r)), t + 700 + 40_000);
          break;
        }
        default:
          break;
      }
    },
    [later, tree?.photos],
  );

  useEffect(() => {
    if (!tree) return;
    const seq = tree.fx?.seq ?? 0;
    if (seenSeq.current === null) {
      seenSeq.current = seq; // don't replay old effects after a reload
      return;
    }
    if (seq > seenSeq.current && tree.fx) {
      seenSeq.current = seq;
      // Ignore effects that are long over (the screen was asleep).
      if (Math.abs(tree.now - tree.fx.at) < 30_000) playFx(tree.fx);
    }
  }, [tree, playFx]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setRaffle(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const [bubble, setBubble] = useState<string | null>(null);
  const alertBubble = useCallback((m: string) => {
    setBubble(m);
    window.setTimeout(() => setBubble(null), 4000);
  }, []);

  const hostFx = useCallback(
    async (kind: FxKind) => {
      if (!hostToken) return;
      unlockAudio();
      setBusyFx(kind);
      try {
        await api(`/api/trees/${id}/fx`, { body: { kind }, token: hostToken });
      } catch (e) {
        alertBubble(e instanceof Error ? e.message : "Ошибка");
      } finally {
        setBusyFx(null);
      }
    },
    [hostToken, id, alertBubble],
  );

  /* ---------- render ---------- */
  if (error) {
    return (
      <main className="screen bg-night center-msg">
        <div className="msg-card">
          <h1>Ёлка не открылась</h1>
          <p>{error}</p>
          <Link className="btn" href="/">
            На главную
          </Link>
        </div>
      </main>
    );
  }

  const joinUrl = origin ? `${origin}/join/${id}` : "";
  const wishes = shownWishes.length ? shownWishes : latestWishes;
  const qrMode = settings?.qr ?? "big";
  const showTicker = Boolean(settings?.ticker && wishes.length);
  const lit = Boolean(settings?.lit) && countdown === null;

  return (
    <main
      className={`screen bg-${settings?.bg ?? "night"} qr-${qrMode}${idle ? " idle" : ""}${flash ? " flash" : ""}${showTicker ? " has-ticker" : ""}`}
    >
      <div className="bg-layer" aria-hidden />
      <canvas ref={canvasRef} className="fx-canvas" aria-hidden />

      <div className="screen-grid">
        <section className="tree-col">
          {qrMode !== "big" && settings ? (
            <header className="screen-head">
              <h1>{settings.title}</h1>
              {settings.subtitle ? <p>{settings.subtitle}</p> : null}
            </header>
          ) : null}
          <div className="tree-area" ref={areaRef}>
            {settings && box.w > 0 ? (
              <TreeView
                settings={settings}
                photos={photos}
                width={box.w}
                height={box.h}
                hidden={hidden}
                popId={pop}
                highlight={raffle?.hl ?? null}
                dark={!lit}
              />
            ) : (
              <div className="loading-dots">Загружаем ёлку…</div>
            )}
            {tree && photos.length === 0 ? (
              <div className="empty-hint">
                <b>Ёлка ждёт первых гостей</b>
                <span>Сканируйте QR — и ваше фото окажется здесь</span>
              </div>
            ) : null}
          </div>
          {/* new guest card */}
          {current ? (
            <div className={`arrival ${current.phase}`}>
              <div className="arrival-inner">
                <div
                  ref={cardImgRef}
                  className="arrival-photo"
                  style={{ ["--ring" as string]: FRAME_COLORS[current.photo.frame]?.ring, ["--glow" as string]: FRAME_COLORS[current.photo.frame]?.glow }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={current.photo.src} alt="" />
                </div>
                <div className="arrival-text">
                  <div className="arrival-name">{current.photo.name}</div>
                  <div className="arrival-sub">теперь на ёлке ✨</div>
                  {current.photo.wish ? <div className="arrival-wish">«{current.photo.wish}»</div> : null}
                </div>
              </div>
            </div>
          ) : null}

          {qrMode === "small" && joinUrl ? (
            <div className="qr-mini">
              <div className="qr-white">
                <QRCodeSVG value={joinUrl} size={160} level="M" style={{ width: "100%", height: "auto", display: "block" }} />
              </div>
              <span>Повесь себя на ёлку</span>
            </div>
          ) : null}
          {qrMode !== "big" && tree ? (
            <div className="count-pill">
              <span>На ёлке</span>
              <b>{tree.count}</b>
            </div>
          ) : null}
        </section>

        {qrMode === "big" && settings ? (
          <aside className="side">
            <h1 className="side-title">{settings.title}</h1>
            {settings.subtitle ? <p className="side-sub">{settings.subtitle}</p> : null}
            <div className="qr-card">
              <div className="qr-white">
                {joinUrl ? <QRCodeSVG value={joinUrl} size={400} level="M" style={{ width: "100%", height: "auto", display: "block" }} /> : null}
              </div>
              <p className="qr-cta">Наведи камеру телефона</p>
            </div>
            <div className="side-count">
              <span>Уже на ёлке</span>
              <b key={tree?.count}>{tree?.count ?? 0}</b>
            </div>
          </aside>
        ) : null}
      </div>

      {showTicker ? (
        <div className="ticker" aria-hidden>
          <div className="ticker-track" onAnimationIteration={() => setShownWishes(latestRef.current)} style={{ animationDuration: `${Math.max(25, wishes.reduce((n, p) => n + p.wish.length + p.name.length, 0) * 0.22)}s` }}>
            {[0, 1].map((k) => (
              <span key={k} className="ticker-run">
                {wishes.map((p) => (
                  <span key={`${k}${p.id}`} className="ticker-item">
                    <b>{p.name}:</b> {p.wish}
                    <i>✦</i>
                  </span>
                ))}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {countdown !== null ? (
        <div className="countdown" key={countdown}>
          <span>{countdown}</span>
        </div>
      ) : null}

      {raffle?.phase === "win" ? (
        <div className="winner" onClick={() => setRaffle(null)}>
          <div className="winner-inner">
            <div className="winner-label">🎁 Ёлочка выбрала</div>
            <div
              className="winner-photo"
              style={{ ["--ring" as string]: FRAME_COLORS[raffle.winner.frame]?.ring, ["--glow" as string]: FRAME_COLORS[raffle.winner.frame]?.glow }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={raffle.winner.src} alt="" />
            </div>
            <div className="winner-name">{raffle.winner.name}</div>
            {raffle.winner.wish ? <div className="winner-wish">«{raffle.winner.wish}»</div> : null}
          </div>
        </div>
      ) : null}
      {raffle?.phase === "spin" ? <div className="spin-label">🎲 Ёлочка выбирает…</div> : null}

      {/* controls: visible while the mouse moves */}
      <div className="screen-controls">
        {!fsActive ? (
          <button type="button" className="ctl ctl-main" onClick={fsToggle}>
            <FsIcon active={false} /> Весь экран
          </button>
        ) : (
          <button type="button" className="ctl" onClick={fsToggle}>
            <FsIcon active /> Свернуть
          </button>
        )}
        {hostToken ? (
          <>
            <button type="button" className="ctl" disabled={busyFx !== null} onClick={() => void hostFx("light")}>
              🎄 Зажечь
            </button>
            <button type="button" className="ctl" disabled={busyFx !== null} onClick={() => void hostFx("raffle")}>
              🎁 Розыгрыш
            </button>
            <button type="button" className="ctl" disabled={busyFx !== null} onClick={() => void hostFx("fireworks")}>
              🎆 Салют
            </button>
            <a className="ctl" href={`/host/${id}`} target="_blank" rel="noopener">
              ⚙︎ Панель
            </a>
          </>
        ) : null}
      </div>

      {soundBlocked ? (
        <button type="button" className="sound-unlock" onClick={() => { unlockAudio(); window.setTimeout(() => setSoundBlocked(audio()?.state !== "running"), 200); }}>
          🔊 Нажмите, чтобы включить звук
        </button>
      ) : null}
      {offline ? <div className="offline">Нет связи с сервером — переподключаемся…</div> : null}
      {bubble ? <div className="bubble">{bubble}</div> : null}
      {fsHint ? <FsHint /> : null}
    </main>
  );
}
