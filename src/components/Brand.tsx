/** The company's name; from its second word on in the page's colour. */
export function Brand({ name, className }: { name: string; className?: string }) {
  const [first, ...more] = name.trim().split(/\s+/);
  return <bdi className={className}>{first}{more.length === 0 ? null : <> <span className="more">{more.join(" ")}</span></>}</bdi>;
}
