/**
 * Where the handbook (= „Handbuch“, the guide for people who use Feldspur) lives on the web. The start page and the
 * help menu link into it; both build their address here, so the address is written once.
 */

/** Permanent address of the handbook (a PURL, so it outlives a move of the site). */
const HANDBOOK = "https://purl.archive.org/feldspur";

/**
 * Address of a section of the handbook.
 *
 * @param anchor Id of the section's heading as Quarto writes it, such as `sec-erste-schritte`.
 */
export function getHandbookSectionUrl(anchor: string): string {
  return `${HANDBOOK}#${anchor}`;
}
