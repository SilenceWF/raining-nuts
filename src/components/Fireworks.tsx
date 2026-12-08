"use client";
import { useEffect, useRef } from "react";
import type { AudioEngine } from "@/game/audio";

interface Pt { x: number; y: number; vx: number; vy: number; life: number; max: number; hue: number; size: number }

/** New Year's Eve fireworks behind the end screen. */
export default function Fireworks({ rate = 1, audio }: { rate?: number; audio?: AudioEngine }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const rateRef = useRef(rate);
  rateRef.current = rate;
  useEffect(() => {
    const cv = ref.current!;
    const c = cv.getContext("2d")!;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let w = 0, h = 0, raf = 0, last = performance.now(), next = 0.2, n = 0;
    const resize = () => { w = innerWidth; h = innerHeight; cv.width = w * dpr; cv.height = h * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0); };
    resize(); addEventListener("resize", resize);
    const parts: Pt[] = [];
    const rockets: { x: number; y: number; ty: number; hue: number }[] = [];
    const burst = (x: number, y: number, hue: number) => {
      const cnt = reduced ? 20 : 54, ring = Math.random() < 0.4;
      for (let i = 0; i < cnt; i++) {
        const a = (i / cnt) * Math.PI * 2 + Math.random() * 0.1, s = ring ? 150 : 60 + Math.random() * 170;
        parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1.1 + Math.random() * 0.6, max: 1.7, hue: hue + (Math.random() - 0.5) * 30, size: 1.6 + Math.random() * 1.6 });
      }
      if (++n % 3 === 0) audio?.firework();
    };
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      next -= dt * rateRef.current;
      if (next <= 0) { next = 0.5 + Math.random() * 0.7; rockets.push({ x: w * (0.12 + Math.random() * 0.76), y: h * 0.52, ty: h * (0.1 + Math.random() * 0.3), hue: Math.random() * 360 }); }
      c.globalCompositeOperation = "destination-out"; c.fillStyle = "rgba(0,0,0,.22)"; c.fillRect(0, 0, w, h);
      c.globalCompositeOperation = "lighter";
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i]; r.y -= (r.y - r.ty) * 4 * dt + 180 * dt;
        c.fillStyle = "#fff"; c.beginPath(); c.arc(r.x, r.y, 2, 0, 7); c.fill();
        if (r.y - r.ty < 6) { burst(r.x, r.y, r.hue); rockets.splice(i, 1); }
      }
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i]; p.life -= dt;
        if (p.life <= 0) { parts.splice(i, 1); continue; }
        p.vx *= 1 - 1.6 * dt; p.vy = p.vy * (1 - 1.6 * dt) + 120 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        c.fillStyle = `hsla(${p.hue},100%,${60 + 25 * (p.life / p.max)}%,${Math.min(1, p.life * 1.4)})`;
        c.beginPath(); c.arc(p.x, p.y, p.size, 0, 7); c.fill();
      }
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); removeEventListener("resize", resize); };
  }, [audio]);
  return <canvas ref={ref} className="fw" />;
}
