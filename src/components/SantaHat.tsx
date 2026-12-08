/** Santa hat that sits on top of an avatar. Position it with the .hat CSS class inside a .avwrap. */
export default function SantaHat({ className = "" }: { className?: string }) {
  return (
    <svg className={`hat ${className}`} viewBox="0 0 64 56" aria-hidden="true">
      <path d="M8 45C7 25 21 10 39 11C50 12 58 19 60 33L58 45Z" fill="#e8283f" stroke="#8a1020" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M14 40C15 27 24 17 36 16C30 22 28 31 29 40Z" fill="#ff6a7c" opacity=".55" />
      <circle cx="59.5" cy="33" r="7.2" fill="#fff" stroke="#b9cbe4" strokeWidth="1.6" />
      <rect x="3" y="40" width="58" height="13" rx="6.5" fill="#fff" stroke="#b9cbe4" strokeWidth="1.6" />
      <circle cx="14" cy="46.5" r="1.4" fill="#d6e2f2" /><circle cx="30" cy="48" r="1.4" fill="#d6e2f2" /><circle cx="46" cy="46" r="1.4" fill="#d6e2f2" />
    </svg>
  );
}
