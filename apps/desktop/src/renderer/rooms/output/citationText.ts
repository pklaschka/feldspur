/**
 * The citation of a place of the session, as the card “Der Ordner steht.” offers it for copying: who made the
 * dataset, the year, the session, the montage ID and the time of day of the place.
 */
import { toPlainTimeString, type PlainDateTimeMs } from "@feldspur/core/time";

/** The places the card “Der Ordner steht.” can cite. */
const CITED_PLACES = {
  /** The place looked at last in the room “Vorschau” since the project was opened. */
  lastViewed: true,
  /** The first line of the session transcript, while no place was looked at. */
  firstLine: true,
} as const satisfies Record<string, true>;
/** The place a citation names (`CITED_PLACES`). */
export type CitedPlace = keyof typeof CITED_PLACES;

/** What a citation is built from. */
export interface CitationParts {
  /** The creators as entered in the details of the dataset: one per line, optionally followed by an ORCID. */
  creators: string | undefined;
  /** Calendar day of the session, "2026-09-14". */
  sessionPlainDateString: string;
  sessionTitle: string;
  montageId: string;
  /** The cited place, as date and time at the session's place; `null`: the citation names none. */
  plainDateTimeMs: PlainDateTimeMs | null;
}

/** An ORCID at the end of a line, bare or as an address, with what separates it from the name. */
const ORCID_PATTERN = /[\s,;]*(?:https?:\/\/orcid\.org\/)?\d{4}-\d{4}-\d{4}-\d{3}[\dX]\s*$/i;

/** The names of the creators as entered, without their ORCIDs; empty lines are left out. */
function getCreatorNames(creators: string | undefined): string[] {
  return (creators ?? "")
    .split("\n")
    .map((line) => line.replace(ORCID_PATTERN, "").trim())
    .filter((creatorName) => creatorName !== "");
}

/**
 * The citation of a place: “{creators} ({year}): {session title}. Einsatztranskript, {montage ID}, {HH:MM:SS}.” The
 * creators stand as entered, separated by “; ”, first and last names are not reordered; if nobody is entered, the
 * citation begins with the title. The word “Einsatztranskript” is the export's own and stays German like the export.
 */
export function formatPlaceCitation(parts: CitationParts): string {
  const creatorNames = getCreatorNames(parts.creators).join("; ");
  const year = parts.sessionPlainDateString.slice(0, 4);
  const lead = creatorNames ? `${creatorNames} (${year}): ${parts.sessionTitle}` : `${parts.sessionTitle} (${year})`;
  const closedLead = /[.!?]$/.test(lead) ? lead : `${lead}.`;
  const place = parts.plainDateTimeMs === null ? "" : `, ${toPlainTimeString(parts.plainDateTimeMs)}`;
  return `${closedLead} Einsatztranskript, ${parts.montageId}${place}.`;
}
