/**
 * The demo card's bridge (`adminium:demo:*`, protocol 1, the kit's contract): the website's card says what to show, the
 * page shows it (`stage.ts`) and says what it shows. It listens to its parent window alone, on this page's own origin, and
 * never posts to `*`. What the card asks is done one after the other.
 *
 * Demo build only.
 */
import { DEMO_MESSAGE_PREFIX, isDemoMessage, type DemoMessage } from "@adminiumjs/app-kit/demo";

import { browserLanguages, languageStore, pickLanguage, setLanguage } from "../i18n/locale.ts";
import { customer } from "../state/customer.ts";
import { staff } from "../staff/state.ts";
import { APP_KEY } from "../surface-nav.ts";
import { DEMO_CARD, PERSONAS, type Persona } from "./card.ts";
import { clockLabel, go, personOf, setTheme, stage, startOver, tellStory, themeNow } from "./stage.ts";

const screenOf = (id: string) => DEMO_CARD.screens.find((s) => s.id === id);
/** Whose the page is now, as the card knows them: the owner and the desk stand under the office. */
export function shownPersona(): Persona {
  const { eyes } = stage.get();
  if (eyes.side === "guest") return "guest";
  const [role] = personOf(eyes.id).roles;
  return role === "guide" ? "guide" : role === "money" ? "money" : "office";
}
/** The card's screen that stands for what is on show: its own, or the first of whoever is looking. */
export function shownScreen(): string {
  const persona = shownPersona();
  const { view } = persona === "guest" ? customer.get() : staff.get();
  const own = DEMO_CARD.screens.filter((s) => s.persona === persona);
  return (own.find((s) => s.view === view) ?? own[0]!).id;
}
async function show(id: string): Promise<void> {
  const screen = screenOf(id);
  if (screen === undefined) return;
  const who = PERSONAS[screen.persona];
  stage.set({ story: null });
  await go({ eyes: who === null ? { side: "guest", as: "site" } : { side: "staff", id: who }, view: screen.view as "today" });
}
async function look(persona: string): Promise<void> {
  const first = DEMO_CARD.screens.find((s) => s.persona === persona);
  if (first !== undefined) await show(first.id);
}

function post(message: DemoMessage): void {
  if (window.parent !== window) window.parent.postMessage(message, window.location.origin);
}
let queued = false;
let last = "";
function report(): void {
  if (queued) return;
  queued = true;
  queueMicrotask(() => {
    queued = false;
    const message: DemoMessage = {
      type: `${DEMO_MESSAGE_PREFIX}state` as "adminium:demo:state", dv: 1, screen: shownScreen(), persona: shownPersona(), mode: null, online: true, toggles: {},
      locale: languageStore.get().language, theme: themeNow(), clockLabel: clockLabel(), overlay: document.querySelector('[role="dialog"], [role="alertdialog"]') !== null,
    };
    const text = JSON.stringify(message);
    if (text === last) return;
    last = text;
    post(message);
  });
}

export async function answer(message: DemoMessage): Promise<void> {
  switch (message.type) {
    case "adminium:demo:init":
    case "adminium:demo:set":
      if (message.theme !== undefined) setTheme(message.theme);
      if (message.locale !== undefined) await setLanguage(pickLanguage(message.locale, ...browserLanguages()));
      if (message.persona !== undefined && message.persona !== shownPersona()) await look(message.persona);
      if (message.type === "adminium:demo:init" && message.screen !== undefined && message.screen !== shownScreen()) await show(message.screen);
      break;
    case "adminium:demo:go":
      await show(message.screen);
      break;
    case "adminium:demo:do":
      await tellStory(message.shortcut);
      break;
    case "adminium:demo:reset":
      await startOver();
      break;
    default:
      return;
  }
  // The card asked and is answered, even when nothing on the page is different.
  last = "";
  report();
}

/**
 * Whoever works the card by keyboard stays on it: a screen that opens takes the keyboard to its heading, which is right
 * for its own menu and wrong for a button outside the frame. A sheet keeps it, and so does anything done in the page.
 */
let asked: HTMLElement | null = null;
function keepPlace(): void {
  window.addEventListener("focusin", (event) => {
    const to = event.target as Element;
    if (asked !== null && to.matches("main, h1, h2")) asked.focus({ preventScroll: true });
  });
  for (const kind of ["pointerdown", "keydown"]) window.addEventListener(kind, () => { asked = null; }, true);
}
function onCard(): HTMLElement | null {
  const at = window.parent.document.activeElement;
  return at === null || at === window.frameElement || at === window.parent.document.body ? null : (at as HTMLElement);
}

let line: Promise<void> = Promise.resolve();
export function attachBridge(): void {
  window.addEventListener("message", (event: MessageEvent) => {
    if (event.source !== window.parent || event.origin !== window.location.origin || !isDemoMessage(event.data)) return;
    const message = event.data;
    asked = onCard();
    line = line.then(() => answer(message)).catch((error: unknown) => console.error(error));
  });
  keepPlace();
  for (const store of [staff, customer, stage, languageStore]) store.subscribe(report);
  new MutationObserver(report).observe(document.body, { childList: true, subtree: true });
  post({ type: `${DEMO_MESSAGE_PREFIX}hello` as "adminium:demo:hello", dv: 1, appKey: APP_KEY });
}
