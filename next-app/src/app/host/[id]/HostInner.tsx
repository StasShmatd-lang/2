"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { QRCodeCanvas, QRCodeSVG } from "qrcode.react";
import { useCallback, useEffect, useRef, useState } from "react";
import { FsHint, FsIcon, useFullscreen } from "@/components/Fullscreen";
import { LiveTree } from "@/components/LiveTree";
import { useTree } from "@/hooks/useTree";
import { api, readHash, saveTree, savedTrees } from "@/lib/client";
import { MAX_TITLE } from "@/lib/limits";
import { BACKGROUNDS, FRAME_COLORS, ORNAMENTS, QR_MODES, TREE_STYLES, type FxKind, type Settings } from "@/lib/types";

const STYLE_LABEL: Record<(typeof TREE_STYLES)[number], string> = {
  classic: "Лайм",
  neon: "Неон",
  gold: "Золото",
  frost: "Лёд",
  spiral: "Тёплый свет",
};
const BG_LABEL: Record<(typeof BACKGROUNDS)[number], string> = {
  night: "Графит",
  aurora: "Сияние",
  velvet: "Тёплый",
  midnight: "Индиго",
  frost: "Холодный",
};
const ORN_LABEL: Record<(typeof ORNAMENTS)[number], string> = { circle: "Круг", bauble: "Шарик", star: "Звезда" };
const QR_LABEL: Record<(typeof QR_MODES)[number], string> = { big: "Справа со счётчиком", small: "Маленький внизу", off: "Скрыть" };

const TOGGLES: { key: keyof Settings; label: string; hint: string }[] = [
  { key: "snow", label: "Снег", hint: "падает поверх экрана" },
  { key: "names", label: "Имена", hint: "под гостями на переднем плане" },
  { key: "wishes", label: "Карточка нового гостя", hint: "крупно фото + пожелание, потом улетает на ёлку" },
  { key: "ticker", label: "Бегущая строка пожеланий", hint: "внизу экрана" },
  { key: "videos", label: "Видео гостей на экране", hint: "выключите, если ноутбук тормозит" },
  { key: "sound", label: "Звук на экране", hint: "звон, фанфары — нажмите на экран один раз" },
];

const ACTIONS: { kind: FxKind; label: string; hint: string }[] = [
  { kind: "light", label: "Зажечь ёлку", hint: "отсчёт 3-2-1, вспышка, салют" },
  { kind: "raffle", label: "Розыгрыш", hint: "ёлка выбирает случайного гостя" },
  { kind: "fireworks", label: "Салют", hint: "7 секунд фейерверка" },
  { kind: "snowstorm", label: "Метель", hint: "густой снег 12 секунд" },
  { kind: "shuffle", label: "Перемешать", hint: "гости меняются местами" },
  { kind: "dark", label: "Погасить", hint: "приглушить ёлку перед «Зажечь»" },
];

export function HostInner() {
  const { id } = useParams<{ id: string }>();
  const [token, setToken] = useState("");
  const [checked, setChecked] = useState<"wait" | "ok" | "no">("wait");
  const [origin, setOrigin] = useState("");
  const { tree, error } = useTree(id, 2500);
  const [draft, setDraft] = useState<Settings | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [armed, setArmed] = useState<string | null>(null);
  const [winner, setWinner] = useState<string | null>(null);
  const [paste, setPaste] = useState("");
  const saveTimer = useRef<number>(0);
  const pending = useRef<Partial<Settings>>({});
  const qrCanvas = useRef<HTMLCanvasElement | null>(null);
  const { active: fsActive, hint: fsHint, toggle: fsToggle } = useFullscreen();

  useEffect(() => {
    setOrigin(window.location.origin);
    const fromHash = readHash("h");
    const t = fromHash || savedTrees().find((x) => x.id === id)?.token || "";
    if (fromHash) {
      saveTree({ id, token: fromHash, title: "", at: Date.now() });
      // Keep the token out of the address bar (screenshots, screen sharing).
      window.history.replaceState(null, "", `/host/${id}`);
    }
    setToken(t);
    if (!t) setChecked("no");
  }, [id]);

  useEffect(() => {
    if (!token) return;
    api(`/api/trees/${id}`, { method: "POST", token })
      .then(() => setChecked("ok"))
      .catch(() => setChecked("no"));
  }, [id, token]);

  useEffect(() => {
    if (tree && !draft) setDraft(tree.settings);
    if (tree && token && checked === "ok") saveTree({ id, token, title: tree.settings.title, at: Date.now() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tree?.settings.title, checked]);

  // lit/seed are changed by actions — keep the form in sync with them.
  useEffect(() => {
    if (!tree || !draft) return;
    if (tree.settings.lit !== draft.lit || tree.settings.seed !== draft.seed) {
      setDraft((d) => (d ? { ...d, lit: tree.settings.lit, seed: tree.settings.seed } : d));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tree?.settings.lit, tree?.settings.seed]);

  const flash = useCallback((m: string) => {
    setToast(m);
    window.setTimeout(() => setToast((t) => (t === m ? null : t)), 3500);
  }, []);

  const update = (patch: Partial<Settings>) => {
    setDraft((d) => (d ? { ...d, ...patch } : d));
    pending.current = { ...pending.current, ...patch };
    setSaveState("saving");
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(async () => {
      const body = pending.current;
      pending.current = {};
      try {
        await api(`/api/trees/${id}`, { method: "PATCH", body: { settings: body }, token });
        setSaveState("saved");
      } catch (e) {
        setSaveState("error");
        flash(e instanceof Error ? e.message : "Не сохранилось");
      }
    }, 400);
  };

  const fire = async (kind: FxKind) => {
    setBusy(kind);
    try {
      const r = await api<{ fx: { winner?: { name: string } } }>(`/api/trees/${id}/fx`, { body: { kind }, token });
      if (kind === "raffle" && r.fx.winner) {
        setWinner(r.fx.winner.name);
        flash(`Розыгрыш запущен — через 6 секунд экран покажет победителя`);
      } else flash("Готово — смотрите на экран");
    } catch (e) {
      flash(e instanceof Error ? e.message : "Ошибка");
    } finally {
      setBusy(null);
    }
  };

  const twoTap = (key: string, fn: () => void) => {
    if (armed !== key) {
      setArmed(key);
      window.setTimeout(() => setArmed((a) => (a === key ? null : a)), 4000);
      return;
    }
    setArmed(null);
    fn();
  };

  const delPhoto = async (pid: string) => {
    try {
      await api(`/api/trees/${id}/photos/${pid}`, { method: "DELETE", token });
      flash("Фото убрано с ёлки");
    } catch (e) {
      flash(e instanceof Error ? e.message : "Ошибка");
    }
  };

  const clearAll = async () => {
    try {
      await api(`/api/trees/${id}/clear`, { body: {}, token });
      flash("Ёлка очищена");
    } catch (e) {
      flash(e instanceof Error ? e.message : "Ошибка");
    }
  };

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      flash(`${what} скопирована`);
    } catch {
      window.prompt("Скопируйте ссылку:", text);
    }
  };

  const downloadQr = () => {
    const c = qrCanvas.current;
    if (!c) return;
    const a = document.createElement("a");
    a.href = c.toDataURL("image/png");
    a.download = `elka-qr-${id}.png`;
    a.click();
  };

  if (error) {
    return (
      <main className="host">
        <div className="noise" aria-hidden />
        <div className="panel center">
          <h1>Ёлка не открылась</h1>
          <p className="muted">{error}</p>
          <Link className="btn" href="/">
            На главную
          </Link>
        </div>
      </main>
    );
  }

  if (checked === "no") {
    return (
      <main className="host">
        <div className="panel center narrow">
          <h1>Нужна ссылка ведущего</h1>
          <p className="muted">Эта страница управляет ёлкой. Откройте полную ссылку ведущего (её показали при создании) или вставьте её сюда.</p>
          <input className="input" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="https://…/host/…#h=…" />
          <button
            type="button"
            className="btn"
            onClick={() => {
              const m = /#h=([A-Za-z0-9_-]+)/.exec(paste);
              if (m) {
                saveTree({ id, token: m[1], title: "", at: Date.now() });
                setChecked("wait");
                setToken(m[1]);
              } else flash("В ссылке нет ключа ведущего (#h=…)");
            }}
          >
            Открыть
          </button>
          <a className="link-btn" href={`/screen/${id}`}>
            Открыть только экран зала
          </a>
          {toast ? <div className="toast">{toast}</div> : null}
        </div>
      </main>
    );
  }

  if (!tree || !draft || checked === "wait") {
    return (
      <main className="host">
        <div className="panel center">
          <div className="big-emoji spin-slow">🎄</div>
          <p className="muted">Загружаем панель…</p>
        </div>
      </main>
    );
  }

  const joinUrl = `${origin}/join/${id}`;
  const screenUrl = `${origin}/screen/${id}`;
  const hostUrl = `${origin}/host/${id}#h=${token}`;
  const photos = [...tree.photos].reverse();

  return (
    <main className="host">
      <header className="host-top">
        <div>
          <p className="eyebrow">Панель ведущего</p>
          <h1 className="host-title">{draft.title || "Ёлка"}</h1>
        </div>
        <div className="host-top-actions">
          <div className="stat">
            <span>На ёлке</span>
            <b>{tree.count}</b>
          </div>
          <a className="btn" href={`/screen/${id}`} target="_blank" rel="noopener">
            Открыть экран зала ↗
          </a>
          <button type="button" className="btn-ghost" onClick={fsToggle}>
            <FsIcon active={fsActive} /> {fsActive ? "Свернуть" : "Весь экран"}
          </button>
        </div>
      </header>

      <div className="host-grid">
        <section className="panel">
          <h2>QR для гостей</h2>
          <div className="host-qr">
            <div className="qr-white">
              <QRCodeSVG value={joinUrl} size={260} level="M" style={{ width: "100%", height: "auto", display: "block" }} />
            </div>
            <div className="hidden-canvas" aria-hidden>
              <QRCodeCanvas ref={qrCanvas} value={joinUrl} size={1024} level="M" marginSize={4} />
            </div>
          </div>
          <div className="link-row">
            <code>{joinUrl.replace(/^https?:\/\//, "")}</code>
          </div>
          <div className="btn-row">
            <button type="button" className="btn-ghost" onClick={() => void copy(joinUrl, "Ссылка для гостей")}>
              Скопировать ссылку
            </button>
            <button type="button" className="btn-ghost" onClick={downloadQr}>
              Скачать QR (PNG)
            </button>
          </div>
          <div className="btn-row">
            <button type="button" className="btn-ghost" onClick={() => void copy(screenUrl, "Ссылка экрана")}>
              Ссылка экрана зала
            </button>
            <button type="button" className="btn-ghost warn" onClick={() => void copy(hostUrl, "Ссылка ведущего")}>
              Ссылка ведущего
            </button>
          </div>
          <p className="small muted">
            Ссылку ведущего не показывайте гостям — она даёт управление ёлкой. Отправьте её себе в Telegram, чтобы открыть с другого устройства.
          </p>
        </section>

        <section className="panel">
          <h2>Шоу</h2>
          <div className="actions">
            {ACTIONS.map((a) => (
              <button key={a.kind} type="button" className={`action action-${a.kind}`} disabled={busy !== null} onClick={() => void fire(a.kind)}>
                <b>{busy === a.kind ? "…" : a.label}</b>
                <span>{a.hint}</span>
              </button>
            ))}
            <button type="button" className="action" disabled={busy !== null} onClick={() => void fire("close")}>
              <b>Закрыть победителя</b>
              <span>убрать карточку розыгрыша</span>
            </button>
          </div>
          {winner ? (
            <p className="winner-note">
              Последний победитель: <b>{winner}</b>
            </p>
          ) : null}
          <p className="small muted">Ёлка сейчас: {tree.settings.lit ? "горит" : "погашена"}</p>
        </section>

        <section className="panel span2">
          <div className="panel-head">
            <h2>Оформление</h2>
            <span className={`save save-${saveState}`}>
              {saveState === "saving"
                ? "Сохраняем…"
                : saveState === "saved"
                  ? "✓ Сохранено — экран обновится за 2 сек"
                  : saveState === "error"
                    ? "Не сохранилось"
                    : ""}
            </span>
          </div>
          <div className="design">
            <div className="design-form">
              <label className="field">
                <span>Заголовок на экране</span>
                <input className="input" value={draft.title} maxLength={MAX_TITLE} onChange={(e) => update({ title: e.target.value })} />
              </label>
              <label className="field">
                <span>Подзаголовок</span>
                <input className="input" value={draft.subtitle} maxLength={80} onChange={(e) => update({ subtitle: e.target.value })} />
              </label>
              <label className="field">
                <span>Надпись на звезде (до 8 знаков)</span>
                <input className="input" value={draft.star} maxLength={8} onChange={(e) => update({ star: e.target.value })} />
              </label>

              <Choice label="Свет ёлки" value={draft.style} options={TREE_STYLES} names={STYLE_LABEL} onPick={(v) => update({ style: v })} />
              <Choice label="Фон" value={draft.bg} options={BACKGROUNDS} names={BG_LABEL} onPick={(v) => update({ bg: v })} />
              <Choice label="Форма гостя" value={draft.ornament} options={ORNAMENTS} names={ORN_LABEL} onPick={(v) => update({ ornament: v })} />
              <Choice label="QR на экране" value={draft.qr} options={QR_MODES} names={QR_LABEL} onPick={(v) => update({ qr: v })} />
              <Choice
                label="Фото с одного телефона"
                value={String(draft.perDevice)}
                options={["1", "2", "3", "5", "10"] as const}
                names={{ "1": "1", "2": "2", "3": "3", "5": "5", "10": "10" }}
                onPick={(v) => update({ perDevice: Number(v) })}
              />

              <div className="toggles">
                {TOGGLES.map((t) => (
                  <label key={t.key} className="toggle">
                    <input type="checkbox" checked={Boolean(draft[t.key])} onChange={(e) => update({ [t.key]: e.target.checked } as Partial<Settings>)} />
                    <span className="switch" />
                    <span className="toggle-text">
                      <b>{t.label}</b>
                      <small>{t.hint}</small>
                    </span>
                  </label>
                ))}
              </div>
            </div>
            <div className={`design-preview bg-${draft.bg}`}>
              <div className="bg-layer" aria-hidden />
              <LiveTree settings={draft} photos={tree.photos} small />
              <span className="preview-label">Предпросмотр</span>
            </div>
          </div>
        </section>

        <section className="panel span2">
          <div className="panel-head">
            <h2>Фото на ёлке · {tree.count}</h2>
            {tree.count ? (
              <button
                type="button"
                className={armed === "clear" ? "btn-ghost danger armed" : "btn-ghost danger"}
                onClick={() => twoTap("clear", () => void clearAll())}
              >
                {armed === "clear" ? "Точно удалить ВСЕ фото?" : "Очистить ёлку"}
              </button>
            ) : null}
          </div>
          {photos.length === 0 ? (
            <p className="muted">Пока пусто. Покажите гостям QR — фото появятся здесь и на экране.</p>
          ) : (
            <div className="photo-grid">
              {photos.map((p) => (
                <div key={p.id} className="photo-cell">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.src} alt="" loading="lazy" style={{ borderColor: FRAME_COLORS[p.frame]?.ring }} />
                  <div className="photo-meta">
                    <b>{p.name}</b>
                    {p.video ? <small>видео</small> : null}
                    {p.wish ? <small>{p.wish}</small> : null}
                  </div>
                  <button type="button" className={armed === p.id ? "mini-del armed" : "mini-del"} onClick={() => twoTap(p.id, () => void delPhoto(p.id))}>
                    {armed === p.id ? "Точно?" : "Убрать"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <footer className="host-foot">
        Горячие клавиши на экране зала: <b>F</b> — весь экран, <b>Esc</b> — закрыть победителя. Если экран открыт на этом же ноутбуке, при движении мыши внизу
        появятся кнопки «Зажечь», «Розыгрыш», «Салют».
      </footer>
      {toast ? <div className="toast">{toast}</div> : null}
      {fsHint ? <FsHint /> : null}
    </main>
  );
}

function Choice<T extends string>({
  label,
  value,
  options,
  names,
  onPick,
}: {
  label: string;
  value: T;
  options: readonly T[];
  names: Record<T, string>;
  onPick: (v: T) => void;
}) {
  return (
    <div className="field">
      <span>{label}</span>
      <div className="chips">
        {options.map((o) => (
          <button key={o} type="button" className={o === value ? "chip on" : "chip"} onClick={() => onPick(o)}>
            {names[o]}
          </button>
        ))}
      </div>
    </div>
  );
}
