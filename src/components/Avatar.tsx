"use client";

export default function Avatar({ src, size, className = "" }: { src: string | null; size: number; className?: string }) {
  return (
    <div className={`avatar ${className}`} style={{ width: size, height: size }}>
      {src ? <img src={src} alt="" draggable={false} /> : (
        <div className="ph">
          <svg viewBox="0 0 100 100" width="100%" height="100%">
            <circle cx="50" cy="50" r="50" fill="#ffd9b3" />
            <ellipse cx="50" cy="18" rx="48" ry="22" fill="#6b3f24" />
            <ellipse cx="36" cy="46" rx="5" ry="7" fill="#3a2a22" /><ellipse cx="64" cy="46" rx="5" ry="7" fill="#3a2a22" />
            <circle cx="27" cy="62" r="8" fill="#ff7a88" opacity=".5" /><circle cx="73" cy="62" r="8" fill="#ff7a88" opacity=".5" />
            <path d="M36 64 Q50 80 64 64" stroke="#7a2a2a" strokeWidth="5" fill="none" strokeLinecap="round" />
          </svg>
        </div>
      )}
    </div>
  );
}
