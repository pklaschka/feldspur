/**
 * The short label of a researcher, such as “TB”: entered by hand or made from the name. It stands where the full name
 * has no room: at a device in the room “Material” and in the list of researchers.
 */
import type { Person } from "@feldspur/core";

/** At most this many characters: the label stands in narrow places. */
export const SHORT_LENGTH = 4;

/**
 * The short label Feldspur suggests for a name: the initials of its words, such as “TB” for “Testperson B”.
 *
 * @returns Up to `SHORT_LENGTH` capital letters; empty for a name without letters or digits.
 */
export function initials(name: string): string {
  const words = name.split(/[\s-]+/).filter(Boolean);
  return words
    .map((word) => [...word][0]!.toLocaleUpperCase())
    .join("")
    .slice(0, SHORT_LENGTH);
}

/** The short label a person is shown with: the one entered, otherwise the initials of the name. */
export function shortOf(person: Pick<Person, "name" | "short">): string {
  return person.short || initials(person.name);
}
