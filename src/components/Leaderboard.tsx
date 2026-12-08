"use client";
import type { Entry } from "@/lib/client";
import type { Dict } from "@/game/i18n";

export type BoardState = "loading" | "ok" | "error";

export default function Leaderboard({ entries, total, state, myKey, t, onRetry, offlineNote }: {
  entries: Entry[]; total: number; state: BoardState; myKey?: string; t: Dict; onRetry?: () => void; offlineNote?: string;
}) {
  const rows = Array.from({ length: 10 }, (_, i) => entries[i] ?? null);
  return (
    <div className="lb">
      <h3 className="display">🏆 {t.topPlayers} {total > 0 && <small>{total} {t.totalPlayers}</small>}</h3>
      <ol>
        {rows.map((e, i) => {
          if (state === "loading") return <li key={i} className="skel"><span className="rk">{i + 1}</span><span className="nm">&nbsp;</span></li>;
          if (!e) return <li key={i} className="empty"><span className="rk">{i + 1}</span><span className="nm" style={{ opacity: 0.4 }}>—</span></li>;
          const me = !!myKey && e.key === myKey;
          return (
            <li key={e.key} className={me ? "me" : ""} style={{ animationDelay: `${i * 45}ms` }}>
              <span className="rk">{i + 1}</span>
              {e.avatar ? <img className="av" src={e.avatar} alt="" draggable={false} /> : <span className="av">{e.nick.slice(0, 1).toUpperCase()}</span>}
              <span className="nm">{e.nick}{me ? ` · ${t.you}` : ""}</span>
              <span className="sc">{e.score}</span>
            </li>
          );
        })}
      </ol>
      {state === "ok" && entries.length === 0 && <div className="note">{t.emptyBoard}</div>}
      {state === "error" && <div className="note">{offlineNote ?? t.offline}{onRetry && <button className="btn small ghost" onClick={onRetry}>{t.retry}</button>}</div>}
    </div>
  );
}
