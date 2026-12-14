"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, deviceId, store } from "@/lib/client";
import { MAX_NAME, MAX_WISH } from "@/lib/limits";
import { clampCrop, drawCrop, exportCrop, initialCrop, loadPhoto, type Crop } from "@/lib/photo";
import { clipFromFile, drawSquare, recordClip, videoMime, VIDEO_SECONDS, type Clip } from "@/lib/recorder";
import { FRAME_COLORS, FRAMES, frameVars, type Frame, type PublicPhoto, type TreeState } from "@/lib/types";

const PREVIEW = 280;

export function JoinInner() {
  const { id } = useParams<{ id: string }>();
  const [tree, setTree] = useState<TreeState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [mine, setMine] = useState<PublicPhoto[]>([]);
  const [view, setView] = useState<"form" | "done">("form");
  const [device, setDevice] = useState("");

  const [src, setSrc] = useState<HTMLCanvasElement | null>(null);
  const [clip, setClip] = useState<Clip | null>(null);
  const [canVideo, setCanVideo] = useState(false);
  const [crop, setCrop] = useState<Crop>({ zoom: 1, ox: 0, oy: 0 });
  const [name, setName] = useState("");
  const [wish, setWish] = useState("");
  const [frame, setFrame] = useState<Frame>("gold");
  const [busy, setBusy] = useState<"photo" | "send" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);

  const camRef = useRef<HTMLInputElement | null>(null);
  const galRef = useRef<HTMLInputElement | null>(null);
  const vidRef = useRef<HTMLInputElement | null>(null);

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
    setCanVideo(Boolean(videoMime()));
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
      setClip(null);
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

  const onVideoFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setBusy("photo");
    try {
      const c = await clipFromFile(file);
      setSrc(null);
      setClip(c);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не получилось открыть видео");
    } finally {
      setBusy(null);
      if (vidRef.current) vidRef.current.value = "";
    }
  };

  const resetShot = () => {
    if (clip) URL.revokeObjectURL(clip.url);
    setClip(null);
    setSrc(null);
  };

  const send = async () => {
    if (!src && !clip) return setError("Сначала сделайте фото или видео");
    if (!name.trim()) return setError("Напишите своё имя — его увидят на ёлке");
    setError(null);
    setBusy("send");
    store("elka-name", name.trim());
    store("elka-frame", frame);
    try {
      const image = clip ? clip.poster : exportCrop(src as HTMLCanvasElement, crop);
      const video = clip ? clip.dataUrl : undefined;
      let lastErr: unknown = null;
      // One quiet retry: the venue Wi-Fi drops packets when everyone uploads at once.
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          await api(`/api/trees/${id}/photos`, { body: { device, name: name.trim(), wish: wish.trim(), frame, image, video }, timeoutMs: 45_000 });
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
      resetShot();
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
        <div className="noise" aria-hidden />
        <div className="guest-card center">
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
        <div className="noise" aria-hidden />
        <div className="guest-card center">
          <div className="empty-ring" style={{ margin: "30vh auto 16px", width: 36, height: 36 }} />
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
        <div className="noise" aria-hidden />
        <div className="guest-card center">
          {last ? (
            <div className="done-ball" style={frameVars(last.frame)}>
              {last.video ? (
                <video src={last.video} poster={last.src} muted loop playsInline autoPlay />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={last.src} alt="" />
              )}
            </div>
          ) : null}
          <h1 className="guest-title">Ты на ёлке</h1>
          <p className="muted">Смотри на большой экран.</p>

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
      <div className="noise" aria-hidden />
      <div className="guest-card">
        <p className="eyebrow">{tree.settings.title}</p>
        <h1 className="guest-title">Повесь себя на ёлку</h1>
        <p className="muted small">Фото или видео 3 секунды — и ты появишься на большом экране.</p>

        <input ref={camRef} type="file" accept="image/*" capture="user" hidden onChange={(e) => void onFile(e.target.files?.[0])} />
        <input ref={galRef} type="file" accept="image/*" hidden onChange={(e) => void onFile(e.target.files?.[0])} />
        <input ref={vidRef} type="file" accept="video/*" capture="user" hidden onChange={(e) => void onVideoFile(e.target.files?.[0])} />

        <div className="step">
          {clip ? (
            <>
              <div className="cam" style={frameVars(frame)}>
                <video src={clip.url} muted loop playsInline autoPlay />
              </div>
              <p className="hint">Так ты будешь жить на ёлке</p>
              <button type="button" className="link-btn" onClick={resetShot}>
                Переснять
              </button>
            </>
          ) : src ? (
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
              <button type="button" className="link-btn" onClick={resetShot}>
                Переснять
              </button>
            </>
          ) : (
            <Camera
              frame={frame}
              canVideo={canVideo}
              busy={busy === "photo"}
              onPhoto={(c) => {
                setClip(null);
                setSrc(c);
                setCrop(initialCrop(c));
              }}
              onClip={(c) => {
                setSrc(null);
                setClip(c);
              }}
              onError={setError}
              fallbackPhoto={() => camRef.current?.click()}
              fallbackVideo={() => vidRef.current?.click()}
              gallery={() => galRef.current?.click()}
            />
          )}
        </div>

        <div className="step">
          <label className="field" style={{ marginTop: 0 }}>
            <span>Как тебя подписать</span>
            <input
              value={name}
              maxLength={MAX_NAME}
              onChange={(e) => setName(e.target.value)}
              placeholder="Имя"
              autoComplete="given-name"
              enterKeyHint="next"
            />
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
              <input
                value={wish}
                maxLength={MAX_WISH}
                onChange={(e) => setWish(e.target.value)}
                placeholder="Счастья и тепла в новом году!"
                enterKeyHint="done"
              />
            </label>
          ) : null}

          {error ? <p className="error">{error}</p> : null}

          <button type="button" className="btn btn-big" disabled={busy !== null || (!src && !clip)} onClick={() => void send()}>
            {busy === "send" ? "Вешаем на ёлку…" : "Повесить на ёлку"}
          </button>
        </div>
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
  return (
    <a className="foot-brand" href="https://www.instagram.com/st.shmidt" target="_blank" rel="noopener noreferrer">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/logo.png" alt="Shmidt" />
      instagram.com/st.shmidt
    </a>
  );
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

type CamState = "off" | "starting" | "live" | "error";

/** Live front camera in a circle: photo or a 3-second video. Falls back to the phone's camera app. */
function Camera({
  frame,
  canVideo,
  busy,
  onPhoto,
  onClip,
  onError,
  fallbackPhoto,
  fallbackVideo,
  gallery,
}: {
  frame: Frame;
  canVideo: boolean;
  busy: boolean;
  onPhoto: (c: HTMLCanvasElement) => void;
  onClip: (c: Clip) => void;
  onError: (m: string | null) => void;
  fallbackPhoto: () => void;
  fallbackVideo: () => void;
  gallery: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [state, setState] = useState<CamState>("off");
  const [mode, setMode] = useState<"photo" | "video">("photo");
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [progress, setProgress] = useState<number | null>(null);
  const [why, setWhy] = useState("");

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  useEffect(() => stop, [stop]);

  const start = async (face = facing) => {
    onError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setWhy("В этом браузере камера внутри страницы недоступна.");
      setState("error");
      return;
    }
    setState("starting");
    stop();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: face, width: { ideal: 1080 }, height: { ideal: 1080 } },
        audio: false,
      });
      streamRef.current = stream;
      const v = videoRef.current;
      if (v) {
        v.srcObject = stream;
        await v.play().catch(() => undefined);
      }
      setState("live");
    } catch (e) {
      const name = e instanceof DOMException ? e.name : "";
      setWhy(
        name === "NotAllowedError"
          ? "Доступ к камере запрещён. Разрешите камеру в настройках браузера или снимите через кнопки ниже."
          : "Камера не открылась. Снимите через кнопки ниже.",
      );
      setState("error");
    }
  };

  const shoot = async () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const mirror = facing === "user";
    if (mode === "photo") {
      const side = Math.min(1000, v.videoWidth, v.videoHeight);
      const c = document.createElement("canvas");
      c.width = side;
      c.height = side;
      const ctx = c.getContext("2d");
      if (!ctx) return;
      drawSquare(ctx, v, side, mirror);
      if (navigator.vibrate) navigator.vibrate(30);
      stop();
      onPhoto(c);
      return;
    }
    try {
      setProgress(0);
      const clip = await recordClip(v, { mirror, onProgress: setProgress });
      stop();
      onClip(clip);
    } catch (e) {
      onError(e instanceof Error ? e.message : "Видео не записалось");
    } finally {
      setProgress(null);
    }
  };

  const R = 46;
  const C = 2 * Math.PI * R;

  return (
    <div>
      <div className="cam" style={frameVars(frame)} hidden={state !== "live" && state !== "starting"}>
        <video ref={videoRef} className={facing === "user" ? "mirror" : ""} muted playsInline autoPlay />
        {progress !== null ? (
          <>
            <svg className="cam-ring" viewBox="0 0 100 100">
              <circle
                cx="50"
                cy="50"
                r={R}
                fill="none"
                stroke="#ff3b4f"
                strokeWidth="4"
                strokeDasharray={C}
                strokeDashoffset={C * (1 - progress)}
                transform="rotate(-90 50 50)"
              />
            </svg>
            <span className="cam-rec">● {Math.max(1, Math.ceil(VIDEO_SECONDS * (1 - progress)))}</span>
          </>
        ) : null}
      </div>

      {state === "live" ? (
        <>
          {canVideo ? (
            <div className="mode-tabs" style={{ marginTop: 16 }}>
              <button type="button" className={mode === "photo" ? "on" : ""} disabled={progress !== null} onClick={() => setMode("photo")}>
                Фото
              </button>
              <button type="button" className={mode === "video" ? "on" : ""} disabled={progress !== null} onClick={() => setMode("video")}>
                Видео 3 сек
              </button>
            </div>
          ) : null}
          <div className="shutter-row">
            <button type="button" className="side-btn" aria-label="Галерея" onClick={gallery} disabled={progress !== null}>
              <Icon name="gallery" />
            </button>
            <button
              type="button"
              className={`shutter${mode === "video" ? " video" : ""}${progress !== null ? " recording" : ""}`}
              aria-label={mode === "video" ? "Записать видео" : "Сделать фото"}
              disabled={progress !== null}
              onClick={() => void shoot()}
            />
            <button
              type="button"
              className="side-btn"
              aria-label="Сменить камеру"
              disabled={progress !== null}
              onClick={() => {
                const f = facing === "user" ? "environment" : "user";
                setFacing(f);
                void start(f);
              }}
            >
              <Icon name="flip" />
            </button>
          </div>
          <p className="hint">{mode === "video" ? "Помашите, улыбнитесь, пошлите воздушный поцелуй" : "Улыбочку"}</p>
        </>
      ) : state === "starting" ? (
        <p className="hint">Включаем камеру…</p>
      ) : (
        <>
          <button type="button" className="shot" onClick={() => void start()} disabled={busy}>
            <span className="shot-ring" />
            <span className="shot-label">{busy ? "Открываем…" : "Включить камеру"}</span>
          </button>
          {state === "error" ? <p className="error">{why}</p> : null}
          <div className="btn-row" style={{ marginTop: 12 }}>
            <button type="button" className="btn-ghost" onClick={fallbackPhoto} disabled={busy}>
              Фото камерой
            </button>
            {canVideo ? (
              <button type="button" className="btn-ghost" onClick={fallbackVideo} disabled={busy}>
                Видео камерой
              </button>
            ) : (
              <button type="button" className="btn-ghost" onClick={gallery} disabled={busy}>
                Из галереи
              </button>
            )}
          </div>
          {canVideo ? (
            <button type="button" className="link-btn" onClick={gallery}>
              или выбрать фото из галереи
            </button>
          ) : null}
        </>
      )}
    </div>
  );
}

function Icon({ name }: { name: "gallery" | "flip" }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {name === "gallery" ? (
        <>
          <rect x="3" y="4" width="18" height="16" rx="3" />
          <circle cx="9" cy="10" r="2" />
          <path d="M21 16l-5-5-8 9" />
        </>
      ) : (
        <>
          <path d="M4 12a8 8 0 0 1 13.7-5.6L20 9" />
          <path d="M20 4v5h-5" />
          <path d="M20 12a8 8 0 0 1-13.7 5.6L4 15" />
          <path d="M4 20v-5h5" />
        </>
      )}
    </svg>
  );
}
