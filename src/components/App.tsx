"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { getAudio } from "@/game/audio";
import { detectLang, Lang, tr } from "@/game/i18n";
import type { RunResult } from "@/game/engine";
import { fetchState, flushPending, loadProfile, Profile, saveProfile, saveProfileRemote, StateResponse } from "@/lib/client";
import { skinFor, TEAMS } from "@/game/teams";
import Modal from "./Modal";
import SnowBackdrop from "./SnowBackdrop";
import Home from "./Home";
import ProfileScreen from "./Profile";
import GameScreen from "./GameScreen";
import EndScreen from "./EndScreen";
import BoardScreen from "./BoardScreen";

type Screen = "home" | "profile" | "game" | "end" | "board";

export default function App() {
  const audio = useMemo(() => getAudio(), []);
  useEffect(() => { (window as unknown as { __audio?: unknown }).__audio = audio; }, [audio]);
  const [ready, setReady] = useState(false);
  const [screen, setScreen] = useState<Screen>("home");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [lang, setLang] = useState<Lang>("en");
  const [muted, setMuted] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);
  const [run, setRun] = useState(0);
  const [info, setInfo] = useState<StateResponse | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // the items for the run that is being played are fixed when it starts
  const [runSkin, setRunSkin] = useState<{ skin: ReturnType<typeof skinFor>; final: boolean }>({ skin: "mixed", final: false });

  useEffect(() => {
    const p = loadProfile();
    setProfile(p);
    if (!p) setScreen("profile");
    const l = (localStorage.getItem("nc.lang") as Lang | null) ?? detectLang();
    setLang(l === "el" ? "el" : "en");
    setMuted(audio.muted);
    setReady(true);
    void flushPending();
  }, [audio]);

  /** asks the server for the phase + this player's team / runs; adopts the server's team (e.g. a random one for old players) */
  const refresh = useCallback(async (p: Profile | null) => {
    const s = await fetchState(p?.nickname ?? null);
    if (!s) return null;
    setInfo(s);
    if (p) {
      let me = s.me;
      if (me && !me.registered && me.best === null) {
        // the server has never seen this player (e.g. data was reset): register the saved profile again
        const r = await saveProfileRemote(p);
        if (r.state) { me = r.state; setInfo({ ...s, me }); }
      }
      if (me?.group && me.group !== p.group) {
        const next = { ...p, group: me.group };
        const first = !p.group;
        saveProfile(next); setProfile(next);
        if (first && !localStorage.getItem("nc.teamSeen")) { try { localStorage.setItem("nc.teamSeen", "1"); } catch { /* ignore */ } setNotice(me.group); }
      }
    }
    return s;
  }, []);
  useEffect(() => { if (ready) void refresh(profile); }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  // keep the phase fresh while someone sits on the home screen
  useEffect(() => {
    if (screen !== "home") return;
    void refresh(profile);
    const id = setInterval(() => void refresh(profile), 15000);
    return () => clearInterval(id);
  }, [screen]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { document.documentElement.lang = lang; try { localStorage.setItem("nc.lang", lang); } catch { /* ignore */ } }, [lang]);

  // browsers only allow audio after a tap
  useEffect(() => {
    const f = () => { audio.unlock(); setUnlocked(true); };
    window.addEventListener("pointerdown", f); window.addEventListener("keydown", f);
    return () => { window.removeEventListener("pointerdown", f); window.removeEventListener("keydown", f); };
  }, [audio]);

  // theme music: menu tune on menu screens, game tune is started by the engine
  useEffect(() => {
    if (!unlocked || screen === "game") return;
    if (screen === "end") { const id = setTimeout(() => audio.play("menu"), 3400); return () => clearTimeout(id); }
    audio.play("menu");
  }, [screen, unlocked, audio]);

  const click = useCallback(() => audio.click(), [audio]);
  const startRun = () => {
    const phase = info?.phase;
    setRunSkin({ skin: skinFor(phase, profile?.group), final: phase === "final" });
    setRun((n) => n + 1); setScreen("game");
  };
  const toggleMute = () => { audio.unlock(); audio.setMuted(!muted); setMuted(!muted); };
  const t = tr(lang);

  if (!ready) return <div className="bg" />;

  const topbar = (
    <div className="topbar" style={{ position: "fixed", top: "calc(env(safe-area-inset-top) + 10px)", right: 14, zIndex: 5, gap: 8 }}>
      <button className="iconbtn" aria-label={t.sound} onClick={toggleMute}>{muted ? "🔇" : "🔊"}</button>
      <button className="iconbtn" aria-label="language" onClick={() => { click(); setLang(lang === "en" ? "el" : "en"); }}>{lang === "en" ? "EL" : "EN"}</button>
    </div>
  );

  return (
    <>
      <div className="bg" />
      {screen !== "game" && <SnowBackdrop />}
      {(screen === "home" || screen === "profile") && topbar}
      {screen === "home" && profile && (
        <div className="app">
          <Home profile={profile} t={t} lang={lang} info={info}
            onPlay={() => { click(); startRun(); }}
            onBoard={() => { click(); setScreen("board"); }}
            onProfile={() => { click(); setScreen("profile"); }} />
        </div>
      )}
      {screen === "profile" && (
        <div className="app">
          <ProfileScreen initial={profile} t={t} lang={lang} onClick={click}
            locked={!!profile?.group && !!info && info.phase !== "open"}
            onBack={profile ? () => setScreen("home") : undefined}
            onSave={async (p) => {
              // the server is the source of truth for the team (it can refuse a change once the competition started)
              const r = await saveProfileRemote(p);
              const group = r.state?.group ?? (r.locked ? profile?.group : p.group) ?? p.group;
              const next = { ...p, group };
              saveProfile(next); setProfile(next); setScreen("home");
              void refresh(next);
            }} />
        </div>
      )}
      {screen === "board" && profile && <div className="app"><BoardScreen profile={profile} t={t} lang={lang} onBack={() => { click(); setScreen("home"); }} /></div>}
      {screen === "game" && profile && (
        <GameScreen key={run} profile={profile} lang={lang} audio={audio} skin={runSkin.skin} final={runSkin.final} onEnd={(r) => { setResult(r); setScreen("end"); }} />
      )}
      {screen === "end" && profile && result && (
        <EndScreen key={run} profile={profile} result={result} t={t} lang={lang} audio={audio}
          onAgain={() => { click(); startRun(); }}
          onSubmitted={() => void refresh(profile)}
          onHome={() => { click(); setScreen("home"); }} />
      )}
      {notice && (
        <Modal onClose={() => setNotice(null)} label={t.teamYours}>
          <div style={{ fontSize: 64 }}>{TEAMS[notice as "nuts" | "fruits"].emoji}</div>
          <div className="display" style={{ fontSize: 30, color: "var(--gold)", textAlign: "center" }}>{TEAMS[notice as "nuts" | "fruits"].name[lang]}</div>
          <p style={{ textAlign: "center", margin: 0 }}>{t.teamAssigned.replace("{team}", TEAMS[notice as "nuts" | "fruits"].name[lang])}</p>
          <button className="btn gold small" onClick={() => setNotice(null)}>{t.gotIt}</button>
        </Modal>
      )}
    </>
  );
}
