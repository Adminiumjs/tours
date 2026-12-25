/** Photos picked on this device: each made smaller before it is sent, shown at once, and taken away with one press. */
import { useEffect, useRef, useState } from "react";

import { smaller } from "../data/smaller.ts";
import { useI18n } from "../i18n/index.tsx";
import { Btn, Icon } from "./ui.tsx";

export function Photos({ files, onChange, max = 4 }: { files: readonly File[]; onChange: (files: File[]) => void; max?: number }) {
  const { t } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    const made = files.map((f) => URL.createObjectURL(f));
    setUrls(made);
    return () => made.forEach((u) => URL.revokeObjectURL(u));
  }, [files]);
  const add = async (list: FileList | null) => {
    if (list === null || list.length === 0) return;
    setBusy(true);
    // One after the other: a phone with four large photos in memory at once closes the page.
    const made: File[] = [];
    for (const file of [...list].slice(0, max - files.length)) made.push(await smaller(file));
    setBusy(false);
    onChange([...files, ...made]);
  };
  return (
    <div className="col">
      {urls.length === 0 ? null : (
        <div className="shots">
          {urls.map((url, i) => (
            <figure key={url}>
              <img src={url} alt={t("photos.one", { n: i + 1 })} />
              <button type="button" className="btn sq" aria-label={t("photos.remove", { n: i + 1 })} onClick={() => onChange(files.filter((_, x) => x !== i))}><Icon name="x" size={20} /></button>
            </figure>
          ))}
        </div>
      )}
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => { void add(e.target.files); e.target.value = ""; }} />
      {files.length >= max ? null : <Btn icon="camera" busy={busy} onClick={() => input.current?.click()}>{t(max - files.length === 1 ? "photos.addOne" : "photos.add")}</Btn>}
    </div>
  );
}
