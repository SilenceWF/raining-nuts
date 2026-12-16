"use client";
import { useEffect, useRef } from "react";
import { Game, RunResult } from "@/game/engine";
import { AudioEngine } from "@/game/audio";
import { Lang, tr } from "@/game/i18n";
import type { Skin } from "@/game/config";
import { TEAMS } from "@/game/teams";
import { loadImage, Profile } from "@/lib/client";

export default function GameScreen({ profile, lang, audio, skin, final, onEnd }: { profile: Profile; lang: Lang; audio: AudioEngine; skin: Skin; final: boolean; onEnd: (r: RunResult) => void }) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const endRef = useRef(onEnd);
  endRef.current = onEnd;

  useEffect(() => {
    let game: Game | null = null;
    let dead = false;
    const size = () => {
      const cv = canvas.current, w0 = wrap.current;
      if (!cv || !w0) return;
      const vw = w0.clientWidth, vh = w0.clientHeight;
      const w = Math.min(vw, (vh * 450) / 800), h = vh;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.style.width = `${w}px`; cv.style.height = `${h}px`;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    };
    size();
    (async () => {
      const fonts = Promise.all([
        document.fonts.load('54px "Bangers"', "Aa0"), document.fonts.load('700 14px "Fredoka Variable"', "Aa0"), document.fonts.load('700 14px "Comfortaa"', "Αα"),
      ]).catch(() => null);
      await Promise.race([fonts, new Promise((r) => setTimeout(r, 1500))]);
      const avatar = profile.avatar ? await loadImage(profile.avatar).catch(() => null) : null;
      if (dead || !canvas.current) return;
      game = new Game({
        canvas: canvas.current, avatar, nickname: profile.nickname, lang, audio, skin,
        teamLabel: final ? tr(lang).phaseFinal : skin === "mixed" ? undefined : `${TEAMS[skin].emoji} ${TEAMS[skin].name[lang]}`,
        reducedMotion: !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
        onEnd: (r) => endRef.current(r),
      });
      (window as unknown as { __game?: Game }).__game = game;
      game.start();
    })();
    const onResize = () => { size(); game?.resizeToCanvas(); };
    window.addEventListener("resize", onResize);
    return () => { dead = true; window.removeEventListener("resize", onResize); game?.destroy(); (window as unknown as { __game?: Game }).__game = undefined; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div className="gamewrap" ref={wrap}><canvas ref={canvas} /></div>;
}
