"use client";
import { useEffect, useRef } from "react";

/** Gentle falling snow behind the menu screens. */
export default function SnowBackdrop() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!;
    const c = cv.getContext("2d")!;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let w = 0, h = 0, raf = 0, last = performance.now();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => { w = innerWidth; h = innerHeight; cv.width = w * dpr; cv.height = h * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0); };
    resize();
    addEventListener("resize", resize);
    const flakes = Array.from({ length: reduced ? 20 : 80 }, (_, i) => ({ x: Math.random() * w, y: Math.random() * h, r: 1 + (i % 3) * 0.9 + Math.random(), v: 20 + (i % 3) * 22 + Math.random() * 14, ph: Math.random() * 6 }));
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      c.clearRect(0, 0, w, h);
      c.fillStyle = "#fff";
      for (const f of flakes) {
        f.y += f.v * dt; f.x += Math.sin(now / 900 + f.ph) * 12 * dt;
        if (f.y > h + 5) { f.y = -5; f.x = Math.random() * w; }
        c.globalAlpha = 0.35 + f.r * 0.14;
        c.beginPath(); c.arc(f.x, f.y, f.r, 0, 7); c.fill();
      }
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); removeEventListener("resize", resize); };
  }, []);
  return <canvas ref={ref} className="snow" />;
}
