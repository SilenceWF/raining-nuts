"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Dict } from "@/game/i18n";
import { AudioEngine } from "@/game/audio";
import type { RunResult } from "@/game/engine";
import { Entry, keyOf, postScore, Profile, queuePending, SubmitResult } from "@/lib/client";
import Leaderboard, { BoardState } from "./Leaderboard";
import Fireworks from "./Fireworks";
import { HomeIcon } from "./Icons";

export default function EndScreen({ profile, result, t, audio, onAgain, onHome }: {
  profile: Profile; result: RunResult; t: Dict; audio: AudioEngine; onAgain: () => void; onHome: () => void;
}) {
  const [res, setRes] = useState<SubmitResult | null>(null);
  const [state, setState] = useState<BoardState>("loading");
  const [shown, setShown] = useState(0);
  const [queued, setQueued] = useState(false);
  const sent = useRef(false);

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

  const top: Entry[] = res?.top ?? [];
  const place = res?.place;
  const great = !!res && (res.place <= 3 || res.personalBest);
  return (
    <>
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
