"use client";
import { useEffect, useRef, useState } from "react";
import { Dict, Lang } from "@/game/i18n";
import { Group, NICK_MAX } from "@/game/config";
import { loadImage, lookupProfile, Profile, ProfileInfo, toAvatar } from "@/lib/client";
import Avatar from "./Avatar";
import { TeamBadge, TeamPicker } from "./Team";

export default function ProfileScreen({ initial, t, lang, locked, onSave, onBack, onClick }: { initial: Profile | null; t: Dict; lang: Lang; locked: boolean; onSave: (p: Profile) => void | Promise<void>; onBack?: () => void; onClick: () => void }) {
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
  const [mode, setMode] = useState<"new" | "sync">("new");
  const [syncNick, setSyncNick] = useState("");
  const [found, setFound] = useState<ProfileInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [syncErr, setSyncErr] = useState("");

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
  const save = () => {
    const n = nick.replace(/\s+/g, " ").trim().slice(0, NICK_MAX);
    if (!n) { setErr(t.nickRequired); return; }
    stop(); onClick(); void onSave({ nickname: n, avatar, group });
  };

  const search = async () => {
    const n = syncNick.replace(/\s+/g, " ").trim().slice(0, NICK_MAX);
    if (!n) { setSyncErr(t.nickRequired); return; }
    onClick(); setBusy(true); setSyncErr(""); setFound(null);
    try {
      const p = await lookupProfile(n);
      if (!p) setSyncErr(t.syncNotFound); else setFound(p);
    } catch { setSyncErr(t.syncOffline); }
    setBusy(false);
  };
  const continueAs = () => { if (!found) return; onClick(); void onSave({ nickname: found.nick, avatar: found.avatar, group: found.group ?? undefined }); };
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
              onChange={(e) => { setSyncNick(e.target.value); setSyncErr(""); setFound(null); }} onKeyDown={(e) => e.key === "Enter" && search()} />
          </div>
          {found && (
            <div className="found">
              <Avatar src={found.avatar} size={56} />
              <div style={{ minWidth: 0 }}>
                <div className="fn">{found.nick} <TeamBadge group={found.group} lang={lang} short /></div>
                <small>{t.syncFound}{found.best != null ? ` · ${t.syncBest}: ${found.best}${found.place ? ` · #${found.place}` : ""}` : ""}</small>
              </div>
            </div>
          )}
          <div className="err">{syncErr}</div>
          {found
            ? <button className="btn gold big" onClick={continueAs}>{t.syncBtn}</button>
            : <button className="btn green big" disabled={busy} onClick={search}>{busy ? t.loading : "🔎 " + t.syncTab}</button>}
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
          onChange={(e) => { setNick(e.target.value); setErr(""); }} onKeyDown={(e) => e.key === "Enter" && save()} />
      </div>
      <div className="err">{err}</div>
      <button className="btn gold big" style={{ maxWidth: 360 }} onClick={save}>{t.save}</button>
      </>)}
    </div>
  );
}
