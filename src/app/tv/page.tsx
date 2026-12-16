"use client";
import { useCallback, useEffect, useState } from "react";
import { GROUPS, Group } from "@/game/config";
import { detectLang, Lang, tr } from "@/game/i18n";
import { TEAMS } from "@/game/teams";
import { Boards, Entry, fetchBoard, fetchPrize, PrizeSetting } from "@/lib/client";
import SnowBackdrop from "@/components/SnowBackdrop";
import Fireworks from "@/components/Fireworks";
import QrCode, { prettyUrl } from "@/components/QrCode";
import Leaderboard, { BoardState, Face, TeamList } from "@/components/Leaderboard";
import { TeamBadge } from "@/components/Team";
import Trophy from "@/components/Trophy";

/**
 * Venue-screen page: open https://<your-domain>/tv on the TV / projector. It follows the competition by itself:
 *  • warm-up / part 1  → Team Nuts | overall top 10 | Team Fruits
 *  • the final         → the 10 + 10 finalists live (team columns) with the final podium in the middle
 *  • finished          → the winners screen (final top 3)
 * Refreshes itself – nobody has to touch it. The prize line (when switched on in /admin) is always shown.
 */
export default function TvPage() {
  const [lang, setLang] = useState<Lang>("en");
  const [boards, setBoards] = useState<Boards | null>(null);
  const [state, setState] = useState<BoardState>("loading");
  const [prize, setPrize] = useState<PrizeSetting | null>(null);
  const [url, setUrl] = useState("");
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    setUrl(window.location.origin + "/");
    const l = (localStorage.getItem("nc.lang") as Lang | null) ?? detectLang();
    setLang(l === "el" ? "el" : "en");
  }, []);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  const load = useCallback(async () => {
    try { setBoards(await fetchBoard()); setState("ok"); } catch { setState((s) => (s === "ok" ? s : "error")); }
  }, []);
  useEffect(() => { void load(); const id = setInterval(load, 5000); return () => clearInterval(id); }, [load]);
  useEffect(() => { const f = () => fetchPrize().then(setPrize); void f(); const id = setInterval(f, 30000); return () => clearInterval(id); }, []);

  // scale the (phone-sized) widgets up to fill any screen: the layout is designed for 1200 × 790
  useEffect(() => {
    const f = () => setZoom(Math.max(0.5, Math.min(innerHeight / 790, innerWidth / 1200, 2.6)));
    f(); addEventListener("resize", f); return () => removeEventListener("resize", f);
  }, []);

  const t = tr(lang);
  const phase = boards?.phase ?? "open";
  const fin = boards?.final ?? null;
  const prizeText = prize?.enabled ? (lang === "el" ? prize.el : prize.en) : "";
  const phaseText = phase === "final" ? t.tvFinalLive : phase === "finished" ? t.phaseDone : phase === "qualifying" ? t.tvQualifying : t.phaseOpen;

  // final: each team's finalists, best final score first, the ones who haven't played yet at the bottom
  const finalTeam = (g: Group) => {
    const scored = (fin?.top ?? []).filter((e) => e.group === g);
    const pend = (fin?.pending ?? []).filter((e) => e.group === g);
    return {
      board: { top: [...scored, ...pend], total: scored.length + pend.length, sum: scored.reduce((a, e) => a + e.score, 0) },
      pending: new Set(pend.map((e) => e.key)),
    };
  };

  return (
    <>
      <div className="bg" />
      <SnowBackdrop />
      <Fireworks rate={phase === "finished" ? 2.2 : phase === "final" ? 1.1 : 0.6} />
      <button className="iconbtn noprint" style={{ position: "fixed", top: 12, right: 14, zIndex: 6 }} aria-label="language"
        onClick={() => { const n = lang === "en" ? "el" : "en"; setLang(n); try { localStorage.setItem("nc.lang", n); } catch { /* ignore */ } }}>
        {lang === "en" ? "EL" : "EN"}
      </button>
      <main className="tv" style={{ ["--z" as string]: zoom }}>
        <div className="tvqr">
          <QrCode url={url} />
          <div>
            <div className="scan display">{t.scanToPlay}</div>
            <div className="qrurl">{prettyUrl(url)}</div>
          </div>
        </div>
        <header>
          <div className="tag">{t.partyTag}</div>
          <h1 className="title display">{t.appTitle}</h1>
          <div className={`tvphase ph-${phase}`}>{phaseText}</div>
          {prizeText && <div className="prize tvprize"><span className="gift">🎁</span><b>{prizeText}</b></div>}
        </header>

        {phase === "finished" && fin ? (
          <Winners top={fin.top} boards={boards!} t={t} lang={lang} />
        ) : (
          <div className="tv3">
            {GROUPS.slice(0, 1).map((g) => (
              <div className="tvcol" key={g}>
                {phase === "final"
                  ? <TeamList group={g} board={finalTeam(g).board} pendingKeys={finalTeam(g).pending} sumLabel={t.finalTotal} t={t} lang={lang} />
                  : <TeamList group={g} board={boards?.groups[g] ?? null} t={t} lang={lang} />}
              </div>
            ))}
            <div className="tvmid">
              {phase === "final" && fin
                ? <Leaderboard entries={fin.top} total={fin.top.length + fin.pending.length} state={state} t={t} title={t.finalBoard} onRetry={load} />
                : <Leaderboard entries={boards?.top ?? []} total={boards?.total ?? 0} state={state} t={t} title={t.overall} onRetry={load} />}
            </div>
            {GROUPS.slice(1).map((g) => (
              <div className="tvcol" key={g}>
                {phase === "final"
                  ? <TeamList group={g} board={finalTeam(g).board} pendingKeys={finalTeam(g).pending} sumLabel={t.finalTotal} t={t} lang={lang} />
                  : <TeamList group={g} board={boards?.groups[g] ?? null} t={t} lang={lang} />}
              </div>
            ))}
          </div>
        )}
      </main>
    </>
  );
}

function Winners({ top, boards, t, lang }: { top: Entry[]; boards: Boards; t: ReturnType<typeof tr>; lang: Lang }) {
  const order = [1, 0, 2] as const; // silver · GOLD · bronze
  const sums = GROUPS.map((g) => ({ g, sum: (boards.final?.top ?? []).filter((e) => e.group === g).reduce((a, e) => a + e.score, 0) }));
  const best = sums[0].sum === sums[1].sum ? null : sums[0].sum > sums[1].sum ? sums[0].g : sums[1].g;
  return (
    <div className="winners">
      <h2 className="display">{t.tvWinners}</h2>
      <div className="wpod">
        {order.map((i) => {
          const e = top[i] ?? null, place = (i + 1) as 1 | 2 | 3;
          return (
            <div key={i} className={`wcard w${place} ${e ? "" : "vacant"}`}>
              <div className="wrank display">{place}</div>
              <Trophy place={place} size={100} />
              <Face e={e} cls="wav" hat />
              <div className="wn">{e ? e.nick : "—"}</div>
              {e && <TeamBadge group={e.group} lang={lang} />}
              <div className="ws display">{e ? e.score : ""}</div>
              {place === 1 && e && <div className="wchamp display">{t.champion}</div>}
            </div>
          );
        })}
      </div>
      <div className="wteams">
        {sums.map(({ g, sum }) => (
          <div key={g} className={`wteam t-${g} ${best === g ? "best" : ""}`}>
            <span className="te">{TEAMS[g].emoji}</span><b>{TEAMS[g].name[lang]}</b><i className="display">{sum}</i>
          </div>
        ))}
      </div>
    </div>
  );
}
