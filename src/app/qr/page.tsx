"use client";
import { useCallback, useEffect, useState } from "react";
import { detectLang, Lang, tr } from "@/game/i18n";
import { Entry, fetchBoard } from "@/lib/client";
import SnowBackdrop from "@/components/SnowBackdrop";
import QrCode, { prettyUrl } from "@/components/QrCode";
import Leaderboard, { BoardState } from "@/components/Leaderboard";

/**
 * Poster / TV page: open https://<your-domain>/qr on the venue screen (or print it).
 * The QR always points at the origin this page is served from.
 */
export default function QrPage() {
  const [url, setUrl] = useState("");
  const [lang, setLang] = useState<Lang>("en");
  const [top, setTop] = useState<Entry[]>([]);
  const [total, setTotal] = useState(0);
  const [persistent, setPersistent] = useState(true);
  const [state, setState] = useState<BoardState>("loading");

  useEffect(() => {
    setUrl(window.location.origin + "/");
    const l = (localStorage.getItem("nc.lang") as Lang | null) ?? detectLang();
    setLang(l === "el" ? "el" : "en");
  }, []);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  const load = useCallback(async () => {
    try { const d = await fetchBoard(); setTop(d.top); setTotal(d.total); setPersistent(d.persistent !== false); setState("ok"); } catch { setState((s) => (s === "ok" ? s : "error")); }
  }, []);
  useEffect(() => { void load(); const id = setInterval(load, 8000); return () => clearInterval(id); }, [load]);

  const t = tr(lang);
  return (
    <>
      <div className="bg" />
      <SnowBackdrop />
      <button className="iconbtn noprint" style={{ position: "fixed", top: 12, right: 14, zIndex: 6 }} aria-label="language"
        onClick={() => { const n = lang === "en" ? "el" : "en"; setLang(n); try { localStorage.setItem("nc.lang", n); } catch { /* ignore */ } }}>
        {lang === "en" ? "EL" : "EN"}
      </button>
      <main className="qrpage">
        <section className="qrmain">
          <div className="tag">{t.partyTag}</div>
          <h1 className="title display">{t.appTitle}</h1>
          <div className="scan display">{t.scanToPlay}</div>
          <QrCode url={url} className="qrbig" />
          <div className="qrurl">{prettyUrl(url)}</div>
          <div className="qrhint">{t.qrHint}</div>
        </section>
        <section className="qrboard noprint">
          <Leaderboard entries={top} total={total} state={state} t={t} persistent={persistent} onRetry={load} />
        </section>
      </main>
    </>
  );
}
