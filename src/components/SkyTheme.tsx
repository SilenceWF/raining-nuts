"use client";
import { useEffect } from "react";
import { skyAt } from "@/game/daytime";

/** Sets the page's sky colours from the real clock (refreshes every minute). Renders nothing. */
export default function SkyTheme() {
  useEffect(() => {
    const apply = () => {
      const s = skyAt(), st = document.documentElement.style;
      st.setProperty("--sky-top", s.top); st.setProperty("--sky-mid", s.mid); st.setProperty("--sky-low", s.low); st.setProperty("--sky-hor", s.hor);
      st.setProperty("--ground", s.gBot); st.setProperty("--night", String(s.night));
      st.setProperty("--shade", String(((1 - s.night) * 0.34).toFixed(3)));
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", s.top);
    };
    apply();
    const id = setInterval(apply, 60_000);
    return () => clearInterval(id);
  }, []);
  return null;
}
