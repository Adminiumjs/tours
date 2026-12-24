/**
 * Screens that are loaded when they are first opened, and what happens when one does not come: the line broke, or the app was
 * updated while the page stood open and the old files are gone. `piece` loads one and tries twice; `Pieces` catches what
 * fails under it, looks which of the two it is, and loads the whole page anew where only that helps.
 *
 * What is typed is not lost by that: whatever keeps text in memory gives it to `carry`, and has it back on the new page.
 * It knows nothing of the app around it: the words and the looks are the app's (`say`).
 */
import { Component, lazy, type ComponentType, type LazyExoticComponent, type ReactNode } from "react";

/** A screen that did not come, twice. */
export class NotLoaded extends Error {
  constructor(cause: unknown) {
    super("a part of the page did not load", { cause });
  }
}
const PAUSE = 500;
/** What is made anew at the next try: a load that failed is remembered as failed. */
const spoilt = new Set<() => void>();

/** Instead of `lazy`. */
export function piece<P extends object>(load: () => Promise<{ default: ComponentType<P> }>): ComponentType<P> {
  const fresh = (): LazyExoticComponent<ComponentType<P>> =>
    lazy(async () => {
      try {
        return await load().catch(async () => {
          await new Promise((go) => setTimeout(go, PAUSE));
          return load();
        });
      } catch (error) {
        spoilt.add(() => {
          Now = fresh();
        });
        throw new NotLoaded(error);
      }
    });
  let Now = fresh();
  return function Piece(props: P) {
    const Screen = Now as unknown as ComponentType<P>;
    return <Screen {...props} />;
  };
}

// ── typed text, over to the page that is loaded anew ─────────────────────────
const LUGGAGE = "app-luggage";
const FRESH = 12 * 3_600_000;
const givers = new Map<string, () => unknown>();
const store = (): Storage | null => {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
};
function luggage(): Record<string, unknown> {
  try {
    const { at, all } = JSON.parse(store()?.getItem(LUGGAGE) ?? "null") as { at: number; all: Record<string, unknown> };
    return Date.now() - at < FRESH ? all : {};
  } catch {
    return {};
  }
}
/**
 * For what is typed and kept in memory alone: `give` says it (undefined: nothing), `take` has it back when the module loads on the
 * new page. It must pass through JSON. Text that a page keeps on the device anyway needs none of this.
 */
export function carry<T>(name: string, give: () => T | undefined, take: (kept: T) => void): void {
  givers.set(name, give);
  const all = luggage();
  if (!(name in all)) return;
  const { [name]: mine, ...rest } = all;
  try {
    if (Object.keys(rest).length === 0) store()?.removeItem(LUGGAGE);
    else store()?.setItem(LUGGAGE, JSON.stringify({ at: Date.now(), all: rest }));
  } catch {
    // It is taken; what stays behind is old by tomorrow.
  }
  take(mine as T);
}
/** False when something is typed that the browser would not keep: then the page is not loaded anew by itself. */
export function pack(): boolean {
  // What nobody has taken back yet goes along once more.
  const all = { ...luggage(), ...Object.fromEntries([...givers].map(([name, give]) => [name, give()] as const).filter(([, v]) => v !== undefined)) };
  if (Object.keys(all).length === 0) return true;
  try {
    const place = store();
    place?.setItem(LUGGAGE, JSON.stringify({ at: Date.now(), all }));
    return place !== null;
  } catch {
    return false;
  }
}

// ── the page as it stands on the server ──────────────────────────────────────
/** The file a page starts with: it has another name after each build. */
export const startOf = (html: string): string | null => /<script\b(?=[^>]*\btype="module")[^>]*\bsrc="([^"]+)"/.exec(html)?.[1] ?? null;
export type Standing = { is: "away" } | { is: "same" } | { is: "updated"; start: string };
/** Whether the server is there, and whether it holds the very page that is open. */
export async function standing(ask: typeof fetch = fetch): Promise<Standing> {
  try {
    const reply = await ask(window.location.href, { cache: "no-store", headers: { accept: "text/html" } });
    const start = reply.ok ? startOf(await reply.text()) : null;
    if (start === null) return { is: "away" };
    const mine = document.querySelector('script[type="module"][src]')?.getAttribute("src") ?? null;
    return mine === null || mine === start ? { is: "same" } : { is: "updated", start };
  } catch {
    return { is: "away" };
  }
}
const LAST = "app-loaded-anew-at";
const REST = 10 * 60_000;
/** The page is loaded anew by itself at most once in ten minutes, whichever version answers: never round and round. */
function rested(): boolean {
  try {
    const place = store();
    const since = Date.now() - Number(place?.getItem(LAST) ?? 0);
    // A clock that was set back says nothing.
    if (place === null || (since >= 0 && since < REST)) return false;
    place.setItem(LAST, String(Date.now()));
    return true;
  } catch {
    return false;
  }
}

/** `offline`: the server can't be reached. `unloaded`: it is there, and the screen did not come. `broken`: the screen came, and failed. */
export type Fault = "offline" | "unloaded" | "broken";
interface Props {
  /** The screen on show: another one begins without the fault of the last. */
  at: string;
  /** The app's own words for it; `busy` while it is being tried. */
  say: (fault: Fault, again: () => void, busy: boolean) => ReactNode;
  /** What stands there while it is found out. */
  wait: ReactNode;
  children: ReactNode;
  /** Loads the page anew; a test puts its own here. */
  anew?: () => void;
}
interface State {
  failed: boolean;
  /** Null until it is known. */
  fault: Fault | null;
  busy: boolean;
}
const FINE: State = { failed: false, fault: null, busy: false };

export class Pieces extends Component<Props, State> {
  override state: State = FINE;
  /** It was asked for again on this page: a browser may remember that a file failed, so the next step is a new page. */
  private tried = false;
  private turn = 0;
  static getDerivedStateFromError = (): Partial<State> => ({ failed: true, fault: null, busy: false });

  override componentDidMount(): void {
    window.addEventListener("online", this.online);
  }
  override componentWillUnmount(): void {
    this.turn += 1;
    window.removeEventListener("online", this.online);
  }
  override componentDidUpdate(before: Props): void {
    if (before.at === this.props.at) return;
    this.tried = false;
    if (this.state.failed) this.here();
  }
  override componentDidCatch(error: unknown): void {
    if (!(error instanceof NotLoaded)) return this.setState({ fault: "broken" });
    const turn = (this.turn += 1);
    void standing().then((now) => {
      if (turn !== this.turn) return;
      if (now.is === "updated" && pack() && rested()) return this.anew();
      if (now.is === "same" && this.tried && pack() && rested()) return this.anew();
      this.setState({ fault: now.is === "away" ? "offline" : "unloaded" });
    });
  }
  private anew(): void {
    (this.props.anew ?? (() => window.location.reload()))();
  }
  /** Once more on this page. */
  private here(): void {
    this.turn += 1;
    for (const renew of spoilt) renew();
    spoilt.clear();
    this.setState(FINE);
  }
  private readonly online = (): void => {
    if (this.state.fault !== "offline") return;
    this.tried = true;
    this.here();
  };
  private readonly again = (): void => {
    if (this.state.busy) return;
    const turn = (this.turn += 1);
    this.setState({ busy: true });
    void standing().then((now) => {
      if (turn !== this.turn) return;
      // On this page first, then on a new one. Without a server a new page would be none at all.
      if (now.is === "updated" || (now.is === "same" && this.tried)) {
        pack();
        return this.anew();
      }
      if (now.is === "same") this.tried = true;
      this.here();
    });
  };
  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return this.state.fault === null ? this.props.wait : this.props.say(this.state.fault, this.again, this.state.busy);
  }
}
