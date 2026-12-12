/** Joins class names and leaves out what is not set, so variants read as a list instead of nested templates. */
export function joinClassNames(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}
