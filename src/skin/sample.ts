/** The example skin on the made-up company, handed to the page as Adminium would hand it: `?wear=harbour`. For looking at it. */
import { SKIN } from "./kit.tsx";

export async function wearSample(name: string): Promise<void> {
  const file = (path: string) => fetch(`/skins/${name}/${path}`, { headers: { accept: "text/css,*/*" } });
  const digest = async (path: string) => {
    const bytes = await (await file(path)).arrayBuffer();
    return `sha256-${btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))))}`;
  };
  const manifest = (await (await file("manifest.json")).json()) as { key: string; version: string; addOn: { skin: { of: { contract: string }; data: string; assets: string[] } } };
  const { of, data, assets } = manifest.addOn.skin;
  const files = Object.fromEntries(await Promise.all(assets.map(async (path) => [path, await digest(path)] as const)));
  await SKIN.boot({ key: manifest.key, version: manifest.version, contract: of.contract, kit: "1.3", base: `/_skin/${name}/`, files, data: { path: data, integrity: await digest(data) } });
}
