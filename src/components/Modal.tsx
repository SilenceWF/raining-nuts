"use client";
import { ReactNode, useEffect } from "react";
import { createPortal } from "react-dom";

let locks = 0;

/** Viewport-fixed pop-up rendered in <body>: it never scrolls with the page and the page can't scroll under it. */
export default function Modal({ onClose, children, label }: { onClose: () => void; children: ReactNode; label?: string }) {
  useEffect(() => {
    if (locks++ === 0) document.documentElement.classList.add("modal-open");
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      if (--locks === 0) document.documentElement.classList.remove("modal-open");
    };
  }, [onClose]);
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="modal" onClick={onClose} role="dialog" aria-modal="true" aria-label={label}>
      <div className="modalbox" onClick={(e) => e.stopPropagation()}>{children}</div>
    </div>,
    document.body,
  );
}
