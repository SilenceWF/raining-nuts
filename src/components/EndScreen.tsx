"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Dict, Lang } from "@/game/i18n";
import { AudioEngine } from "@/game/audio";
import type { RunResult } from "@/game/engine";
import { Boards, fetchBoard, keyOf, postScore, Profile, queuePending, ScoreRefused, SubmitResult } from "@/lib/client";
import { BoardsView, BoardState } from "./Leaderboard";
import { TeamBadge } from "./Team";
import Fireworks from "./Fireworks";
import { HomeIcon, ShareIcon } from "./Icons";
import { makeShareCard } from "@/lib/shareCard";

export default function EndScreen({ profile, result, t, lang, audio, onAgain, onHome, onSubmitted }: {
  profile: Profile; result: RunResult; t: Dict; lang: Lang; audio: AudioEngine; onAgain: () => void; onHome: () => void; onSubmitted?: () => void;
}) {
  const [res, setRes] = useState<SubmitResult | null>(null);
  const [boards, setBoards] = useState<Boards | null>(null);
  const [refused, setRefused] = useState<"notFinalist" | "noRuns" | "closed" | "invalid" | "auth" | null>(null);
  const [state, setState] = useState<BoardState>("loading");
  const [shown, setShown] = useState(0);
  const [queued, setQueued] = useState(false);
  const sent = useRef(false);
  const [toast, setToast] = useState("");
  const [sharing, setSharing] = useState(false);
  const note = (m: string) => { setToast(m); setTimeout(() => setToast(""), 3200); };

  const submit = useCallback(async () => {
    setState("loading");
    try {
      const r = await postScore(profile, result.score);
      setRes(r); setState("ok"); setQueued(false);
      if (r.personalBest && r.place <= 3) audio.pop();
      onSubmitted?.();
      void fetchBoard().then(setBoards).catch(() => null);
    } catch (e) {
      if (e instanceof ScoreRefused) { setRefused(e.reason); setState("ok"); onSubmitted?.(); void fetchBoard().then(setBoards).catch(() => null); return; }
      queuePending({ profile, score: result.score });
      setState("error"); setQueued(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile, result.score, audio]);

  useEffect(() => { if (sent.current) return; sent.current = true; void submit(); }, [submit]);

  // score count-up
  useEffect(() => {
    let raf = 0; const t0 = performance.now(), dur = Math.min(1600, 500 + result.score * 1.2);
    const loop = (now: number) => {
      const k = Math.min(1, (now - t0) / dur);
      setShown(Math.round(result.score * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [result.score]);

  const cardInput = useCallback(() => ({
    nickname: profile.nickname, avatar: profile.avatar, score: result.score, place: res?.place ?? null,
    caught: result.caught, goldens: result.goldens, bestStreak: result.bestStreak, lang: (t.langName === "EL" ? "el" : "en") as "el" | "en", url: window.location.origin + "/",
    group: res?.group ?? profile.group ?? null, final: res?.board === "final",
  }), [profile, result, res, t.langName]);
  useEffect(() => { (window as unknown as { __card?: unknown }).__card = () => makeShareCard(cardInput()); }, [cardInput]);

  const share = async () => {
    if (sharing) return;
    audio.click(); setSharing(true);
    try {
      const inp = cardInput();
      const blob = await makeShareCard(inp);
      const file = new File([blob], "dryfo-falling-nuts.png", { type: "image/png" });
      const text = t.shareText.replace("{score}", String(result.score)).replace("{place}", String(res?.place ?? "?")) + " " + inp.url;
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text, title: t.appTitle });
      else {
        const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000); note(t.cardSaved);
      }
    } catch (e) { if ((e as Error).name !== "AbortError") note(t.cardFailed); }
    setSharing(false);
  };

  const place = res?.place;
  const isFinal = res?.board === "final";
  const noMore = refused !== null || res?.runsLeft === 0 || res?.phase === "finished";
  const runsChip = res?.runsLeft == null ? "" : res.runsLeft === 0 ? t.noRunsMsg : res.runsLeft === 1 ? t.runLeft : t.runsLeft.replace("{n}", String(res.runsLeft));
  const refusedMsg = refused === "noRuns" ? t.noRunsMsg : refused === "notFinalist" ? t.notFinalistMsg : refused === "closed" ? t.closedMsg : refused === "auth" ? t.authMsg : refused ? t.offline : "";
  const great = !!res && (res.place <= 3 || res.personalBest);
  return (
    <>
      {toast && <div className="toast">{toast}</div>}
      <Fireworks rate={great ? 1.8 : 0.9} audio={audio} />
      <div className="end">
        <div className="top">
          <div className="lbl">{t.yourScore}</div>
          <div className="scoreRow">
            <div className="bigscore display">{shown}</div>
            <div className={`place ${place && place <= 3 ? "top3" : ""}`}>
              <small>{isFinal ? t.finalPlace : t.place}</small>
              <b>{place ? `#${place}` : "…"}</b>
            </div>
          </div>
          {res?.personalBest ? <span className="badge">{t.newBest}</span>
            : res ? <span className="chip">{t.notBest}: <b>{res.best}</b> · #{res.place}</span> : <span style={{ height: 30 }} />}
          {res && (
            <div className="stats">
              <TeamBadge group={res.group} lang={lang} />
              {res.groupPlace != null && <span className="chip">{t.teamPlace}: <b>#{res.groupPlace}</b></span>}
              {runsChip && <span className={`chip ${res.runsLeft === 0 ? "warnchip" : ""}`}>{runsChip}</span>}
            </div>
          )}
          {refusedMsg && <div className="blockmsg">{refusedMsg}</div>}
          <div className="stats">
            <span className="chip">{res?.group === "fruits" && res.board !== "final" ? "🍑" : "🥜"} {t.caught}: {result.caught}</span>
            {result.goldens > 0 && <span className="chip">⭐ {t.goldens}: {result.goldens}</span>}
            {result.coalsHit > 0 && <span className="chip">🔥 {t.coalsHit}: {result.coalsHit}</span>}
            {result.snowHit > 0 && <span className="chip">❄ {t.snowHit}: {result.snowHit}</span>}
            {result.bestStreak >= 3 && <span className="chip">✦ {t.bestCombo}: {result.bestStreak}</span>}
          </div>
          <div className="actions">
            <button className="btn big" style={{ fontSize: 28, padding: "12px 22px", width: "auto" }} disabled={noMore} onClick={onAgain}>{noMore ? "🔒" : "↻"} {t.playAgain}</button>
            <button className="btn green homebtn sharebtn" aria-label={t.share} disabled={sharing} onClick={share}><ShareIcon /></button>
            <button className="btn ghost homebtn" aria-label={t.home} onClick={onHome}><HomeIcon /></button>
          </div>
        </div>
        <div className="bottom">
          <BoardsView boards={boards} state={boards ? state : state === "error" ? "error" : "loading"} myKey={keyOf(profile.nickname)} t={t} lang={lang}
            onRetry={submit} offlineNote={queued ? t.savedLater : t.offline} />
        </div>
      </div>
    </>
  );
}
