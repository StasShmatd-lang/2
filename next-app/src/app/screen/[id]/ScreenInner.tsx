"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { HallScreen } from "@/components/HallScreen";
import { useTree } from "@/hooks/useTree";
import { api, hostTokenFor } from "@/lib/client";
import type { FxKind } from "@/lib/types";

export function ScreenInner() {
  const { id } = useParams<{ id: string }>();
  const { tree, error, offline } = useTree(id, 1500);
  const [hostToken, setHostToken] = useState("");
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
    setHostToken(hostTokenFor(id));
  }, [id]);

  const sendFx = useCallback(
    async (kind: FxKind) => {
      await api(`/api/trees/${id}/fx`, { body: { kind }, token: hostToken });
    },
    [id, hostToken],
  );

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

  return (
    <HallScreen
      tree={tree}
      offline={offline}
      joinUrl={origin ? `${origin}/join/${id}` : ""}
      hostFx={hostToken ? sendFx : undefined}
      hostLink={hostToken ? `/host/${id}` : undefined}
    />
  );
}
