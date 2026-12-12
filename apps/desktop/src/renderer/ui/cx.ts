/**
 * Joins class names and leaves out what is not set, so variants read as a list instead of nested templates.
 *
 * Deliberately a short name, against the naming rules: `cx` is the common name for this helper (as in clsx), and it
 * appears in many class lists, which stay easier to read with it. If it grows, it may become clsx; keep it small.
 */
export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}
