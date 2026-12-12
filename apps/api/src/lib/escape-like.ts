// Parameters stop SQL injection, but inside a LIKE pattern % and _ are still
// wildcards. Escape them (and the escape char itself) so user text is literal.
export function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (c) => `\\${c}`);
}
