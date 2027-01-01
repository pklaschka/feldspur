/**
 * The short label of a researcher, such as “TB”: entered by hand or made from the name. It is shown where there is no
 * room for the full name: at a device in the room “Material”, in the list of researchers and in the tables of an export
 * (= „Dabei waren“).
 */
import type { Person } from "./model.ts";

/** At most this many characters: the label is shown in narrow places. */
const SHORT_LENGTH = 4;

/** The short label a person is shown with: the one entered, otherwise the initials of the name. */
export function getPersonShort(person: Pick<Person, "name" | "short">): string {
  return person.short || getInitials(person.name);
}

/**
 * The short label Feldspur suggests for a name: the initials of its words, such as “TB” for “Testperson B”.
 *
 * @returns Up to `SHORT_LENGTH` capital letters; empty for a name without letters or digits.
 */
export function getInitials(name: string): string {
  // Per word its first letter or digit: “(Gast)” gives “G”, punctuation alone gives nothing.
  const firsts = name.split(/[\s-]+/).flatMap((word) => word.match(/[\p{L}\p{N}]/u) ?? []);
  return clipShort(firsts.join("").toLocaleUpperCase());
}

/** At most `SHORT_LENGTH` characters, counted as people see them, so no letter is cut in half. */
export function clipShort(text: string) {
  return [...text].slice(0, SHORT_LENGTH).join("");
}
