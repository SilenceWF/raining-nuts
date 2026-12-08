import { useId } from "react";

const TIERS = {
  1: { a: "#fff6b0", b: "#ffd23a", c: "#c98a00", d: "#7a4b00", glow: "#ffd23a" },
  2: { a: "#ffffff", b: "#d7e2ef", c: "#8fa3bc", d: "#4b5d78", glow: "#cfe3ff" },
  3: { a: "#ffd9b0", b: "#e59a5b", c: "#a85d22", d: "#5e300d", glow: "#ff9a4d" },
} as const;

/** Gold / silver / bronze cup. */
export default function Trophy({ place, size = 48 }: { place: 1 | 2 | 3; size?: number }) {
  const id = useId().replace(/:/g, "");
  const c = TIERS[place];
  return (
    <svg className={`trophy t${place}`} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" style={{ filter: `drop-shadow(0 0 ${place === 1 ? 9 : 5}px ${c.glow})` }}>
      <defs>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={c.a} /><stop offset="0.45" stopColor={c.b} /><stop offset="1" stopColor={c.c} />
        </linearGradient>
      </defs>
      {/* handles */}
      <path d="M14 12H6c0 12 4 20 14 22" fill="none" stroke={c.c} strokeWidth="4.5" strokeLinecap="round" />
      <path d="M50 12h8c0 12-4 20-14 22" fill="none" stroke={c.c} strokeWidth="4.5" strokeLinecap="round" />
      {/* cup */}
      <path d="M12 6h40v14c0 13-8 22-20 22S12 33 12 20z" fill={`url(#g${id})`} stroke={c.d} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M18 10v10c0 8 3 14 8 18" fill="none" stroke="rgba(255,255,255,.65)" strokeWidth="3.2" strokeLinecap="round" />
      {/* stem + base */}
      <path d="M28 41h8v8h-8z" fill={c.c} stroke={c.d} strokeWidth="2" />
      <path d="M17 50h30a3 3 0 0 1 3 3v5H14v-5a3 3 0 0 1 3-3z" fill={`url(#g${id})`} stroke={c.d} strokeWidth="2.5" strokeLinejoin="round" />
      <text x="32" y="29" textAnchor="middle" fontSize="19" fontWeight="900" fontFamily="Bangers, Comfortaa, sans-serif" fill={c.d} stroke="rgba(255,255,255,.55)" strokeWidth=".6">{place}</text>
      {place === 1 && <path d="M32 -1l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L24.8 4.3l5-.7z" fill="#fff6b0" stroke={c.c} strokeWidth="1.2" transform="translate(0 1) scale(.95) translate(1.6 0)" />}
    </svg>
  );
}
