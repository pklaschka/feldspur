/**
 * Which session an export belongs to, written into the export itself: session transcript (.docx) and document variables
 * (.xlsx), the two Office files every export contains, carry the session's id as a custom document property. Word and
 * Excel show it only under the file's extended properties and keep it when saving. The id is random and says nothing
 * about persons or content.
 *
 * Context: two projects can export a session of the same day and title into the same export folder, for example a team
 * on a network drive. By the names of the files they could not be told apart; the app asks here before it writes into a
 * folder (`apps/desktop/src/main/export/export-folder.ts`). Exports up to v0.5.0 do not carry the property.
 */
import { join } from "node:path";
import type { Id } from "@feldspur/core";
import { FILE_NAME_BY_EXPORT_FILE_KIND } from "./export-names.ts";
import { findZipEntry } from "./documents/index.ts";

/** A custom property of an Office file. */
export interface DocumentProperty {
  name: string;
  value: string;
}

/** Name of the custom document property that holds the session's id. */
const SESSION_PROPERTY_NAME = "Feldspur-Einsatz";

/** The value of the session property in the custom properties of an Office file, whatever prefix the types have. */
const SESSION_PROPERTY_VALUE = new RegExp(`name="${SESSION_PROPERTY_NAME}"[^>]*>\\s*<(?:\\w+:)?lpwstr>([^<]*)<`);

/** The property that says which session a file was exported from. */
export function getSessionProperty(sessionId: Id): DocumentProperty {
  return {
    name: SESSION_PROPERTY_NAME,
    value: sessionId,
  };
}

/** Whether an Office file says that it was exported from a session. */
export function hasSessionProperty(path: string): boolean {
  return findSessionId(path) !== null;
}

/**
 * The sessions from which the files of an export in a folder say they come. Usually one; none for an export up to
 * v0.5.0, or if there is no export with this name.
 *
 * @param baseName Common name prefix of the export's files (`getBaseName`).
 */
export function getExportSessionIds(folder: string, baseName: string): Set<Id> {
  const fileNames = [
    FILE_NAME_BY_EXPORT_FILE_KIND.sessionTranscript(baseName),
    FILE_NAME_BY_EXPORT_FILE_KIND.documentVariables(baseName),
  ];
  return new Set(fileNames.flatMap((fileName) => findSessionId(join(folder, fileName)) ?? []));
}

/** The session an Office file was exported from; null if it does not say, or cannot be read. */
function findSessionId(path: string): Id | null {
  const customProperties = findZipEntry(path, "docProps/custom.xml")?.toString("utf8");
  return (customProperties && SESSION_PROPERTY_VALUE.exec(customProperties)?.[1]) || null;
}
