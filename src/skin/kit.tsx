/**
 * A COMPANY'S OWN SKIN PACKAGE, WORN BY ITS PAGE FOR GUESTS. Adminium hands it in the page's config; the kit loads it within
 * its time or not at all, before the first screen is drawn. `?skin=off` never loads one. Whatever is wrong with it (it
 * doesn't fit the contract, a file can't be read, a control it hides) is said in the console, and the page draws its own look.
 *
 * Never in a frame on another website: there the page has no header or footer to dress.
 */
import type { SkinContract } from "@adminiumjs/skin-kit";
import { createSkinBoot, type SkinBoot, type SkinBootOptions } from "@adminiumjs/skin-kit/boot";
import { makeSlot } from "@adminiumjs/skin-kit/react";
import { useCallback, useLayoutEffect, useRef, type ComponentType, type ReactNode } from "react";

import CONTRACT_JSON from "../../skin-contracts/1.0.json" with { type: "json" };
import { ICONS } from "../components/icons.ts";
import { Icon } from "../components/ui.tsx";
import { lookOf } from "../data/public/port.ts";
import type { MessageKey } from "../i18n/en.ts";
import { useI18n } from "../i18n/index.tsx";
import { useCustomer } from "../state/customer.ts";
import { SAMPLE } from "../surface.ts";
import type { CustomerView } from "../surface-nav.ts";
import "./looks.css";
import "./bar.css";
import { LanguagePicker, OWN } from "./own.tsx";
import { FREE_VIEWS, type SlotId, type SlotProps } from "./props.ts";
import { followRoute, hrefOfRoute } from "./routes.ts";

export const CONTRACT = CONTRACT_JSON as unknown as SkinContract;
type T = (key: MessageKey, params?: Record<string, string | number>) => string;
/** The words a slot is given; the company's name is put in as the slot is drawn. */
export const WORDS: { [K in SlotId]: (t: T) => SlotProps[K]["t"] } = { header: (t) => ({ home: t("guest.tours") }), footer: () => ({}) };

export const makeSkinBoot = (more: Pick<SkinBootOptions, "loadOptions" | "log" | "onNewer" | "rereadMs"> = {}): SkinBoot =>
  createSkinBoot(CONTRACT, {
    hosts: { language: () => <LanguagePicker /> },
    icon: (name, className) => (name in ICONS ? <span className={className}><Icon name={name as keyof typeof ICONS} size={18} /></span> : null),
    free: FREE_VIEWS,
    href: hrefOfRoute,
    follow: followRoute,
    ...more,
  });
/** Skins are served under `_skin/`; the sample's come from the repository's own folder. */
const fromFolder: typeof fetch = (url, init) => fetch(String(url).replace("/_skin/", "/skins/"), { ...init, headers: { accept: "text/css,*/*" } });
export const SKIN: SkinBoot = makeSkinBoot(SAMPLE ? { loadOptions: { fetchImpl: fromFolder } } : {});

const useT = (): T => useI18n().t as T;
const useDrawing = <K extends SlotId>(id: K): ComponentType<SlotProps[K]> => OWN[id] as unknown as ComponentType<SlotProps[K]>;
/** `<Slot id="header" props={…} />`: the worn skin's drawing of the slot, or the page's own. */
export const Slot = makeSlot<SlotProps, T>({ className: "g-slot", words: WORDS, useT, useDrawing });

/** `?look=poster` shows another of the company's looks, on the sample alone. */
const asked = SAMPLE && typeof location !== "undefined" ? new URLSearchParams(location.search).get("look") : null;
/** `?wear=harbour` puts the example skin of this repository on the sample. */
const worn = SAMPLE && typeof location !== "undefined" ? new URLSearchParams(location.search).get("wear") : null;
if (SAMPLE && worn !== null && /^[\w-]+$/.test(worn)) void import("./sample.ts").then(({ wearSample }) => wearSample(worn)).catch((error: unknown) => console.error(error));
/** Gives every slot below the loaded skin, for this screen. */
export function CustomerSkin({ view, boot, children }: { view: CustomerView; boot?: SkinBoot; children: ReactNode }) {
  const { t, locale } = useI18n();
  const kept = useRef(boot ?? SKIN);
  const words = useCallback((slot: string): Record<string, string> => (Object.hasOwn(WORDS, slot) ? { ...WORDS[slot as SlotId](t as T) } : {}), [t]);
  const { Provider, useSkin } = kept.current;
  const dressed = useSkin() !== null;
  const look = useCustomer((s) => lookOf(asked ?? s.port?.company()["page_look"]));
  // On the page itself: what lies over everything (a sheet, the ground behind the page) wears it too. A company's own skin
  // brings its own colours, so then the page is in Line under it.
  useLayoutEffect(() => {
    const page = document.documentElement;
    if (dressed || look === "line") delete page.dataset["look"];
    else page.dataset["look"] = look;
    return () => void delete page.dataset["look"];
  }, [look, dressed]);
  // A skin's dark colours hang on the page's own theme, which a frame's website or a guest's device picks.
  const theme = useCustomer((s) => s.theme);
  useLayoutEffect(() => {
    document.documentElement.dataset["theme"] = theme;
  }, [theme]);
  return <Provider view={view} language={locale} words={words}>{children}</Provider>;
}
/** Whether a screen's content keeps the page's own faces under a skin. */
export const isOwnScreen = (view: CustomerView): boolean => SKIN.isRulesScreen(view);
