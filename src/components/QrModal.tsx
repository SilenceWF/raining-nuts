"use client";
import { useEffect, useState } from "react";
import { Dict } from "@/game/i18n";
import QrCode, { prettyUrl } from "./QrCode";

/** Pop-up with the game's QR so a guest can show their phone and let a friend scan it. */
export default function QrModal({ t, onClose }: { t: Dict; onClose: () => void }) {
  const [url, setUrl] = useState("");
  useEffect(() => { setUrl(window.location.origin + "/"); }, []);
  return (
    <div className="modal" onClick={onClose} role="dialog" aria-modal="true">
      <div className="modalbox" onClick={(e) => e.stopPropagation()}>
        <div className="display" style={{ fontSize: 34, color: "var(--gold)", textShadow: "0 3px 0 #6e0a18" }}>{t.scanToPlay}</div>
        <QrCode url={url} />
        <div className="qrurl">{prettyUrl(url)}</div>
        <button className="btn gold small" onClick={onClose}>{t.close}</button>
      </div>
    </div>
  );
}
