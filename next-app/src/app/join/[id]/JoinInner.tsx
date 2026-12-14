"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, deviceId, store } from "@/lib/client";
import { MAX_NAME, MAX_WISH } from "@/lib/limits";
import { clampCrop, drawCrop, exportCrop, initialCrop, loadPhoto, type Crop } from "@/lib/photo";
import { FRAME_COLORS, FRAMES, type Frame, type PublicPhoto, type TreeState } from "@/lib/types";

const PREVIEW = 280;

export function JoinInner() {
  const { id } = useParams<{ id: string }>();
  const [tree, setTree] = useState<TreeState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [mine, setMine] = useState<PublicPhoto[]>([]);
  const [view, setView] = useState<"form" | "done">("form");
  const [device, setDevice] = useState("");

  const [src, setSrc] = useState<HTMLCanvasElement | null>(null);
  const [crop, setCrop] = useState<Crop>({ zoom: 1, ox: 0, oy: 0 });
  const [name, setName] = useState("");
  const [wish, setWish] = useState("");
  const [frame, setFrame] = useState<Frame>("gold");
  const [busy, setBusy] = useState<"photo" | "send" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);

  const camRef = useRef<HTMLInputElement | null>(null);
  const galRef = useRef<HTMLInputElement | null>(null);

  const loadMine = useCallback(
    async (dev: string) => {
      try {
        const r = await api<{ photos: PublicPhoto[] }>(`/api/trees/${id}/mine?device=${dev}`);
        setMine(r.photos);
        return r.photos;
      } catch {
        return [];
      }
    },
    [id],
  );

  useEffect(() => {
    const dev = deviceId();
    setDevice(dev);
    setName(store("elka-name").slice(0, MAX_NAME));
    const f = store("elka-frame") as Frame;
    if (FRAMES.includes(f)) setFrame(f);
    (async () => {
      try {
        const t = await api<TreeState>(`/api/trees/${id}?lite=1`);
        setTree(t);
        const m = await loadMine(dev);
        if (m.length >= t.settings.perDevice) setView("done");
      } catch (e) {
        setLoadError(e instanceof Error ? e.message : "Не удалось открыть ёлку");
      }
    })();
  }, [id, loadMine]);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setBusy("photo");
    try {
      const c = await loadPhoto(file);
      setSrc(c);
      setCrop(initialCrop(c));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не получилось открыть фото");
    } finally {
      setBusy(null);
      if (camRef.current) camRef.current.value = "";
      if (galRef.current) galRef.current.value = "";
    }
  };

  const send = async () => {
    if (!src) return setError("Сначала сделайте фото");
    if (!name.trim()) return setError("Напишите своё имя — его увидят на ёлке");
    setError(null);
    setBusy("send");
    store("elka-name", name.trim());
    store("elka-frame", frame);
    try {
      const image = exportCrop(src, crop);
      let lastErr: unknown = null;
      // One quiet retry: the venue Wi-Fi drops packets when everyone uploads at once.
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          await api(`/api/trees/${id}/photos`, { body: { device, name: name.trim(), wish: wish.trim(), frame, image }, timeoutMs: 30_000 });
          lastErr = null;
          break;
        } catch (e) {
          lastErr = e;
          const m = e instanceof Error ? e.message : "";
          if (!/связи|медленный|сервера 5|Ошибка сервера/.test(m)) break;
          await new Promise((r) => setTimeout(r, 1500));
        }
      }
      if (lastErr) throw lastErr;
      await loadMine(device);
      setSrc(null);
      setWish("");
      setView("done");
      if (navigator.vibrate) navigator.vibrate([40, 60, 40]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не получилось отправить");
    } finally {
      setBusy(null);
    }
  };

  const remove = async (pid: string) => {
    if (confirmDel !== pid) {
      setConfirmDel(pid);
      window.setTimeout(() => setConfirmDel((c) => (c === pid ? null : c)), 4000);
      return;
    }
    setConfirmDel(null);
    try {
      await api(`/api/trees/${id}/photos/${pid}?device=${device}`, { method: "DELETE" });
      const m = await loadMine(device);
      if (m.length === 0) setView("form");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не получилось удалить");
    }
  };

  if (loadError) {
    return (
      <main className="guest">
        <div className="guest-card center">
          <div className="big-emoji">🎄</div>
          <h1 className="guest-title">Ёлка не найдена</h1>
          <p className="muted">{loadError}</p>
          <p className="muted small">Попросите ведущего показать QR ещё раз.</p>
        </div>
      </main>
    );
  }

  if (!tree) {
    return (
      <main className="guest">
        <div className="guest-card center">
          <div className="big-emoji spin-slow">🎄</div>
          <p className="muted">Открываем ёлку…</p>
        </div>
      </main>
    );
  }

  const left = Math.max(0, tree.settings.perDevice - mine.length);

  if (view === "done") {
    const last = mine[mine.length - 1];
    return (
      <main className="guest">
        <div className="guest-card center">
          {last ? (
            <div className="done-ball" style={{ ["--ring" as string]: FRAME_COLORS[last.frame]?.ring, ["--glow" as string]: FRAME_COLORS[last.frame]?.glow }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={last.src} alt="" />
            </div>
          ) : null}
          <h1 className="guest-title">Ты на ёлке! ✨</h1>
          <p className="muted">Смотри на большой экран 👀</p>

          {mine.length ? (
            <div className="mine">
              <p className="small muted">Мои фото на ёлке</p>
              <div className="mine-row">
                {mine.map((p) => (
                  <div key={p.id} className="mine-item">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.src} alt="" style={{ borderColor: FRAME_COLORS[p.frame]?.ring }} />
                    <button type="button" className={confirmDel === p.id ? "mini-del armed" : "mini-del"} onClick={() => void remove(p.id)}>
                      {confirmDel === p.id ? "Точно убрать?" : "Убрать"}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {left > 0 ? (
            <button type="button" className="btn btn-big" onClick={() => setView("form")}>
              Добавить ещё фото
            </button>
          ) : (
            <p className="small muted">С одного телефона — до {tree.settings.perDevice} фото. Чтобы повесить новое, уберите одно из своих.</p>
          )}
          {error ? <p className="error">{error}</p> : null}
        </div>
        <Footer />
      </main>
    );
  }

  return (
    <main className="guest">
      <div className="guest-card">
        <p className="eyebrow">{tree.settings.title}</p>
        <h1 className="guest-title">Повесь себя на ёлку 🎄</h1>

        <input ref={camRef} type="file" accept="image/*" capture="user" hidden onChange={(e) => void onFile(e.target.files?.[0])} />
        <input ref={galRef} type="file" accept="image/*" hidden onChange={(e) => void onFile(e.target.files?.[0])} />

        {src ? (
          <>
            <CropBox src={src} crop={crop} onChange={setCrop} ring={FRAME_COLORS[frame].ring} glow={FRAME_COLORS[frame].glow} />
            <div className="zoom-row">
              <span>−</span>
              <input
                type="range"
                min={1}
                max={4}
                step={0.01}
                value={crop.zoom}
                onChange={(e) => setCrop((c) => clampCrop(src, { ...c, zoom: Number(e.target.value) }))}
                aria-label="Приблизить"
              />
              <span>+</span>
            </div>
            <p className="hint">Двигайте фото пальцем, чтобы лицо было в круге</p>
            <button type="button" className="link-btn" onClick={() => camRef.current?.click()}>
              Переснять
            </button>
          </>
        ) : (
          <>
            <button type="button" className="shot" onClick={() => camRef.current?.click()} disabled={busy === "photo"}>
              <span className="shot-ring" />
              <span className="shot-label">{busy === "photo" ? "Открываем фото…" : "📸 Сделать селфи"}</span>
            </button>
            <button type="button" className="link-btn" onClick={() => galRef.current?.click()}>
              или выбрать из галереи
            </button>
          </>
        )}

        <label className="field">
          <span>Как тебя подписать</span>
          <input value={name} maxLength={MAX_NAME} onChange={(e) => setName(e.target.value)} placeholder="Имя" autoComplete="given-name" enterKeyHint="next" />
        </label>

        <div className="field">
          <span>Цвет шарика</span>
          <div className="frames">
            {FRAMES.map((f) => (
              <button
                key={f}
                type="button"
                className={f === frame ? "frame on" : "frame"}
                style={{ ["--ring" as string]: FRAME_COLORS[f].ring }}
                onClick={() => setFrame(f)}
                aria-label={FRAME_COLORS[f].label}
              />
            ))}
          </div>
        </div>

        {tree.settings.wishes || tree.settings.ticker ? (
          <label className="field">
            <span>Пожелание залу · необязательно</span>
            <input value={wish} maxLength={MAX_WISH} onChange={(e) => setWish(e.target.value)} placeholder="Счастья и тепла в новом году!" enterKeyHint="done" />
          </label>
        ) : null}

        {error ? <p className="error">{error}</p> : null}

        <button type="button" className="btn btn-big" disabled={busy !== null || !src} onClick={() => void send()}>
          {busy === "send" ? "Вешаем на ёлку…" : "Повесить на ёлку ✨"}
        </button>
        {mine.length ? (
          <button type="button" className="link-btn" onClick={() => setView("done")}>
            Мои фото на ёлке ({mine.length})
          </button>
        ) : null}
        <p className="small muted center-text">Фото увидят все гости на большом экране. Убрать своё можно в любой момент.</p>
      </div>
      <Footer />
    </main>
  );
}

function Footer() {
  return <p className="guest-foot">Ёлка Live · <a href="https://shmidt.asia" target="_blank" rel="noopener">shmidt.asia</a></p>;
}

/** Circle crop: drag with a finger, pinch or slider to zoom. */
function CropBox({ src, crop, onChange, ring, glow }: { src: HTMLCanvasElement; crop: Crop; onChange: (c: Crop) => void; ring: string; glow: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const start = useRef<{ crop: Crop; dist: number; cx: number; cy: number } | null>(null);
  const cropRef = useRef(crop);
  cropRef.current = crop;

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = PREVIEW * dpr;
    c.height = PREVIEW * dpr;
    const ctx = c.getContext("2d");
    if (ctx) drawCrop(ctx, src, crop, PREVIEW * dpr);
  }, [src, crop]);

  const snapshot = () => {
    const pts = [...pointers.current.values()];
    const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
    const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
    const dist = pts.length > 1 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0;
    start.current = { crop: cropRef.current, dist, cx, cy };
  };

  return (
    <div className="crop-wrap" style={{ ["--ring" as string]: ring, ["--glow" as string]: glow }}>
      <canvas
        ref={ref}
        className="crop"
        style={{ width: PREVIEW, height: PREVIEW }}
        onPointerDown={(e) => {
          (e.target as Element).setPointerCapture?.(e.pointerId);
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          snapshot();
        }}
        onPointerMove={(e) => {
          if (!pointers.current.has(e.pointerId) || !start.current) return;
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          const pts = [...pointers.current.values()];
          const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
          const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
          const k = 480 / PREVIEW;
          const s0 = start.current;
          let zoom = s0.crop.zoom;
          if (pts.length > 1 && s0.dist > 0) {
            zoom = s0.crop.zoom * (Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) / s0.dist);
          }
          const zk = zoom / s0.crop.zoom;
          onChange(clampCrop(src, { zoom, ox: s0.crop.ox * zk + (cx - s0.cx) * k, oy: s0.crop.oy * zk + (cy - s0.cy) * k }));
        }}
        onPointerUp={(e) => {
          pointers.current.delete(e.pointerId);
          if (pointers.current.size) snapshot();
          else start.current = null;
        }}
        onPointerCancel={(e) => {
          pointers.current.delete(e.pointerId);
          start.current = null;
        }}
      />
    </div>
  );
}
