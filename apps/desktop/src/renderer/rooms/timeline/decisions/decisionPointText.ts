/**
 * Words the list of points and the sidebar of a contradiction share: counts of files and times of day.
 */
import type { I18n } from "@lingui/core";
import { msg, plural } from "@lingui/core/macro";
import { toPlainTimeString } from "@feldspur/core/time";
import type { SourceView } from "../../../../shared/api.ts";
import { KIND_COUNT } from "../../../i18n/index.ts";

/**
 * A count of files in words: by their kind when all are of one (“9 Fotos”, “40 Videos”), else “12 Dateien”.
 *
 * @param sources The files counted; at least one.
 */
export function formatFileCount(sources: readonly Pick<SourceView, "kind">[], i18n: I18n): string {
  const fileCount = sources.length;
  const firstKind = sources[0]?.kind;
  if (firstKind !== undefined && sources.every((source) => source.kind === firstKind))
    return i18n._(KIND_COUNT[firstKind](fileCount));
  return i18n._(
    msg({
      comment: "A count of files of mixed kinds in the list of points to decide in the room “Zeitachse”",
      message: plural(fileCount, { one: "# Datei", other: "# Dateien" }),
    }),
  );
}

/** A time of day with seconds, as the evidence names it: “10:24:12”. */
export const formatPointTime = (plainDateTimeMs: number): string =>
  toPlainTimeString(plainDateTimeMs, { smallestUnit: "second" });
