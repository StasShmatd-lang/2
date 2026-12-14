"use client";

import { useCallback, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { HallScreen } from "@/components/HallScreen";
import type { LiveTree } from "@/hooks/useTree";
import { DEFAULT_SETTINGS } from "@/lib/defaults";
import { exportCrop, initialCrop, loadPhoto } from "@/lib/photo";
import { clipFromFile, videoMime } from "@/lib/recorder";
import { BACKGROUNDS, FRAME_COLORS, FRAMES, ORNAMENTS, TREE_STYLES, type Frame, type Fx, type FxKind, type PublicPhoto, type Settings } from "@/lib/types";
import { LOGO } from "./logo";

const STYLE_RU: Record<string, string> = { classic: "Лайм", neon: "Неон", gold: "Золото", frost: "Лёд", spiral: "Тёплый свет" };
const ORN_RU: Record<string, string> = { circle: "Круг", bauble: "Шарик", star: "Звезда" };

/**
 * Standalone demo of the hall screen. Nobody is on the tree until someone joins:
 * «Присоединиться» → photo or video from this device → name → on the tree.
 * (At the party guests do the same from their phones through the QR.)
 */
function Demo() {
  const [settings, setSettings] = useState<Settings>({ ...DEFAULT_SETTINGS, title: "Новогодний корпоратив", seed: 3 });
  const [photos, setPhotos] = useState<PublicPhoto[]>([]);
  const [fx, setFx] = useState<Fx | null>(null);
  const [open, setOpen] = useState(false);
  const rev = useRef(1);

  const fire = useCallback(
    async (kind: FxKind) => {
      const winner = kind === "raffle" ? photos[Math.floor(Math.random() * photos.length)] : undefined;
      if (kind === "raffle" && !winner) throw new Error("Сначала кто-нибудь должен присоединиться");
      if (kind === "light") setSettings((s) => ({ ...s, lit: true }));
      if (kind === "dark") setSettings((s) => ({ ...s, lit: false }));
      setFx((f) => ({ seq: (f?.seq ?? 0) + 1, kind, at: Date.now(), winner }));
    },
    [photos],
  );

  const cycle = <T extends string>(list: readonly T[], cur: T) => list[(list.indexOf(cur) + 1) % list.length];
  rev.current += 1;
  const tree: LiveTree = { id: "demo", rev: rev.current, now: Date.now(), settings, fx, count: photos.length, photos };

  return (
    <>
      <HallScreen
        tree={tree}
        joinUrl=""
        brandLogo={LOGO}
        hostFx={fire}
        extraControls={
          <>
            <button type="button" className="ctl" onClick={() => setSettings((s) => ({ ...s, style: cycle(TREE_STYLES, s.style) }))}>
              Свет: {STYLE_RU[settings.style]}
            </button>
            <button type="button" className="ctl" onClick={() => setSettings((s) => ({ ...s, bg: cycle(BACKGROUNDS, s.bg) }))}>
              Фон
            </button>
            <button type="button" className="ctl" onClick={() => setSettings((s) => ({ ...s, ornament: cycle(ORNAMENTS, s.ornament) }))}>
              Форма: {ORN_RU[settings.ornament]}
            </button>
            <button type="button" className="ctl" onClick={() => setSettings((s) => ({ ...s, snow: !s.snow }))}>
              Снег
            </button>
          </>
        }
      />
      <aside className="qr-box demo-join">
        <p className="eyebrow" style={{ margin: 0 }}>
          Демо
        </p>
        <p>На празднике здесь QR. В демо присоединиться можно с этого устройства.</p>
        <button type="button" className="btn" style={{ width: "100%", marginTop: "1.2vh" }} onClick={() => setOpen(true)}>
          Присоединиться
        </button>
        <div className="qr-count">
          <b key={photos.length}>{photos.length}</b>
          <span>на ёлке</span>
        </div>
      </aside>
      {open ? (
        <JoinSheet
          onClose={() => setOpen(false)}
          onJoin={(p) => {
            setPhotos((list) => [...list, p]);
            setOpen(false);
          }}
        />
      ) : null}
    </>
  );
}

function JoinSheet({ onClose, onJoin }: { onClose: () => void; onJoin: (p: PublicPhoto) => void }) {
  const [name, setName] = useState("");
  const [wish, setWish] = useState("");
  const [frame, setFrame] = useState<Frame>("gold");
  const [media, setMedia] = useState<{ src: string; video?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canVideo = Boolean(videoMime());

  const pick = async (file: File | undefined, kind: "photo" | "video") => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      if (kind === "video") {
        const c = await clipFromFile(file);
        setMedia({ src: c.poster, video: c.url });
      } else {
        const c = await loadPhoto(file);
        setMedia({ src: exportCrop(c, initialCrop(c)) });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не получилось открыть файл");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="sheet" onClick={onClose}>
      <div className="sheet-card" onClick={(e) => e.stopPropagation()}>
        <p className="eyebrow">Ёлка зала</p>
        <h2 className="display" style={{ margin: "0 0 14px", fontSize: 26 }}>
          Повесь себя на ёлку
        </h2>
        <div className="sheet-media" style={{ ["--ring" as string]: FRAME_COLORS[frame].ring }}>
          {media ? media.video ? <video src={media.video} muted loop playsInline autoPlay /> : <img src={media.src} alt="" /> : <span>фото или видео</span>}
        </div>
        <div className="btn-row">
          <label className="btn-ghost">
            Фото
            <input type="file" accept="image/*" capture="user" hidden onChange={(e) => void pick(e.target.files?.[0], "photo")} />
          </label>
          <label className="btn-ghost" style={canVideo ? undefined : { opacity: 0.4, pointerEvents: "none" }}>
            Видео 3 сек
            <input type="file" accept="video/*" capture="user" hidden onChange={(e) => void pick(e.target.files?.[0], "video")} />
          </label>
        </div>
        <label className="field">
          <span>Имя</span>
          <input value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder="Как подписать" />
        </label>
        <div className="field">
          <span>Цвет</span>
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
        <label className="field">
          <span>Пожелание · необязательно</span>
          <input value={wish} maxLength={70} onChange={(e) => setWish(e.target.value)} placeholder="Счастья и тепла!" />
        </label>
        {error ? <p className="error">{error}</p> : null}
        <button
          type="button"
          className="btn btn-big"
          disabled={busy || !media || !name.trim()}
          onClick={() =>
            media &&
            onJoin({
              id: `d${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`.slice(0, 16).padEnd(16, "x"),
              name: name.trim(),
              wish: wish.trim(),
              frame,
              src: media.src,
              ...(media.video ? { video: media.video } : {}),
              at: Date.now(),
            })
          }
        >
          {busy ? "Обрабатываем…" : "Повесить на ёлку"}
        </button>
      </div>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<Demo />);
