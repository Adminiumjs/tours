/**
 * The demo build's page: the app's own screens over one made-up company held in this page, with no server anywhere. It opens
 * on the page a guest sees. A bar above says whose eyes the company is seen through and leads to its stories; on the website
 * the card beside the frame does the same from outside (`bridge.ts`).
 *
 * Demo build only.
 */
import "../styles/guest.css";
import "./demo.css";

import { Suspense, useEffect } from "react";

import { setBase } from "../app/address.ts";
import { Caught } from "../app/Caught.tsx";
import { CustomerApp } from "../app/CustomerApp.tsx";
import { Loading } from "../components/States.tsx";
import { useI18n } from "../i18n/index.tsx";
import { languageStore } from "../i18n/locale.ts";
import { piece } from "../lib/pieces.tsx";
import { staff, useStaff } from "../staff/state.ts";
import { Bar, Own, Sheets, Strip } from "./Bar.tsx";
import { attachBridge } from "./bridge.ts";
import { setTheme, speak, stage, startOver, tellStory, useStage } from "./stage.ts";

/** The company's own side comes when somebody first looks through the eyes of one who works there. */
const StaffSide = piece<object>(async () => ({ default: (await import("../app/StaffApp.tsx")).StaffApp }));

export function DemoRoot() {
  const { dir } = useI18n();
  const { eyes, turn } = useStage((s) => s);
  const theme = useStaff((s) => s.theme);
  // The steps are read from the company, so whatever was written draws the strip again.
  useStaff((s) => s.version);
  useEffect(() => {
    document.documentElement.dataset["theme"] = theme;
  }, [theme, eyes.side]);
  const loading = <Own className="dm-page"><Loading /></Own>;
  return (
    <div className="demo" dir={dir}>
      <Own className="dm-top"><Bar /></Own>
      <Own className="dm-under"><Strip /></Own>
      {eyes.side === "guest" ? <CustomerApp key={turn} /> : <Caught side="staff" at={String(turn)} page={(said) => <Own className="dm-page">{said}</Own>}><Suspense fallback={loading}><StaffSide key={turn} /></Suspense></Caught>}
      <Own className="dm-over"><Sheets /></Own>
    </div>
  );
}

/** Nothing leaves the page: a link no screen took care of (a phone number, another site's) is not followed, and the page says so. */
function keepLinksHere(): void {
  window.addEventListener("click", (event) => {
    const link = (event.target as Element | null)?.closest?.("a[href]");
    if (link === null || link === undefined || event.defaultPrevented || link.hasAttribute("download") || link.getAttribute("href")!.startsWith("#")) return;
    event.preventDefault();
    stage.set((s) => ({ out: s.out + 1 }));
  });
}

/** `?story=storm` opens a story; `?day=2027-05-03` plays another day. */
export async function startDemo(theme: "light" | "dark"): Promise<void> {
  const ask = new URLSearchParams(location.search);
  setBase(import.meta.env.BASE_URL);
  keepLinksHere();
  staff.set({ embedded: false });
  setTheme(theme);
  const day = ask.get("day");
  await startOver(day !== null && /^\d{4}-\d\d-\d\d$/.test(day) ? day : undefined);
  const story = ask.get("story");
  if (story !== null) await tellStory(story);
  let spoken = languageStore.get().language;
  languageStore.subscribe(() => {
    const { language } = languageStore.get();
    if (language !== spoken) {
      spoken = language;
      void speak();
    }
  });
  attachBridge();
}
