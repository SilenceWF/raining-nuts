"use client";
import type { Entry } from "@/lib/client";
import type { Dict } from "@/game/i18n";
import Trophy from "./Trophy";
import SantaHat from "./SantaHat";

export type BoardState = "loading" | "ok" | "error";

export function Face({ e, cls, hat }: { e: Entry | null; cls?: string; hat?: boolean }) {
  const face = e?.avatar
    ? <img className={`av ${cls ?? ""}`} src={e.avatar} alt="" draggable={false} />
    : <span className={`av ${cls ?? ""}`}>{e ? e.nick.slice(0, 1).toUpperCase() : "?"}</span>;
  return hat && e ? <span className="avwrap">{face}<SantaHat /></span> : face;
}

export default function Leaderboard({ entries, total, state, myKey, t, onRetry, offlineNote, persistent = true }: {
  entries: Entry[]; total: number; state: BoardState; myKey?: string; t: Dict; onRetry?: () => void; offlineNote?: string; persistent?: boolean;
}) {
  const loading = state === "loading";
  const podium = [1, 0, 2] as const; // silver, GOLD, bronze – gold in the middle
  const rest = Array.from({ length: 7 }, (_, i) => entries[i + 3] ?? null);
  return (
    <div className="lb">
      <h3 className="display">🏆 {t.topPlayers} {total > 0 && <small>{total} {t.totalPlayers}</small>}</h3>

      <div className="podium">
        {podium.map((i) => {
          const e = loading ? null : entries[i] ?? null;
          const place = (i + 1) as 1 | 2 | 3;
          const me = !!e && !!myKey && e.key === myKey;
          return (
            <div key={i} className={`pod p${place} ${me ? "me" : ""} ${e ? "" : "vacant"} ${loading ? "skel" : ""}`}>
              {place === 1 && <div className="rays" />}
              <Trophy place={place} size={place === 1 ? 46 : 36} />
              <Face e={e} cls="pav" hat />
              <div className="pn">{e ? e.nick : "—"}</div>
              <div className="ps display">{e ? e.score : ""}</div>
              <div className="base"><b className="display">{place}</b></div>
            </div>
          );
        })}
      </div>

      <ol>
        {rest.map((e, i) => {
          const n = i + 4;
          if (loading) return <li key={i} className="skel"><span className="rk">{n}</span><span className="nm">&nbsp;</span></li>;
          if (!e) return <li key={i} className="empty"><span className="rk">{n}</span><span className="nm" style={{ opacity: 0.4 }}>—</span></li>;
          const me = !!myKey && e.key === myKey;
          return (
            <li key={e.key} className={me ? "me" : ""} style={{ animationDelay: `${i * 45}ms` }}>
              <span className="rk">{n}</span>
              <Face e={e} />
              <span className="nm">{e.nick}{me ? ` · ${t.you}` : ""}</span>
              <span className="sc">{e.score}</span>
            </li>
          );
        })}
      </ol>
      {state === "ok" && entries.length === 0 && <div className="note">{t.emptyBoard}</div>}
      {state === "error" && <div className="note">{offlineNote ?? t.offline}{onRetry && <button className="btn small ghost" onClick={onRetry}>{t.retry}</button>}</div>}
      {state === "ok" && !persistent && <div className="note warn">⚠ {t.storageWarn}</div>}
    </div>
  );
}
