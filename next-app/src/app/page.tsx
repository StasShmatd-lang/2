"use client";

import { useEffect, useState } from "react";
import { TreeView } from "@/components/TreeView";
import { api, forgetTree, saveTree, savedTrees, type SavedTree } from "@/lib/client";
import { DEFAULT_SETTINGS } from "@/lib/defaults";
import { MAX_TITLE } from "@/lib/limits";
import type { Frame, PublicPhoto } from "@/lib/types";

const FRAMES: Frame[] = ["gold", "red", "silver", "green", "blue", "pink"];

/** Demo ornaments for the hero (gradient faces, no real people). */
function demoPhotos(n: number): PublicPhoto[] {
  const hues = [12, 38, 200, 280, 330, 160, 50, 220];
  return Array.from({ length: n }, (_, i) => {
    const h = hues[i % hues.length];
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><defs><radialGradient id='g' cx='.4' cy='.35'><stop offset='0' stop-color='hsl(${h},90%,75%)'/><stop offset='1' stop-color='hsl(${h + 30},70%,38%)'/></radialGradient></defs><rect width='100' height='100' fill='url(%23g)'/><circle cx='50' cy='42' r='17' fill='rgba(255,255,255,.55)'/><ellipse cx='50' cy='92' rx='30' ry='24' fill='rgba(255,255,255,.45)'/></svg>`;
    return { id: `demo${i}`, name: "", wish: "", frame: FRAMES[i % FRAMES.length], src: `data:image/svg+xml;utf8,${svg}`, at: i };
  });
}

export default function Home() {
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mine, setMine] = useState<SavedTree[]>([]);
  const [health, setHealth] = useState<{ ok: boolean; message?: string } | null>(null);
  const [demo] = useState(() => demoPhotos(17));

  useEffect(() => {
    setMine(savedTrees());
    api<{ ok: boolean; message?: string }>("/api/health")
      .then(setHealth)
      .catch(() => setHealth({ ok: false, message: "Сервер не отвечает" }));
  }, []);

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ id: string; hostToken: string }>("/api/trees", { body: { title: title.trim() } });
      saveTree({ id: r.id, token: r.hostToken, title: title.trim() || DEFAULT_SETTINGS.title, at: Date.now() });
      // Hard navigation: the host page reads the key from the hash (lesson: soft nav lost it).
      window.location.assign(`/host/${r.id}#h=${r.hostToken}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не получилось создать");
      setBusy(false);
    }
  };

  return (
    <main className="home bg-night">
      <div className="bg-layer" aria-hidden />
      <section className="home-hero">
        <div className="home-copy">
          <p className="eyebrow">Интерактив для праздника</p>
          <h1 className="home-title">
            Ёлка <span>Live</span>
          </h1>
          <p className="home-lead">Гости сканируют QR, делают селфи — и через секунду их лица висят шариками на большой ёлке в зале. Зажигание с отсчётом, розыгрыш, салют, пожелания.</p>

          {health && !health.ok ? <div className="warn-box">⚠️ {health.message}</div> : null}

          <div className="create">
            <input
              className="input"
              value={title}
              maxLength={MAX_TITLE}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && !busy && void create()}
              placeholder="Название праздника, напр. «Корпоратив Kaspi 2027»"
            />
            <button type="button" className="btn btn-big" disabled={busy} onClick={() => void create()}>
              {busy ? "Создаём…" : "Создать ёлку"}
            </button>
          </div>
          {error ? <p className="error">{error}</p> : null}

          <ol className="steps">
            <li>
              <b>Создайте ёлку</b> — откроется панель ведущего.
            </li>
            <li>
              <b>Откройте «Экран зала»</b> на ноутбуке у проектора → «Весь экран».
            </li>
            <li>
              <b>Гости сканируют QR</b> — фото сразу летят на ёлку.
            </li>
          </ol>

          {mine.length ? (
            <div className="my-trees">
              <p className="small muted">Мои ёлки на этом устройстве</p>
              {mine.map((t) => (
                <div key={t.id} className="my-tree">
                  <a href={`/host/${t.id}`}>🎄 {t.title || "Ёлка"}</a>
                  <span className="muted small">{new Date(t.at).toLocaleDateString("ru-RU")}</span>
                  <button
                    type="button"
                    className="x"
                    aria-label="Убрать из списка"
                    onClick={() => {
                      forgetTree(t.id);
                      setMine(savedTrees());
                    }}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          ) : null}
        </div>
        <div className="home-tree">
          <TreeView settings={{ ...DEFAULT_SETTINGS, names: false }} photos={demo} width={420} height={504} preview />
        </div>
      </section>
    </main>
  );
}
