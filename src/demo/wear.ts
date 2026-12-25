/**
 * The example skin on the demo's guest page. Its files are the repository's own, carried by this piece of the page: what the
 * skin's loader asks for is answered here, and no request leaves.
 *
 * Demo build only.
 */
import { SKIN } from "../skin/kit.tsx";
import { wearSample } from "../skin/sample.ts";

const FILES = import.meta.glob<string>("../../skins/harbour/**/*.{json,css}", { query: "?raw", import: "default", eager: true });
const NAME = "harbour";
const typeOf = (path: string): string => (path.endsWith(".css") ? "text/css" : "application/json");

function answerHere(): void {
  const away = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const { origin, pathname } = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url, location.href);
    const body = origin === location.origin && pathname.startsWith(`/skins/${NAME}/`) ? FILES[`../..${pathname}`] : undefined;
    return body === undefined ? away(input, init) : Promise.resolve(new Response(body, { headers: { "content-type": typeOf(pathname) } }));
  };
}
let ready = false;
export async function wear(on: boolean): Promise<void> {
  if (!on) return SKIN.drop();
  if (!ready) answerHere();
  ready = true;
  await wearSample(NAME);
}
