/** The small parts every screen is drawn from. Their classes are in `styles/line.css`. A press is 44 px at least. */
import { Fragment, useCallback, useId, type AnchorHTMLAttributes, type ButtonHTMLAttributes, type CSSProperties, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";

import { Mono, useI18n } from "../i18n/index.tsx";
import { FLIPPED, ICONS, type IconName } from "./icons.ts";

export { Mono };
/** "Radwerk · Karlstr. 12 · 0341 0000 42": each piece runs its own way, or an Arabic line turns a phone number round. */
export const Pieces = ({ rows }: { rows: readonly (string | null)[] }) => <>{rows.filter((x): x is string => x !== null && x !== "").map((x, i) => <Fragment key={i}>{i === 0 ? null : " · "}<bdi>{x}</bdi></Fragment>)}</>;
export type { IconName };
export type Tone = "n" | "accent" | "pos" | "warn" | "danger" | "info";
export const classes = (...list: (string | false | undefined)[]) => list.filter((c): c is string => typeof c === "string" && c !== "").join(" ");

export function Icon({ name, size = 18, className, style }: { name: IconName; size?: number; className?: string; style?: CSSProperties }) {
  const Glyph = ICONS[name];
  return <Glyph size={size} strokeWidth={2} aria-hidden="true" className={className} style={{ flexShrink: 0, display: "block", ...style }} {...(FLIPPED.has(name) ? { "data-flip": "" } : {})} />;
}

export interface BtnProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** `main`: the one act of the page. `quiet`: no frame. */
  kind?: "plain" | "main" | "quiet";
  /** For gloves: 52 px. `big`: the page's main act, 56 px. */
  size?: "plain" | "glove" | "big";
  icon?: IconName;
  /** The press is on its way: a second one does nothing. */
  busy?: boolean;
  wide?: boolean;
}
export function Btn({ kind = "plain", size = "plain", icon, busy = false, wide = false, className, children, type = "button", disabled, style, ...rest }: BtnProps) {
  return (
    <button type={type} className={classes("btn", kind === "main" && "p", kind === "quiet" && "q", size === "glove" && "t52", size === "big" && "big", className)} disabled={disabled === true || busy} {...(busy ? { "aria-busy": true } : {})} style={wide ? { width: "100%", ...style } : style} {...rest}>
      {busy ? <Icon name="loader-circle" className="spin" /> : icon !== undefined ? <Icon name={icon} size={size === "big" ? 22 : 18} /> : null}
      {children !== undefined ? <span>{children}</span> : null}
    </button>
  );
}
export const IconBtn = ({ icon, label, quiet = false, size = 20, className, ...rest }: { icon: IconName; label: string; quiet?: boolean; size?: number } & ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button type="button" className={classes("btn sq", quiet && "q", className)} aria-label={label} {...rest}>
    <Icon name={icon} size={size} />
  </button>
);
/** A link inside the app: a real address, opened without leaving the page. */
export function Go({ href, onGo, children, ...rest }: { href: string; onGo: () => void } & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a
      href={href}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        onGo();
      }}
      {...rest}
    >
      {children}
    </a>
  );
}

export const Chip = ({ tone = "n", icon, children }: { tone?: Tone; icon?: IconName; children: ReactNode }) => (
  <span className={`chip t-${tone}`}>
    {icon !== undefined ? <Icon name={icon} size={16} /> : null}
    <span>{children}</span>
  </span>
);
/** A line set apart: what is the matter, why, and what now. A refusal is read out at once. */
/** A row of tabs wider than the screen begins at the one that is open. */
export function useInSight(open: string): (row: HTMLElement | null) => void {
  return useCallback((row) => {
    const show = () => {
      const here = row?.querySelector(`[aria-current="page"]`);
      if (row === null || here === null || here === undefined) return;
      const [all, one] = [row.getBoundingClientRect(), here.getBoundingClientRect()];
      if (one.left < all.left) row.scrollLeft -= all.left - one.left;
      else if (one.right > all.right) row.scrollLeft += one.right - all.right;
    };
    show();
    // The words are as wide as they stay only once their letters are there.
    if (row !== null) void document.fonts?.ready.then(show);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- another tab that opens is what calls it again
  }, [open]);
}
export function Say({ tone, icon, title, children, act }: { tone: Exclude<Tone, "accent">; icon: IconName; title?: ReactNode; children?: ReactNode; act?: ReactNode }) {
  return (
    <div className={`say ${tone}`} role={tone === "danger" ? "alert" : "status"}>
      <Icon name={icon} size={20} />
      <div className="grow">
        {title !== undefined ? <b>{title}</b> : null}
        {title !== undefined && children !== undefined ? " " : null}
        {children}
      </div>
      {act}
    </div>
  );
}

export const initialsOf = (name: string): string => name.split(/\s+/).filter((w) => w !== "").map((w) => w[0]!).slice(0, 2).join("").toUpperCase();
export const Initials = ({ name, size = 32 }: { name: string; size?: number }) => (
  <span className="ini" title={name} aria-hidden="true" style={{ width: size, height: size }}>
    {initialsOf(name)}
  </span>
);

export const Card = ({ title, sub, right, children, style, className }: { title?: ReactNode; sub?: ReactNode; right?: ReactNode; children: ReactNode; style?: CSSProperties; className?: string }) => (
  <section className={classes("card pad", className)} style={style}>
    {title !== undefined ? (
      <div className="head">
        <h2 className="grow">
          {title}
          {sub !== undefined ? <span className="mut" style={{ font: "400 15px/1.3 var(--font-text)" }}> {sub}</span> : null}
        </h2>
        {right}
      </div>
    ) : null}
    {children}
  </section>
);
export const Empty = ({ children, act }: { children: ReactNode; act?: ReactNode }) => (
  <div className="empty">
    <p>{children}</p>
    {act}
  </div>
);
/** Rows with a line between them. */
export const Rows = ({ children }: { children: readonly ReactNode[] }) => (
  <ul className="rows">
    {children.map((c, i) => (
      <li key={i}>{c}</li>
    ))}
  </ul>
);
export interface Head {
  label: ReactNode;
  end?: boolean;
}
export const Table = ({ heads, rows, label }: { heads: readonly Head[]; rows: readonly { key: string; cells: readonly ReactNode[] }[]; label?: string }) => (
  <table className="tbl" aria-label={label}>
    <thead>
      <tr>
        {heads.map((h, i) => (
          <th key={i} scope="col" className={h.end === true ? "end" : undefined}>
            {h.label}
          </th>
        ))}
      </tr>
    </thead>
    <tbody>
      {rows.map((r) => (
        <tr key={r.key}>
          {r.cells.map((c, i) => (
            <td key={i} className={heads[i]?.end === true ? "end" : undefined}>
              {c}
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  </table>
);

// ── what is typed and picked ──
export interface FieldProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
}
type Tied = { id: string; "aria-describedby"?: string; "aria-invalid"?: true };
/** A label, its control, and the hint or the problem under it, tied together for a reader. */
export function Field({ label, hint, error, children }: FieldProps & { children: (props: Tied) => ReactNode }) {
  const id = useId();
  const bad = error !== undefined && error !== null && error !== false;
  const said = bad || (hint !== undefined && hint !== null);
  return (
    <div className="fld">
      <label htmlFor={id}>{label}</label>
      {children({ id, ...(said ? { "aria-describedby": `${id}-h` } : {}), ...(bad ? { "aria-invalid": true as const } : {}) })}
      {bad ? (
        <span className="err" id={`${id}-h`}>
          <Icon name="circle-alert" />
          <span>{error}</span>
        </span>
      ) : said ? (
        <span className="hint" id={`${id}-h`}>
          {hint}
        </span>
      ) : null}
    </div>
  );
}
export const TextField = ({ label, hint, error, mono = false, style, ...rest }: FieldProps & { mono?: boolean } & InputHTMLAttributes<HTMLInputElement>) => (
  <Field label={label} hint={hint} error={error}>
    {/* A sum, a phone number and an address of the net run from left to right in every language. */}
    {(p) => <input dir={mono || ["tel", "email", "url"].includes(rest.type ?? "") ? "ltr" : undefined} style={mono ? { font: "500 18px/1 var(--font-mono)", ...style } : style} {...rest} {...p} />}
  </Field>
);
export const TextArea = ({ label, hint, error, ...rest }: FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <Field label={label} hint={hint} error={error}>
    {(p) => <textarea rows={3} {...rest} {...p} />}
  </Field>
);
export const SelectField = ({ label, hint, error, options, ...rest }: FieldProps & { options: readonly { value: string; label: string }[] } & SelectHTMLAttributes<HTMLSelectElement>) => (
  <Field label={label} hint={hint} error={error}>
    {(p) => (
      <select {...rest} {...p}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    )}
  </Field>
);
export const Tick = ({ on, onChange, label, sub, disabled }: { on: boolean; onChange: (on: boolean) => void; label: ReactNode; sub?: ReactNode; disabled?: boolean }) => (
  <label className="tick">
    <input type="checkbox" className="vh" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    <span className={classes("box", on && "on")} aria-hidden="true">
      {on ? <Icon name="check" /> : null}
    </span>
    <span>
      {label}
      {sub !== undefined ? <span className="hint" style={{ display: "block", fontWeight: 400 }}>{sub}</span> : null}
    </span>
  </label>
);
/** One of several, or some of them, as a button that stays pressed. */
export const Pick = ({ on, onPick, icon, children, size = "glove", className }: { on: boolean; onPick: () => void; icon?: IconName; children: ReactNode; size?: BtnProps["size"]; className?: string }) => (
  <Btn size={size} icon={on ? "check" : icon} aria-pressed={on} className={classes(on && "on", className)} onClick={onPick}>
    {children}
  </Btn>
);
export interface Choice<V extends string> {
  value: V;
  label: ReactNode;
  sub?: ReactNode;
  icon?: IconName;
}
export function Choose<V extends string>({ label, list, value, onPick, cols = list.length, stack = false }: { label?: ReactNode; list: readonly Choice<V>[]; value: V | null; onPick: (v: V) => void; cols?: number; stack?: boolean }) {
  return (
    <fieldset>
      {label !== undefined ? <legend className="lbl">{label}</legend> : null}
      <div className={classes("choices", stack && "stack")} style={{ "--cols": stack ? 1 : cols } as CSSProperties}>
        {list.map((c) => (
          <Pick key={c.value} on={c.value === value} icon={c.icon} onPick={() => onPick(c.value)}>
            {c.label}
            {c.sub !== undefined ? <span className="sm" style={{ display: "block", fontWeight: 400 }}>{c.sub}</span> : null}
          </Pick>
        ))}
      </div>
    </fieldset>
  );
}
/** A few ways of looking at one page, side by side. */
export const Segments = <V extends string>({ label, list, value, onPick }: { label: string; list: readonly Choice<V>[]; value: V; onPick: (v: V) => void }) => (
  <div className="seg" role="group" aria-label={label}>
    {list.map((c) => (
      <button key={c.value} type="button" aria-pressed={c.value === value} onClick={() => onPick(c.value)}>
        {c.icon !== undefined ? <Icon name={c.icon} size={16} /> : null}
        {c.label}
      </button>
    ))}
  </div>
);
/** A question answered with yes or no, and what the answer opens below it. Unanswered is neither. */
export function YesNo({ question, value, onAnswer, children }: { question: string; value: boolean | null; onAnswer: (yes: boolean) => void; children?: ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="ask">
      <div className="row" role="group" aria-label={question}>
        <span className="grow">{question}</span>
        <Pick on={value === true} className="yn" onPick={() => onAnswer(true)}>{t("common.yes")}</Pick>
        <Pick on={value === false} className="yn" onPick={() => onAnswer(false)}>{t("common.no")}</Pick>
      </div>
      {children}
    </div>
  );
}
