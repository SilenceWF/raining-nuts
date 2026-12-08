"use client";
import { useEffect, useRef, useState } from "react";
import { Dict } from "@/game/i18n";
import { NICK_MAX } from "@/game/config";
import { loadImage, Profile, toAvatar } from "@/lib/client";
import Avatar from "./Avatar";

export default function ProfileScreen({ initial, t, onSave, onBack, onClick }: { initial: Profile | null; t: Dict; onSave: (p: Profile) => void; onBack?: () => void; onClick: () => void }) {
  const [nick, setNick] = useState(initial?.nickname ?? "");
  const [avatar, setAvatar] = useState<string | null>(initial?.avatar ?? null);
  const [live, setLive] = useState(false);
  const [denied, setDenied] = useState(false);
  const [err, setErr] = useState("");
  const [flash, setFlash] = useState(0);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const file = useRef<HTMLInputElement>(null);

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
    stop(); onClick(); onSave({ nickname: n, avatar });
  };

  return (
    <div className="screen profile">
      {onBack && <div className="topbar" style={{ width: "100%" }}><button className="btn ghost small" onClick={() => { stop(); onClick(); onBack(); }}>← {t.back}</button></div>}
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
        <input ref={file} type="file" accept="image/*" capture="user" hidden onChange={onFile} />
      </div>
      {denied && <div className="err">{t.cameraDenied}</div>}
      <div className="field">
        <label htmlFor="nick">{t.nickname}</label>
        <input id="nick" value={nick} maxLength={NICK_MAX} placeholder={t.nicknamePh} autoComplete="off" autoCapitalize="words"
          onChange={(e) => { setNick(e.target.value); setErr(""); }} onKeyDown={(e) => e.key === "Enter" && save()} />
      </div>
      <div className="err">{err}</div>
      <button className="btn gold big" style={{ maxWidth: 360 }} onClick={save}>{t.save}</button>
    </div>
  );
}
