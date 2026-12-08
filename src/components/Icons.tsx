/** Festive little cottage with a snowy roof – the "home" button icon. */
export function HomeIcon() {
  return (
    <svg viewBox="2.5 3.5 43 40.5" aria-hidden="true">
      {/* chimney */}
      <rect x="31" y="8" width="7" height="12" rx="1.5" fill="#b8263a" stroke="#6e0a18" strokeWidth="2" />
      <rect x="29.8" y="6.2" width="9.4" height="4" rx="2" fill="#fff" stroke="#9fb6dc" strokeWidth="1" />
      {/* walls */}
      <rect x="9.5" y="24" width="29" height="18" rx="2.5" fill="#fff0cf" stroke="#6a3b12" strokeWidth="2.4" />
      {/* roof */}
      <path d="M4.5 26 24 7.5 43.5 26Z" fill="#e8283f" stroke="#7a0f20" strokeWidth="2.6" strokeLinejoin="round" />
      {/* snow on the roof */}
      <path d="M24 7.5 32.6 15.7Q31 19 28.4 16.8Q26.4 20 23.8 17Q21.2 20 19.4 16.8Q17 18.6 15.4 15.7Z" fill="#fff" stroke="#9fb6dc" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M8 24.6Q10 22 12.6 24.2Q14.4 21.6 17 24.4Q19 22 21.4 24.6L7 25Z" fill="#fff" opacity=".95" />
      {/* glowing windows */}
      <rect x="12.6" y="29.5" width="6" height="6" rx="1.2" fill="#ffd23a" stroke="#a86a00" strokeWidth="1.5" />
      <rect x="29.4" y="29.5" width="6" height="6" rx="1.2" fill="#ffd23a" stroke="#a86a00" strokeWidth="1.5" />
      {/* door with wreath */}
      <rect x="20.2" y="30" width="7.6" height="12" rx="2" fill="#2ea84f" stroke="#0f4d22" strokeWidth="1.8" />
      <circle cx="24" cy="34.6" r="2.2" fill="none" stroke="#fff" strokeWidth="1.2" />
      <circle cx="26.1" cy="37.6" r=".9" fill="#ffd23a" />
    </svg>
  );
}

/** Share: tray with an arrow leaving it. */
export function ShareIcon() {
  return (
    <svg viewBox="0 0 48 48" fill="none" stroke="#fff" strokeWidth="4.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M24 31V6" /><path d="M14 15 24 5l10 10" />
      <path d="M13 22H9v18h30V22h-4" />
    </svg>
  );
}
