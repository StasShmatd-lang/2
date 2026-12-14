"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import type { PublicPhoto, TreeState } from "@/lib/types";

export type LiveTree = Omit<TreeState, "photos"> & { photos: PublicPhoto[] };

/**
 * Polls the tree. Vercel has no WebSockets for us (lesson: Socket.IO was removed
 * from «Голосование»), so short polling with a revision number: when nothing
 * changed the server answers with a few hundred bytes.
 */
export function useTree(id: string, intervalMs = 1500) {
  const [tree, setTree] = useState<LiveTree | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const rev = useRef(0);
  const photos = useRef<PublicPhoto[]>([]);
  const busy = useRef(false);
  const fails = useRef(0);

  const refresh = useCallback(async () => {
    if (!id || busy.current) return;
    busy.current = true;
    try {
      const s = await api<TreeState>(`/api/trees/${encodeURIComponent(id)}?rev=${rev.current}`, { timeoutMs: 10_000 });
      if (s.photos) photos.current = s.photos;
      rev.current = s.rev;
      const { photos: _ignored, ...rest } = s;
      void _ignored;
      setTree({ ...rest, photos: photos.current });
      setError(null);
      fails.current = 0;
      setOffline(false);
    } catch (e) {
      fails.current += 1;
      const msg = e instanceof Error ? e.message : "Ошибка связи";
      if (/не найдена|База данных/.test(msg)) setError(msg);
      if (fails.current >= 3) setOffline(true);
    } finally {
      busy.current = false;
    }
  }, [id]);

  /** Force the next poll to re-download the photo list. */
  const reload = useCallback(() => {
    rev.current = 0;
    void refresh();
  }, [refresh]);

  useEffect(() => {
    void refresh();
    const t = window.setInterval(() => void refresh(), intervalMs);
    const onVis = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [refresh, intervalMs]);

  return { tree, error, offline, refresh, reload };
}
