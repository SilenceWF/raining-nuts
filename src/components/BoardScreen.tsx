"use client";
import { useCallback, useEffect, useState } from "react";
import { Dict, Lang } from "@/game/i18n";
import { Boards, fetchBoard, keyOf, Profile } from "@/lib/client";
import { BoardsView, BoardState } from "./Leaderboard";

export default function BoardScreen({ profile, t, lang, onBack }: { profile: Profile; t: Dict; lang: Lang; onBack: () => void }) {
  const [boards, setBoards] = useState<Boards | null>(null);
  const [state, setState] = useState<BoardState>("loading");
  const load = useCallback(async () => {
    try { setBoards(await fetchBoard()); setState("ok"); } catch { setState((s) => (s === "ok" ? s : "error")); }
  }, []);
  useEffect(() => { void load(); const id = setInterval(load, 8000); return () => clearInterval(id); }, [load]);
  return (
    <div className="screen">
      <div className="topbar"><button className="btn ghost small" onClick={onBack}>← {t.back}</button></div>
      <div className="fullboard" style={{ marginTop: 10 }}>
        <BoardsView boards={boards} state={state} myKey={keyOf(profile.nickname)} t={t} lang={lang} onRetry={load} />
      </div>
    </div>
  );
}
