/** One page of the guests' side: its heading takes the focus when somebody has gone there, so a reader hears where they are. */
import { useEffect, useRef, type ReactNode } from "react";

import { classes } from "./ui.tsx";
import { useCustomer } from "../state/customer.ts";

let landed: string | null = null;
export function GuestPage({ title, className, children }: { title: ReactNode; className?: string; children: ReactNode }) {
  const at = useCustomer((s) => `${s.view}/${s.rest ?? ""}`);
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (landed !== null && landed !== at) head.current?.focus();
    landed = at;
  }, [at]);
  return (
    <main id="main" className={classes("g-main", className)} tabIndex={-1}>
      <h1 ref={head} tabIndex={-1}>{title}</h1>
      {children}
    </main>
  );
}
