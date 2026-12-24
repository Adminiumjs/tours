/**
 * A sheet over the page. It holds the keyboard while it
 * is open, closes on Escape or beside it, and hands the keyboard back to what opened it.
 */
import { useEffect, useId, useRef, type ReactNode } from "react";

import { useI18n } from "../i18n/index.tsx";
import { IconBtn } from "./ui.tsx";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Sheet({ title, onClose, foot, children }: { title: ReactNode; onClose: () => void; foot?: ReactNode; children: ReactNode }) {
  const { t } = useI18n();
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const page = document.documentElement;
    const scroll = page.style.overflow;
    page.style.overflow = "hidden";
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close.current();
        return;
      }
      if (e.key !== "Tab" || box.current === null) return;
      const all = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const [first, last] = [all[0], all.at(-1)];
      if (first === undefined || last === undefined) return;
      const at = document.activeElement;
      if (e.shiftKey && (at === first || at === box.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && at === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      page.style.overflow = scroll;
      // What opened it may be gone (a part taken away): the page itself then, never nowhere.
      if (before?.isConnected === true) before.focus?.();
      else document.getElementById("main")?.focus({ preventScroll: true });
    };
  }, []);
  return (
    <div
      className="scrim"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1} className="sheet">
        <div className="row">
          <h2 className="grow" id={id}>
            {title}
          </h2>
          <IconBtn icon="x" label={t("common.close")} quiet size={22} onClick={onClose} />
        </div>
        {children}
        {foot}
      </div>
    </div>
  );
}
