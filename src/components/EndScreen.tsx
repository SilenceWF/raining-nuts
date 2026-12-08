"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Dict } from "@/game/i18n";
import { AudioEngine } from "@/game/audio";
import type { RunResult } from "@/game/engine";
import { Entry, keyOf, postScore, Profile, queuePending, SubmitResult } from "@/lib/client";
import Leaderboard, { BoardState } from "./Leaderboard";
import Fireworks from "./Fireworks";
import { HomeIcon, ShareIcon } from "./Icons";
import { makeShareCard } from "@/lib/shareCard";

export default function EndScreen({ profile, result, t, audio, onAgain, onHome }: {
  profile: Profile; result: RunResult; t: Dict; audio: AudioEngine; onAgain: () => void; onHome: () => void;
}) {
  const [res, setRes] = useState<SubmitResult | null>(null);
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
    } catch {
      queuePending({ profile, score: result.score });
      setState("error"); setQueued(true);
    }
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

  const top: Entry[] = res?.top ?? [];
  const place = res?.place;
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
              <small>{t.place}</small>
              <b>{place ? `#${place}` : "…"}</b>
            </div>
          </div>
          {res?.personalBest ? <span className="badge">{t.newBest}</span>
            : res ? <span className="chip">{t.notBest}: <b>{res.best}</b> · #{res.place}</span> : <span style={{ height: 30 }} />}
          <div className="stats">
            <span className="chip">🥜 {t.caught}: {result.caught}</span>
            {result.goldens > 0 && <span className="chip">⭐ {t.goldens}: {result.goldens}</span>}
            {result.coalsHit > 0 && <span className="chip">🔥 {t.coalsHit}: {result.coalsHit}</span>}
            {result.snowHit > 0 && <span className="chip">❄ {t.snowHit}: {result.snowHit}</span>}
            {result.bestStreak >= 3 && <span className="chip">✦ {t.bestCombo}: {result.bestStreak}</span>}
          </div>
          <div className="actions">
            <button className="btn big" style={{ fontSize: 28, padding: "12px 22px", width: "auto" }} onClick={onAgain}>↻ {t.playAgain}</button>
            <button className="btn green homebtn sharebtn" aria-label={t.share} disabled={sharing} onClick={share}><ShareIcon /></button>
            <button className="btn ghost homebtn" aria-label={t.home} onClick={onHome}><HomeIcon /></button>
          </div>
        </div>
        <div className="bottom">
          <Leaderboard entries={top} total={res?.total ?? 0} state={state} myKey={keyOf(profile.nickname)} t={t}
            onRetry={submit} offlineNote={queued ? t.savedLater : t.offline} />
        </div>
      </div>
    </>
  );
}
