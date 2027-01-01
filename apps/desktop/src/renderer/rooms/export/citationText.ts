/**
 * The citation of a moment of the session, as the card “Der Ordner steht.” offers it for copying: who made the
 * dataset, the year, the session, the montage ID and the time of day of that moment.
 */
import { toPlainTimeString, type PlainDateTimeMs } from "@feldspur/core/time";

/** What a citation is built from. */
export interface CitationParts {
  /** The creators as entered in the details of the dataset: one per line, optionally followed by an ORCID. */
  creators: string | undefined;
  /** Calendar day of the session, "2026-09-14"; `null` while it is not known yet: the citation names no year. */
  sessionPlainDateString: string | null;
  sessionTitle: string;
  montageId: string;
  /** The cited moment, as date and time at the session's place; `null`: the citation names none. */
  plainDateTimeMs: PlainDateTimeMs | null;
}

/** The moments the card “Der Ordner steht.” can cite. */
const CITED_MOMENTS = {
  /** The moment looked at last in the room “Vorschau” since the project was opened. */
  lastViewedInPreview: true,
  /** The first line of the session transcript, while no moment was looked at. */
  firstSessionTranscriptLine: true,
} as const satisfies Record<string, true>;
/** The moment a citation names (`CITED_MOMENTS`). */
export type CitedMoment = keyof typeof CITED_MOMENTS;

/** An ORCID at the end of a line, bare or as an address, with what separates it from the name. */
const ORCID_PATTERN = /[\s,;]*(?:https?:\/\/orcid\.org\/)?\d{4}-\d{4}-\d{4}-\d{3}[\dX]\s*$/i;

/**
 * The citation of a moment: “{creators} ({year}): {session title}. Einsatztranskript, {montage ID}, {HH:MM:SS}.” The
 * creators are written as entered, separated by “; ”, first and last names are not reordered; if nobody is entered, the
 * citation begins with the title. The word “Einsatztranskript” is the export's own and stays German like the export.
 */
export function formatMomentCitation(parts: CitationParts): string {
  const creatorNames = getCreatorNames(parts.creators).join("; ");
  const yearText =
    parts.sessionPlainDateString === null ? "" : ` (${Temporal.PlainDate.from(parts.sessionPlainDateString).year})`;
  const lead = creatorNames ? `${creatorNames}${yearText}: ${parts.sessionTitle}` : `${parts.sessionTitle}${yearText}`;
  const closedLead = /[.!?]$/.test(lead) ? lead : `${lead}.`;
  const momentText = parts.plainDateTimeMs === null ? "" : `, ${toPlainTimeString(parts.plainDateTimeMs)}`;
  return `${closedLead} Einsatztranskript, ${parts.montageId}${momentText}.`;
}

/** The names of the creators as entered, without their ORCIDs; empty lines are left out. */
function getCreatorNames(creators: string | undefined): string[] {
  return (creators ?? "")
    .split("\n")
    .map((line) => line.replace(ORCID_PATTERN, "").trim())
    .filter((creatorName) => creatorName !== "");
}
