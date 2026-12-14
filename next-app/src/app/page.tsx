"use client";

import { useEffect, useState } from "react";
import { LiveTree } from "@/components/LiveTree";
import { api, forgetTree, saveTree, savedTrees, type SavedTree } from "@/lib/client";
import { DEFAULT_SETTINGS } from "@/lib/defaults";
import { MAX_TITLE } from "@/lib/limits";

const NO_GUESTS: never[] = [];

export default function Home() {
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mine, setMine] = useState<SavedTree[]>([]);
  const [health, setHealth] = useState<{ ok: boolean; message?: string } | null>(null);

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
      // Hard navigation: the host page reads its key from the hash (lesson: soft nav lost it).
      window.location.assign(`/host/${r.id}#h=${r.hostToken}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не получилось создать");
      setBusy(false);
    }
  };

  return (
    <main className="home">
      <div className="noise" aria-hidden />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="home-logo" src="/brand/logo.png" alt="Shmidt" />
      <div className="home-wrap">
        <h1 className="display home-title">
          Ёлка <span>Live</span>
        </h1>
        <p className="home-lead">
          Гости сканируют QR, снимают фото или видео — и появляются на живой ёлке на большом экране. Пока никто не подключился, ёлка просто дышит светом.
        </p>

        {health && !health.ok ? <div className="warn-box">{health.message}</div> : null}

        <div className="create">
          <input
            className="input"
            value={title}
            maxLength={MAX_TITLE}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !busy && void create()}
            placeholder="Название праздника"
          />
          <button type="button" className="btn" disabled={busy} onClick={() => void create()}>
            {busy ? "Создаём…" : "Создать ёлку"}
          </button>
        </div>
        {error ? <p className="error">{error}</p> : null}
      </div>

      <div className="home-tree">
        <LiveTree settings={{ ...DEFAULT_SETTINGS, star: "" }} photos={NO_GUESTS} small />
      </div>

      <div className="home-wrap">
        <ol className="steps">
          <li>
            <b>Создайте ёлку</b> — откроется панель ведущего.
          </li>
          <li>
            <b>Откройте экран зала</b> на ноутбуке у проектора, клавиша F — весь экран.
          </li>
          <li>
            <b>Гости сканируют QR</b> — и появляются на ёлке.
          </li>
        </ol>

        {mine.length ? (
          <div className="my-trees">
            <p className="eyebrow">Мои ёлки на этом устройстве</p>
            {mine.map((t) => (
              <div key={t.id} className="my-tree">
                <a href={`/host/${t.id}`}>{t.title || "Ёлка"}</a>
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
      <a className="foot-brand" href="https://www.instagram.com/st.shmidt" target="_blank" rel="noopener noreferrer">
        instagram.com/st.shmidt
      </a>
    </main>
  );
}
