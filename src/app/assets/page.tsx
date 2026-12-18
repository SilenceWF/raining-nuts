"use client";
import { useEffect, useRef, useState } from "react";
import SnowBackdrop from "@/components/SnowBackdrop";
import { FoodId } from "@/game/config";
import { renderFood, renderHazard } from "@/game/sprites";
import type { Lang } from "@/game/i18n";
import {
  backgroundCanvas, buildPack, DEFAULT_PRIZE, download, FOOD_IDS, hatCanvas, loadFonts, logoCanvas, makePoster, pillCanvas, PosterOpts,
  posterPdf, qrCanvas, qrSvg, SKIES, SkyId, toBlob, TRIM, trimmed, zipStore,
} from "@/lib/assetPack";

/**
 * Asset pack + A5 poster. Nothing here is a stored image: every sprite, background and the poster itself are drawn in
 * the browser with the game's own drawing code, so the files always match the game.
 */
export default function AssetsPage() {
  const [lang, setLang] = useState<Lang>("el");
  const [sky, setSky] = useState<SkyId>("night");
  const [url, setUrl] = useState("");
  const [prize, setPrize] = useState(DEFAULT_PRIZE.el);
  const [extra, setExtra] = useState("");
  const [busy, setBusy] = useState("");
  const [thumbs, setThumbs] = useState<{ bg: Record<string, string>; food: Record<string, string>; gold: Record<string, string>; misc: Record<string, string> } | null>(null);
  const preview = useRef<HTMLCanvasElement>(null);
  const [rendering, setRendering] = useState(true);

  useEffect(() => { setUrl(window.location.origin + "/"); }, []);
  const opts = (bleed = false): PosterOpts => ({ lang, sky, url, prize, extra, bleed });

  // thumbnails (small renders of the same art the downloads use)
  useEffect(() => {
    let alive = true;
    void (async () => {
      await loadFonts();
      const bg: Record<string, string> = {}, food: Record<string, string> = {}, gold: Record<string, string> = {}, misc: Record<string, string> = {};
      for (const s of SKIES) bg[s.id] = backgroundCanvas(s.id, 220, 312).toDataURL();
      for (const id of FOOD_IDS) { food[id] = renderFood(id, 140).toDataURL(); gold[id] = renderFood(id, 140, true).toDataURL(); }
      for (const k of ["coal", "snow", "star"] as const) misc[k] = renderHazard(k, 140).toDataURL();
      misc.hat = hatCanvas(140).toDataURL();
      if (alive) setThumbs({ bg, food, gold, misc });
    })();
    return () => { alive = false; };
  }, []);

  // live poster preview (debounced)
  useEffect(() => {
    if (!url) return;
    setRendering(true);
    let alive = true;
    const id = setTimeout(async () => {
      const cv = await makePoster(opts(false));
      if (!alive || !preview.current) return;
      const p = preview.current; p.width = 437; p.height = 620;
      p.getContext("2d")!.drawImage(cv, 0, 0, p.width, p.height);
      setRendering(false);
    }, 350);
    return () => { alive = false; clearTimeout(id); };
  }, [lang, sky, url, prize, extra]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (label: string, fn: () => Promise<void>) => { setBusy(label); try { await fn(); } finally { setBusy(""); } };
  const suffix = `${lang}-${sky}`;
  const dlPng = () => run("PNG…", async () => download(await toBlob(trimmed(await makePoster(opts(true)))), `poster-A5-${suffix}.png`));
  const dlBleed = () => run("PNG…", async () => download(await toBlob(await makePoster(opts(true))), `poster-A5-${suffix}-bleed3mm.png`));
  const dlPdf = () => run("PDF…", async () => download(await posterPdf(await makePoster(opts(true))), `poster-A5-${suffix}-print.pdf`));
  const dlZip = () => run("Building the pack…", async () => {
    const files = await buildPack(opts(true), setBusy);
    download(await zipStore(files), "dryfo-falling-nuts-assets.zip");
  });
  const png = (name: string, make: () => HTMLCanvasElement | Promise<HTMLCanvasElement>) => run("Rendering…", async () => download(await toBlob(await make()), name));

  return (
    <>
      <div className="bg" />
      <SnowBackdrop />
      <main className="admin assetpage">
        <h1 className="display">🎨 Assets & poster</h1>
        <p>Everything below is drawn live by the game&apos;s own code – there are no image files to find, so use the buttons to download them. Sprites are transparent PNGs at 1024 px, backgrounds and the poster are A5 at 300&nbsp;dpi.</p>
        {busy && <div className="toast">{busy}</div>}

        <section className="card">
          <h2 className="display">🖨 A5 poster (148 × 210 mm)</h2>
          <div className="posterbox">
            <div className="posterprev"><canvas ref={preview} />{rendering && <span className="spin">…</span>}</div>
            <div className="posteropts">
              <div className="field"><label htmlFor="pl">Language</label>
                <select id="pl" value={lang} onChange={(e) => { const l = e.target.value as Lang; setLang(l); setPrize(DEFAULT_PRIZE[l]); }}>
                  <option value="el">Ελληνικά</option><option value="en">English</option>
                </select></div>
              <div className="field"><label htmlFor="ps">Scene</label>
                <select id="ps" value={sky} onChange={(e) => setSky(e.target.value as SkyId)}>{SKIES.map((s) => <option key={s.id} value={s.id}>{s.label[lang]}</option>)}</select></div>
              <div className="field"><label htmlFor="pu">Game address (QR code)</label><input id="pu" value={url} onChange={(e) => setUrl(e.target.value)} /></div>
              <div className="field"><label htmlFor="pp">Prize line (empty = none)</label><input id="pp" value={prize} maxLength={120} onChange={(e) => setPrize(e.target.value)} /></div>
              <div className="field"><label htmlFor="pe">Extra line under the QR (date, venue…)</label><input id="pe" value={extra} maxLength={80} onChange={(e) => setExtra(e.target.value)} /></div>
              <div className="btnrow">
                <button className="btn green small" disabled={!!busy} onClick={dlPdf}>⬇ Print PDF (3 mm bleed)</button>
                <button className="btn gold small" disabled={!!busy} onClick={dlPng}>⬇ PNG {TRIM.w}×{TRIM.h}</button>
                <button className="btn ghost small" disabled={!!busy} onClick={dlBleed}>⬇ PNG with bleed</button>
              </div>
              <p className="hint">Set the address to your real production domain before printing, then scan the preview with a phone to check it.</p>
            </div>
          </div>
        </section>

        <section className="card">
          <h2 className="display">🌄 Backgrounds</h2>
          <p>The game&apos;s Christmas landscape for each time of day – A5 portrait, {TRIM.w}×{TRIM.h} px.</p>
          <div className="agrid bgs">
            {SKIES.map((s) => (
              <button key={s.id} className="acell bgcell" disabled={!!busy} onClick={() => png(`A5-300dpi-${s.id}.png`, () => backgroundCanvas(s.id, TRIM.w, TRIM.h))}>
                {thumbs ? <img src={thumbs.bg[s.id]} alt={s.id} /> : <i />}<span>{s.label[lang]} ⬇</span>
              </button>
            ))}
          </div>
          <div className="btnrow">{SKIES.map((s) => <button key={s.id} className="btn ghost small" disabled={!!busy} onClick={() => png(`game-scene-9x16-${s.id}.png`, () => backgroundCanvas(s.id, 1350, 2400))}>9:16 {s.label[lang]}</button>)}</div>
        </section>

        <section className="card">
          <h2 className="display">🥜 Foods (transparent PNG, 1024 px)</h2>
          <div className="agrid foods">
            {FOOD_IDS.map((id: FoodId) => (
              <div key={id} className="acell">
                {thumbs ? <img src={thumbs.food[id]} alt={id} /> : <i />}
                <span>{id}</span>
                <div className="two">
                  <button className="btn ghost small" disabled={!!busy} onClick={() => png(`${id}.png`, () => renderFood(id, 1024))}>⬇</button>
                  <button className="btn ghost small gold" disabled={!!busy} onClick={() => png(`${id}-golden.png`, () => renderFood(id, 1024, true))}>⭐ ⬇</button>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="card">
          <h2 className="display">🎅 Extras</h2>
          <div className="agrid foods">
            {([["coal", "coal"], ["snow", "snowball"], ["star", "star"]] as const).map(([k, n]) => (
              <button key={k} className="acell" disabled={!!busy} onClick={() => png(`${n}.png`, () => renderHazard(k, 1024))}>{thumbs ? <img src={thumbs.misc[k]} alt={n} /> : <i />}<span>{n} ⬇</span></button>
            ))}
            <button className="acell" disabled={!!busy} onClick={() => png("santa-hat.png", () => hatCanvas())}>{thumbs ? <img src={thumbs.misc.hat} alt="hat" /> : <i />}<span>Santa hat ⬇</span></button>
          </div>
          <div className="btnrow">
            <button className="btn ghost small" disabled={!!busy} onClick={() => png(`title-${lang}.png`, async () => { await loadFonts(); return logoCanvas(lang); })}>⬇ Title lettering</button>
            <button className="btn ghost small" disabled={!!busy} onClick={() => png(`event-pill-${lang}.png`, async () => { await loadFonts(); return pillCanvas(lang); })}>⬇ &quot;Christmas Event&quot; pill</button>
            <button className="btn ghost small" disabled={!!busy || !url} onClick={() => png("qr-code.png", () => qrCanvas(url, 1024))}>⬇ QR code PNG</button>
            <button className="btn ghost small" disabled={!!busy || !url} onClick={async () => download(new Blob([await qrSvg(url)], { type: "image/svg+xml" }), "qr-code.svg")}>⬇ QR code SVG</button>
          </div>
        </section>

        <section className="card">
          <h2 className="display">📦 Everything</h2>
          <p>One .zip with the poster (PNG, bleed PNG, print PDF), all backgrounds, all sprites, title, hat and QR code – using the poster settings above.</p>
          <button className="btn gold" disabled={!!busy} onClick={dlZip}>⬇ Download everything (.zip)</button>
          <p className="hint">Fonts: Bangers (titles), Fredoka / Comfortaa (text, Greek) – free Google fonts. Install them if you edit the files in Canva or Photoshop.</p>
        </section>
      </main>
    </>
  );
}
