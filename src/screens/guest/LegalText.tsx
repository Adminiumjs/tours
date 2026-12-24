/**
 * The company's own legal pages, drawn from Adminium's small Markdown as text and never as HTML. A text is shown in the
 * language it was written in, and the page says so when that is not the reader's: nobody translates a legal text for them.
 */
import { parse, type Block, type Inline } from "@adminiumjs/legal-kit";

import { guestHref } from "../../app/address.ts";
import type { GuestProps } from "../../app/guestScreens.ts";
import { GuestPage } from "../../components/GuestPage.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Go, Say } from "../../components/ui.tsx";
import { LEGAL_KINDS, type LegalKind } from "../../data/public/port.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { goCustomer } from "../../state/customer.ts";
import { useAsync } from "../../state/useAsync.ts";

const base = (tag: string) => tag.toLowerCase().split("-")[0]!;
const Words = ({ line }: { line: Inline[] }) => (
  <>{line.map((x, i) => (x.kind === "link" ? <a key={i} href={x.href} rel="noopener noreferrer">{x.text}</a> : <span key={i}>{x.text}</span>))}</>
);
function BlockOf({ b }: { b: Block }) {
  if (b.kind === "heading") return <h2>{b.text}</h2>;
  if (b.kind === "para") return <p><Words line={b.text} /></p>;
  const items = b.items.map((it, i) => <li key={i}><Words line={it} /></li>);
  return b.ordered ? <ol>{items}</ol> : <ul>{items}</ul>;
}

export default function LegalText({ port, rest }: GuestProps) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const read = useAsync(() => port.legal(), [port]);
  const kind = LEGAL_KINDS.find((k) => k === rest) as LegalKind | undefined;
  const back = <p><Go href={guestHref("tours")} onGo={() => goCustomer("tours")}>{t("legal.back")}</Go></p>;
  const title = kind === undefined ? t("legal.none") : t(`legal.${kind}`);
  if (read.status === "loading") return <GuestPage title={title}><Loading /></GuestPage>;
  if (read.status === "error") return <GuestPage title={title}><NotRead error={read.error} onRetry={read.reload} /></GuestPage>;
  const text = kind === undefined ? undefined : read.value.texts[kind];
  if (text === undefined) return <GuestPage title={t("legal.none")}><p>{t("legal.noneSub")}</p>{back}</GuestPage>;
  const foreign = text.language !== null && base(text.language) !== base(locale);
  return (
    <GuestPage title={title}>
      <article className="g-text">
        {read.value.version !== null && read.value.publishedAt !== null ? <p className="sm mut">{t("legal.version", { n: read.value.version, day: f.date(read.value.publishedAt) })}</p> : null}
        {foreign ? <Say tone="info" icon="languages">{t("legal.notTranslated", { language: new Intl.DisplayNames([locale], { type: "language" }).of(base(text.language!)) ?? text.language! })}</Say> : null}
        <div className="g-text" lang={text.language ?? undefined} dir="auto">
          {parse(text.body).map((b, i) => <BlockOf key={i} b={b} />)}
        </div>
        {back}
      </article>
    </GuestPage>
  );
}
