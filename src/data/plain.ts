/** What Adminium takes in a field that somebody outside the company writes: words and some digits, no address of any kind. */
export function plainEnough(text: string, digits: number): boolean {
  return /^[\p{L}\p{M}\p{Nd} \n.,'’()&\-!?:;"¿¡«»„“”，。、！？：；「」『』・،؛؟]*$/u.test(text) && (text.match(/\p{Nd}/gu)?.length ?? 0) <= digits && !/www\./i.test(text);
}
