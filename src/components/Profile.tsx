"use client";
import { useEffect, useRef, useState } from "react";
import { Dict, Lang } from "@/game/i18n";
import { Group, NICK_MAX } from "@/game/config";
import { AuthCode, loadImage, loginRemote, Profile, toAvatar } from "@/lib/client";
import Avatar from "./Avatar";
import { PinCard, pinDigits } from "./Pin";
import { TeamPicker } from "./Team";

export type SaveResult = { ok: true } | { ok: false; code: AuthCode };

export default function ProfileScreen({ initial, t, lang, locked, startSync, notice, onSave, onLogin, onPin, onBack, onClick }: {
  initial: Profile | null; t: Dict; lang: Lang; locked: boolean;
  /** open on the "I already play" tab (e.g. the saved PIN is missing or wrong) */
  startSync?: boolean; notice?: string;
  onSave: (p: Profile) => Promise<SaveResult>;
  /** logged in with nickname + PIN (`issued` = a PIN the server just created for an old profile) */
  onLogin: (p: Profile, issued?: string) => void;
  onPin: (pin: string) => void;
  onBack?: () => void; onClick: () => void;
}) {
  const [nick, setNick] = useState(initial?.nickname ?? "");
  const [avatar, setAvatar] = useState<string | null>(initial?.avatar ?? null);
  // new players get a random pre-selected team (they can tap the other one)
  const [group, setGroup] = useState<Group>(() => initial?.group ?? (Math.random() < 0.5 ? "nuts" : "fruits"));
  const [live, setLive] = useState(false);
  const [denied, setDenied] = useState(false);
  const [err, setErr] = useState("");
  const [flash, setFlash] = useState(0);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const file = useRef<HTMLInputElement>(null);
  // sync mode: an existing player picks up their profile on a new phone
  const [mode, setMode] = useState<"new" | "sync">(startSync ? "sync" : "new");
  const [syncNick, setSyncNick] = useState(startSync ? initial?.nickname ?? "" : "");
  const [syncPin, setSyncPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [syncErr, setSyncErr] = useState(notice ?? "");
  const [taken, setTaken] = useState(false);

  const stop = () => { stream.current?.getTracks().forEach((tr) => tr.stop()); stream.current = null; setLive(false); };
  useEffect(() => stop, []);

  const startCam = async () => {
    onClick(); setDenied(false);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 720 }, height: { ideal: 720 } }, audio: false });
      stream.current = s; setLive(true);
      requestAnimationFrame(() => { if (video.current) { video.current.srcObject = s; void video.current.play(); } });
    } catch { setDenied(true); }
  };
  const snap = () => {
    const v = video.current; if (!v || !v.videoWidth) return;
    onClick();
    setAvatar(toAvatar(v, v.videoWidth, v.videoHeight, true));
    setFlash((n) => n + 1); stop();
  };
  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; if (!f) return;
    const url = URL.createObjectURL(f);
    try { const img = await loadImage(url); setAvatar(toAvatar(img, img.naturalWidth, img.naturalHeight)); setDenied(false); setFlash((n) => n + 1); } finally { URL.revokeObjectURL(url); }
    e.target.value = "";
  };
  const save = async () => {
    const n = nick.replace(/\s+/g, " ").trim().slice(0, NICK_MAX);
    if (!n) { setErr(t.nickRequired); return; }
    stop(); onClick(); setBusy(true); setTaken(false);
    const r = await onSave({ nickname: n, avatar, group, pin: initial && initial.nickname.toLowerCase() === n.toLowerCase() ? initial.pin : undefined });
    setBusy(false);
    if (r.ok) return;
    if (r.code === "nickTaken" || r.code === "pin") { setErr(t.nickTaken); setTaken(true); }
    else if (r.code === "locked") setErr(t.pinLocked);
    else setErr(t.syncOffline);
  };

  const login = async () => {
    const n = syncNick.replace(/\s+/g, " ").trim().slice(0, NICK_MAX);
    if (!n) { setSyncErr(t.nickRequired); return; }
    onClick(); setBusy(true); setSyncErr("");
    const r = await loginRemote(n, syncPin);
    setBusy(false);
    if (!r.ok) { setSyncErr(r.code === "notFound" ? t.syncNotFound : r.code === "locked" ? t.pinLocked : r.code === "pin" ? t.pinWrong : t.syncOffline); return; }
    onLogin({ nickname: r.info.nick, avatar: r.info.avatar, group: r.info.group ?? undefined, pin: syncPin || r.pin }, r.pin);
  };
  const toLogin = () => { onClick(); stop(); setSyncNick(nick.replace(/\s+/g, " ").trim()); setSyncPin(""); setSyncErr(""); setMode("sync"); };
  const switchMode = (m: "new" | "sync") => { if (m === mode) return; onClick(); stop(); setMode(m); };

  return (
    <div className="screen profile">
      {onBack && <div className="topbar" style={{ width: "100%" }}><button className="btn ghost small" onClick={() => { stop(); onClick(); onBack(); }}>← {t.back}</button></div>}
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={mode === "new"} className={mode === "new" ? "on" : ""} onClick={() => switchMode("new")}>{t.newPlayer}</button>
        <button role="tab" aria-selected={mode === "sync"} className={mode === "sync" ? "on" : ""} onClick={() => switchMode("sync")}>{t.syncTab}</button>
      </div>
      {mode === "sync" ? (
        <div className="syncbox">
          <h2 className="display">{t.syncTitle}</h2>
          <p>{t.syncSub}</p>
          <div className="field">
            <label htmlFor="snick">{t.nickname}</label>
            <input id="snick" value={syncNick} maxLength={NICK_MAX} placeholder={t.nicknamePh} autoComplete="off" autoCapitalize="words"
              onChange={(e) => { setSyncNick(e.target.value); setSyncErr(""); }} onKeyDown={(e) => e.key === "Enter" && login()} />
          </div>
          <div className="field pinfield">
            <label htmlFor="spin">🔑 {t.pinLabel}</label>
            <input id="spin" className="pininput" inputMode="numeric" pattern="[0-9]*" autoComplete="off" placeholder="0000" value={syncPin}
              onChange={(e) => { setSyncPin(pinDigits(e.target.value)); setSyncErr(""); }} onKeyDown={(e) => e.key === "Enter" && login()} />
          </div>
          <div className="err">{syncErr}</div>
          <button className="btn gold big" disabled={busy} onClick={login}>{busy ? t.loading : t.syncBtn}</button>
        </div>
      ) : (<>
      <h2 className="display">{t.welcomeTitle}</h2>
      <p>{t.welcomeSub}</p>
      <div className="selfie">
        <div className="ring" />
        <div className="face">
          {live ? <video ref={video} playsInline muted /> : avatar ? <img src={avatar} alt="" key={flash} /> : <Avatar src={null} size={236} className="" />}
          {flash > 0 && <div className="flash" key={"f" + flash} />}
        </div>
      </div>
      <div className="row-btns">
        {live ? <button className="btn gold" onClick={snap}>📸 {t.snap}</button> : (
          <>
            <button className="btn green small" onClick={startCam}>📸 {avatar ? t.retake : t.takeSelfie}</button>
            <button className="btn ghost small" onClick={() => { onClick(); file.current?.click(); }}>🖼 {t.upload}</button>
          </>
        )}
        <input ref={file} type="file" accept="image/*" hidden onChange={onFile} />
      </div>
      {denied && <div className="err">{t.cameraDenied}</div>}
      <TeamPicker value={group} onChange={(g) => { onClick(); setGroup(g); }} locked={locked} t={t} lang={lang} />
      <div className="field">
        <label htmlFor="nick">{t.nickname}</label>
        <input id="nick" value={nick} maxLength={NICK_MAX} placeholder={t.nicknamePh} autoComplete="off" autoCapitalize="words"
          onChange={(e) => { setNick(e.target.value); setErr(""); setTaken(false); }} onKeyDown={(e) => e.key === "Enter" && save()} />
      </div>
      {initial?.pin && <PinCard nick={initial.nickname} pin={initial.pin} t={t} onChanged={onPin} onClick={onClick} />}
      <div className="err">{err}</div>
      {taken && <button className="btn green small" onClick={toLogin}>🔑 {t.nickTakenBtn}</button>}
      <button className="btn gold big" style={{ maxWidth: 360 }} disabled={busy} onClick={save}>{t.save}</button>
      </>)}
    </div>
  );
}
