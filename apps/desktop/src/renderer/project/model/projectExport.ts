/** What the dialog “Alle Einsätze ausgeben” reads from overview and outcome. */
import type { ProjectExportOutcome, SessionInProjectExportOverview } from "../../../shared/api/index.ts";

/** Start of the name of the readme among the files the export wrote on top of the sessions' folders. */
const README_NAME_START = "LIESMICH";

/** Whether this export wrote the readme that describes all sessions. */
export function isReadmeWritten({ files }: ProjectExportOutcome) {
  return files.some((fileName) => fileName.startsWith(README_NAME_START));
}

/** Whether a session has something new to write, so that it can be chosen and is from the start. */
export function isSessionChoosable({ exportState }: SessionInProjectExportOverview): boolean {
  return exportState === "never" || exportState === "stale";
}

/** Adds up what is known of every session; `null` as soon as one value is missing. */
export function sumIfKnown(values: readonly (number | null)[]): number | null {
  return values.reduce<number | null>((sum, value) => (sum === null || value === null ? null : sum + value), 0);
}

/** Whether the export folder could not be used at all, so that no session was begun. */
export function isNotBegun({ exportFolderError, sessions }: ProjectExportOutcome): boolean {
  return exportFolderError !== null && sessions.every(({ outcome }) => outcome.outcomeKind === "pending");
}
