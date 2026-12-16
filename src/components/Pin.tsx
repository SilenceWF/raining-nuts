"use client";
import { useState } from "react";
import type { Dict } from "@/game/i18n";
import { AuthCode, changePinRemote } from "@/lib/client";
import Modal from "./Modal";

/** keeps the last 4 digits, so pasting "Leon#4821" into a PIN field just works */
export const pinDigits = (v: string) => v.replace(/\D/g, "").slice(-4);

async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* fall back below */ }
  try {
    const ta = document.createElement("textarea");
    ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select(); const ok = document.execCommand("copy"); ta.remove();
    return ok;
  } catch { return false; }
}

const errText = (c: AuthCode, t: Dict) => (c === "locked" ? t.pinLocked : c === "pin" ? t.pinWrong : t.syncOffline);

function CopyBtn({ nick, pin, t, onClick }: { nick: string; pin: string; t: Dict; onClick: () => void }) {
  const [done, setDone] = useState(false);
  return (
    <button className="btn ghost small" onClick={async () => { onClick(); if (await copyText(`${nick}#${pin}`)) { setDone(true); setTimeout(() => setDone(false), 1800); } }}>
      {done ? t.pinCopied : "📋 " + t.pinCopy}
    </button>
  );
}

/** "Save your PIN!" – shown right after a PIN is issued (new player, old profile claimed, re-roll). */
export function PinModal({ nick, pin, t, onClose, onClick }: { nick: string; pin: string; t: Dict; onClose: () => void; onClick: () => void }) {
  return (
    <Modal onClose={onClose} label={t.pinSaveTitle}>
      <div style={{ fontSize: 54 }}>🔑</div>
      <div className="display" style={{ fontSize: 28, color: "var(--gold)", textAlign: "center" }}>{t.pinSaveTitle}</div>
      <div className="pinbig" aria-label="PIN"><small>{nick}</small><b>#{pin}</b></div>
      <p style={{ textAlign: "center", margin: 0 }}>{t.pinSaveSub}</p>
      <p className="pinhint">📸 {t.pinHint}</p>
      <div className="row-btns">
        <CopyBtn nick={nick} pin={pin} t={t} onClick={onClick} />
        <button className="btn gold small" onClick={() => { onClick(); onClose(); }}>{t.gotIt}</button>
      </div>
    </Modal>
  );
}

/** Edit profile: show / copy the PIN, pick your own 4 digits, or roll a new random one. */
export function PinCard({ nick, pin, t, onChanged, onClick }: { nick: string; pin: string; t: Dict; onChanged: (pin: string) => void; onClick: () => void }) {
  const [show, setShow] = useState(false);
  const [edit, setEdit] = useState(false);
  const [val, setVal] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const change = async (next?: string) => {
    if (next !== undefined && !/^\d{4}$/.test(next)) { setMsg({ ok: false, text: t.pinBad }); return; }
    onClick(); setBusy(true); setMsg(null);
    const r = await changePinRemote(nick, pin, next);
    setBusy(false);
    if (!r.ok) { setMsg({ ok: false, text: errText(r.code, t) }); return; }
    onChanged(r.pin); setShow(true); setEdit(false); setVal(""); setMsg({ ok: true, text: t.pinUpdated });
  };

  return (
    <div className="pincard">
      <div className="pinhead">🔑 {t.pinTitle}</div>
      <div className="pinrow">
        <span className="pinval" data-testid="pin-value">#{show ? pin : "••••"}</span>
        <button className="btn ghost small" onClick={() => { onClick(); setShow(!show); }}>{show ? t.pinHide : t.pinShow}</button>
        <CopyBtn nick={nick} pin={pin} t={t} onClick={onClick} />
      </div>
      <div className="pinrow">
        <button className="btn ghost small" onClick={() => { onClick(); setEdit(!edit); setMsg(null); }}>✏️ {t.pinChange}</button>
        <button className="btn ghost small" disabled={busy} onClick={() => void change()}>🎲 {t.pinReroll}</button>
      </div>
      {edit && (
        <div className="pinrow">
          <input className="pininput" inputMode="numeric" pattern="[0-9]*" maxLength={4} autoComplete="off" placeholder="0000" aria-label={t.pinNew}
            value={val} onChange={(e) => { setVal(pinDigits(e.target.value)); setMsg(null); }} onKeyDown={(e) => e.key === "Enter" && void change(val)} />
          <button className="btn green small" disabled={busy || val.length !== 4} onClick={() => void change(val)}>{t.pinSet}</button>
        </div>
      )}
      {msg && <div className={msg.ok ? "pinok" : "err"}>{msg.text}</div>}
    </div>
  );
}
