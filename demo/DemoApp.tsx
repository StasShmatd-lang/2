"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { HallScreen } from "@/components/HallScreen";
import type { LiveTree } from "@/hooks/useTree";
import { DEFAULT_SETTINGS } from "@/lib/defaults";
import { BACKGROUNDS, FRAMES, ORNAMENTS, TREE_STYLES, type Fx, type FxKind, type PublicPhoto, type Settings } from "@/lib/types";
import { IMGS, VIDS } from "./assets";

const NAMES = ["Аня", "Дима", "Айгерим", "Тимур", "Ольга", "Саша", "Мадина", "Ерлан", "Катя", "Нурлан", "Лена", "Арман", "Маша", "Даурен", "Юля", "Стас", "Алина", "Бекзат", "Вика", "Руслан"];
const WISHES = ["Счастья и тепла!", "Пусть всё сбудется ✨", "", "Мира вашему дому", "", "Больше путешествий в 2027!", "Здоровья всем!", "", "Любви и смеха 🥂", ""];
const STYLE_RU: Record<string, string> = { classic: "Классика", gold: "Золото", frost: "Снежная", neon: "Неон", spiral: "Спираль" };
const BG_RU: Record<string, string> = { night: "Ночь", aurora: "Сияние", velvet: "Бархат", midnight: "Полночь", frost: "Мороз" };
const ORN_RU: Record<string, string> = { bauble: "Шарик", circle: "Кружок", star: "Звезда" };

function guest(i: number): PublicPhoto {
  const k = i % IMGS.length;
  return {
    id: `g${i}`.padEnd(16, "x"),
    name: NAMES[i % NAMES.length],
    wish: WISHES[i % WISHES.length],
    frame: FRAMES[(i * 5 + 1) % FRAMES.length],
    src: IMGS[k],
    ...(VIDS[k] ? { video: VIDS[k] } : {}),
    at: Date.now(),
  };
}

function Demo() {
  const [settings, setSettings] = useState<Settings>({ ...DEFAULT_SETTINGS, title: "Новогодний корпоратив", subtitle: "Сканируй QR и повесь себя на ёлку", seed: 3 });
  const [photos, setPhotos] = useState<PublicPhoto[]>([]);
  const [fx, setFx] = useState<Fx | null>(null);
  const [auto, setAuto] = useState(true);
  const n = useRef(0);
  const rev = useRef(1);

  const addGuest = useCallback(() => {
    const g = guest(n.current++);
    setPhotos((p) => (p.length >= 120 ? p : [...p, g]));
  }, []);

  // Guests "scan the QR" by themselves: quickly at first, then calmer.
  useEffect(() => {
    if (!auto) return;
    let t = 0;
    const tickFn = () => {
      addGuest();
      const c = n.current;
      t = window.setTimeout(tickFn, c < 8 ? 3800 : c < 40 ? 2400 : 6000);
    };
    t = window.setTimeout(tickFn, 2500);
    return () => window.clearTimeout(t);
  }, [auto, addGuest]);

  const fire = useCallback(
    async (kind: FxKind) => {
      const winner = kind === "raffle" ? photos[Math.floor(Math.random() * photos.length)] : undefined;
      if (kind === "raffle" && !winner) throw new Error("Сначала дождитесь гостей");
      if (kind === "light") setSettings((s) => ({ ...s, lit: true }));
      if (kind === "dark") setSettings((s) => ({ ...s, lit: false }));
      if (kind === "shuffle") setSettings((s) => ({ ...s, seed: s.seed + 7 }));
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
        joinUrl="https://shmidt.asia"
        hostFx={fire}
        extraControls={
          <>
            <button type="button" className="ctl" onClick={addGuest}>
              ＋ Гость
            </button>
            <button type="button" className="ctl" onClick={() => setAuto((a) => !a)}>
              {auto ? "⏸ Пауза гостей" : "▶ Гости идут"}
            </button>
            <button type="button" className="ctl" onClick={() => setSettings((s) => ({ ...s, style: cycle(TREE_STYLES, s.style) }))}>
              🎄 {STYLE_RU[settings.style]}
            </button>
            <button type="button" className="ctl" onClick={() => setSettings((s) => ({ ...s, bg: cycle(BACKGROUNDS, s.bg) }))}>
              🌌 {BG_RU[settings.bg]}
            </button>
            <button type="button" className="ctl" onClick={() => setSettings((s) => ({ ...s, ornament: cycle(ORNAMENTS, s.ornament) }))}>
              ⚪ {ORN_RU[settings.ornament]}
            </button>
            <button type="button" className="ctl" onClick={() => setSettings((s) => ({ ...s, snow: !s.snow }))}>
              ❄ Снег
            </button>
          </>
        }
      />
      <div className="demo-badge">Демо · гости добавляются сами · двигайте мышью для кнопок</div>
    </>
  );
}

createRoot(document.getElementById("root")!).render(<Demo />);
