"use client";
import { useCallback, useEffect, useState } from "react";
import { detectLang, Lang, tr } from "@/game/i18n";
import { Entry, fetchBoard, fetchPrize, PrizeSetting } from "@/lib/client";
import SnowBackdrop from "@/components/SnowBackdrop";
import Fireworks from "@/components/Fireworks";
import QrCode, { prettyUrl } from "@/components/QrCode";
import Leaderboard, { BoardState, Face } from "@/components/Leaderboard";
import Trophy from "@/components/Trophy";

/**
 * Venue-screen page: open https://<your-domain>/tv on the TV / projector.
 * Live top 10 (podium + list), a spotlight that cycles through every ranked player, the prize line
 * (when switched on in /admin) and the QR code. Refreshes itself – nobody has to touch it.
 */
export default function TvPage() {
  const [lang, setLang] = useState<Lang>("en");
  const [top, setTop] = useState<Entry[]>([]);
  const [total, setTotal] = useState(0);
  const [state, setState] = useState<BoardState>("loading");
  const [prize, setPrize] = useState<PrizeSetting | null>(null);
  const [url, setUrl] = useState("");
  const [idx, setIdx] = useState(0);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    setUrl(window.location.origin + "/");
    const l = (localStorage.getItem("nc.lang") as Lang | null) ?? detectLang();
    setLang(l === "el" ? "el" : "en");
  }, []);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  const load = useCallback(async () => {
    try { const d = await fetchBoard(); setTop(d.top); setTotal(d.total); setState("ok"); } catch { setState((s) => (s === "ok" ? s : "error")); }
  }, []);
  useEffect(() => { void load(); const id = setInterval(load, 6000); return () => clearInterval(id); }, [load]);
  useEffect(() => { const f = () => fetchPrize().then(setPrize); void f(); const id = setInterval(f, 30000); return () => clearInterval(id); }, []);

  // spotlight: 6 s per player, 1 → 10 → 1 …
  useEffect(() => { const id = setInterval(() => setIdx((i) => i + 1), 6000); return () => clearInterval(id); }, []);

  // scale the (phone-sized) leaderboard up to fill any screen
  useEffect(() => {
    const f = () => setZoom(Math.max(0.6, Math.min(innerHeight / 790, innerWidth / 980, 2.6)));
    f(); addEventListener("resize", f); return () => removeEventListener("resize", f);
  }, []);

  const t = tr(lang);
  const spot = top.length ? top[idx % top.length] : null;
  const place = spot ? spot.rank : 0;
  const prizeText = prize?.enabled ? (lang === "el" ? prize.el : prize.en) : "";

  return (
    <>
      <div className="bg" />
      <SnowBackdrop />
      <Fireworks rate={0.7} />
      <button className="iconbtn noprint" style={{ position: "fixed", top: 12, right: 14, zIndex: 6 }} aria-label="language"
        onClick={() => { const n = lang === "en" ? "el" : "en"; setLang(n); try { localStorage.setItem("nc.lang", n); } catch { /* ignore */ } }}>
        {lang === "en" ? "EL" : "EN"}
      </button>
      <main className="tv" style={{ ["--z" as string]: zoom }}>
        <header>
          <div className="tag">{t.partyTag}</div>
          <h1 className="title display">{t.appTitle}</h1>
          {prizeText && <div className="prize tvprize"><span className="gift">🎁</span><b>{prizeText}</b></div>}
        </header>
        <div className="tvgrid">
          <div className="tvboard">
            <Leaderboard entries={top} total={total} state={state} t={t} onRetry={load} />
          </div>
          <div className="tvside">
            {spot && (
              <div className={`spot r${Math.min(place, 4)}`} key={spot.key + ":" + idx}>
                <div className="rank display">#{place}</div>
                {place <= 3 && <Trophy place={place as 1 | 2 | 3} size={110} />}
                <Face e={spot} cls="spotav" hat={place <= 3} />
                <div className="sn">{spot.nick}</div>
                <div className="ss display">{spot.score}</div>
              </div>
            )}
            <div className="tvqr">
              <QrCode url={url} />
              <div>
                <div className="scan display">{t.scanToPlay}</div>
                <div className="qrurl">{prettyUrl(url)}</div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
