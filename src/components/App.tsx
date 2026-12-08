"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { getAudio } from "@/game/audio";
import { detectLang, Lang, tr } from "@/game/i18n";
import type { RunResult } from "@/game/engine";
import { flushPending, loadProfile, Profile, saveProfile } from "@/lib/client";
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
          <Home profile={profile} t={t} lang={lang}
            onPlay={() => { click(); setRun((n) => n + 1); setScreen("game"); }}
            onBoard={() => { click(); setScreen("board"); }}
            onProfile={() => { click(); setScreen("profile"); }} />
        </div>
      )}
      {screen === "profile" && (
        <div className="app">
          <ProfileScreen initial={profile} t={t} onClick={click}
            onBack={profile ? () => setScreen("home") : undefined}
            onSave={(p) => { saveProfile(p); setProfile(p); setScreen("home"); }} />
        </div>
      )}
      {screen === "board" && profile && <div className="app"><BoardScreen profile={profile} t={t} onBack={() => { click(); setScreen("home"); }} /></div>}
      {screen === "game" && profile && (
        <GameScreen key={run} profile={profile} lang={lang} audio={audio} onEnd={(r) => { setResult(r); setScreen("end"); }} />
      )}
      {screen === "end" && profile && result && (
        <EndScreen key={run} profile={profile} result={result} t={t} audio={audio}
          onAgain={() => { click(); setRun((n) => n + 1); setScreen("game"); }}
          onHome={() => { click(); setScreen("home"); }} />
      )}
    </>
  );
}
