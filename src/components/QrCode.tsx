"use client";
import { useEffect, useState } from "react";
import QRCode from "qrcode";

/**
 * QR code as inline SVG (crisp at any size). Dark modules on white with a 4-module quiet zone and
 * error-correction level Q – the most reliable combination for phone cameras at a distance.
 */
export default function QrCode({ url, className = "" }: { url: string; className?: string }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    if (!url) return;
    let alive = true;
    QRCode.toString(url, { type: "svg", errorCorrectionLevel: "Q", margin: 4, color: { dark: "#0b1030", light: "#ffffff" } })
      .then((s) => { if (alive) setSvg(s); })
      .catch(() => { if (alive) setSvg(""); });
    return () => { alive = false; };
  }, [url]);
  return <div className={`qrcard ${className}`} role="img" aria-label={url} dangerouslySetInnerHTML={{ __html: svg }} />;
}

/** "https://x.vercel.app/" → "x.vercel.app" for printing under the code */
export const prettyUrl = (u: string) => u.replace(/^https?:\/\//, "").replace(/\/$/, "");
