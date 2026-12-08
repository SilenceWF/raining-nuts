"use client";
import { useCallback, useEffect, useState } from "react";
import { Dict } from "@/game/i18n";
import { Entry, fetchBoard, keyOf, Profile } from "@/lib/client";
import Leaderboard, { BoardState } from "./Leaderboard";

export default function BoardScreen({ profile, t, onBack }: { profile: Profile; t: Dict; onBack: () => void }) {
  const [top, setTop] = useState<Entry[]>([]);
  const [total, setTotal] = useState(0);
  const [persistent, setPersistent] = useState(true);
  const [state, setState] = useState<BoardState>("loading");
  const load = useCallback(async () => {
    try { const d = await fetchBoard(); setTop(d.top); setTotal(d.total); setPersistent(d.persistent !== false); setState("ok"); } catch { setState((s) => (s === "ok" ? s : "error")); }
  }, []);
  useEffect(() => { void load(); const id = setInterval(load, 8000); return () => clearInterval(id); }, [load]);
  return (
    <div className="screen">
      <div className="topbar"><button className="btn ghost small" onClick={onBack}>← {t.back}</button></div>
      <div className="fullboard" style={{ marginTop: 10 }}>
        <Leaderboard entries={top} total={total} state={state} myKey={keyOf(profile.nickname)} t={t} persistent={persistent} onRetry={load} />
      </div>
    </div>
  );
}
