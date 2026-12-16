"use client";
import type { Boards, Entry } from "@/lib/client";
import type { Dict, Lang } from "@/game/i18n";
import { GROUPS, Group } from "@/game/config";
import { TEAMS } from "@/game/teams";
import Trophy from "./Trophy";
import SantaHat from "./SantaHat";
import { TeamDot } from "./Team";

export type BoardState = "loading" | "ok" | "error";

export function Face({ e, cls, hat }: { e: Entry | null; cls?: string; hat?: boolean }) {
  const face = e?.avatar
    ? <img className={`av ${cls ?? ""}`} src={e.avatar} alt="" draggable={false} />
    : <span className={`av ${cls ?? ""}`}>{e ? e.nick.slice(0, 1).toUpperCase() : "?"}</span>;
  return hat && e ? <span className="avwrap">{face}<SantaHat /></span> : face;
}

export default function Leaderboard({ entries, total, state, myKey, t, onRetry, offlineNote, persistent = true, max = 10, title, showTeams = true }: {
  entries: Entry[]; total: number; state: BoardState; myKey?: string; t: Dict; onRetry?: () => void; offlineNote?: string; persistent?: boolean;
  /** how many places the list shows (10 normally, 20 for the final) */
  max?: number; title?: string; showTeams?: boolean;
}) {
  const loading = state === "loading";
  const podium = [1, 0, 2] as const; // silver, GOLD, bronze – gold in the middle
  const rest = Array.from({ length: max - 3 }, (_, i) => entries[i + 3] ?? null);
  return (
    <div className={`lb ${max > 10 ? "big" : ""}`}>
      <h3 className="display">🏆 {title ?? t.topPlayers} {total > 0 && <small>{total} {t.totalPlayers}</small>}</h3>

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
              <div className="pn">{e ? e.nick : "—"} {showTeams && <TeamDot group={e?.group} />}</div>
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
              <span className="nm">{e.nick}{me ? ` · ${t.you}` : ""} {showTeams && <TeamDot group={e.group} />}</span>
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

/** one team's top-10 list */
export function TeamList({ group, board, myKey, finalists, pendingKeys, sumLabel, t, lang }: {
  group: Group; board: { top: Entry[]; total: number; sum: number } | null; myKey?: string; finalists?: Set<string>;
  /** finalists that haven't played yet (shown dimmed with "–") */
  pendingKeys?: Set<string>; sumLabel?: string; t: Dict; lang: Lang;
}) {
  const m = TEAMS[group];
  const rows = board?.top ?? [];
  return (
    <section className={`teamlist t-${group}`}>
      <h4 className="display"><span className="te">{m.emoji}</span> {m.name[lang]}</h4>
      <div className="tsum"><b className="display">{board?.sum ?? 0}</b><small>{sumLabel ?? `${t.teamTotal} · ${board?.total ?? 0} ${t.totalPlayers}`}</small></div>
      <ol>
        {Array.from({ length: Math.max(3, rows.length) }, (_, i) => rows[i] ?? null).map((e, i) => {
          if (!e) return <li key={i} className="empty"><span className="rk">{i + 1}</span><span className="nm" style={{ opacity: 0.4 }}>—</span></li>;
          const me = !!myKey && e.key === myKey;
          const wait = !!pendingKeys?.has(e.key);
          return (
            <li key={e.key} className={`${me ? "me" : ""} ${!wait && i < 3 ? "top" + (i + 1) : ""} ${wait ? "wait" : ""}`}>
              <span className="rk">{wait ? "·" : i + 1}</span>
              <Face e={e} cls="mini" />
              <span className="nm">{e.nick}{finalists?.has(e.key) ? " ⭐" : ""}</span>
              <span className="sc">{wait ? "–" : e.score}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Everything the leaderboard screens show: overall (or final) board on top, then the two team lists. */
export function BoardsView({ boards, state, myKey, t, lang, onRetry, offlineNote }: {
  boards: Boards | null; state: BoardState; myKey?: string; t: Dict; lang: Lang; onRetry?: () => void; offlineNote?: string;
}) {
  const fin = boards?.final ?? null;
  const finalists = fin ? new Set([...fin.top, ...fin.pending].map((e) => e.key)) : undefined;
  const s: BoardState = boards ? "ok" : state;
  return (
    <>
      {fin ? (
        <Leaderboard entries={fin.top} total={fin.top.length + fin.pending.length} state={s} myKey={myKey} t={t} title={t.finalBoard} max={Math.max(10, (boards!.perGroup) * 2)}
          onRetry={onRetry} offlineNote={offlineNote} persistent={boards?.persistent !== false} />
      ) : (
        <Leaderboard entries={boards?.top ?? []} total={boards?.total ?? 0} state={s} myKey={myKey} t={t}
          onRetry={onRetry} offlineNote={offlineNote} persistent={boards?.persistent !== false} />
      )}
      {fin && fin.pending.length > 0 && (
        <div className="pending"><b>⏳ {t.waiting}:</b> {fin.pending.map((e) => e.nick).join(", ")}</div>
      )}
      {boards && (
        <>
          {fin && <h3 className="display part1">{t.part1}</h3>}
          <div className="teamlists">
            {GROUPS.map((g) => <TeamList key={g} group={g} board={boards.groups[g]} myKey={myKey} finalists={finalists} t={t} lang={lang} />)}
          </div>
        </>
      )}
    </>
  );
}
