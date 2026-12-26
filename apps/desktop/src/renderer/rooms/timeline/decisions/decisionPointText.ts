/**
 * Words the list of decision points and the sidebar of a conflict share: counts of files and times of day.
 */
import type { I18n } from "@lingui/core";
import { msg, plural } from "@lingui/core/macro";
import { toPlainTimeString, type PlainDateTimeMs } from "@feldspur/core/time";
import type { SourceView } from "../../../../shared/api.ts";
import { SOURCE_KIND_COUNT } from "../../../i18n/index.ts";

/**
 * A count of files in words: by their kind when all are of one (“9 Fotos”, “40 Videos”), else “12 Dateien”.
 *
 * @param sources The files counted; at least one.
 */
export function formatFileCount(sources: readonly Pick<SourceView, "sourceKind">[], i18n: I18n): string {
  const fileCount = sources.length;
  const firstSourceKind = sources[0]?.sourceKind;
  if (firstSourceKind !== undefined && sources.every((source) => source.sourceKind === firstSourceKind))
    return i18n._(SOURCE_KIND_COUNT[firstSourceKind](fileCount));
  return i18n._(
    msg({
      comment:
        "A count of files of mixed kinds in the list of decision points (task “Zu entscheiden”) in the room “Zeitachse”",
      message: plural(fileCount, { one: "# Datei", other: "# Dateien" }),
    }),
  );
}

/** A time of day with seconds, as the evidence of a decision point names it: “10:24:12”. */
export function toPlainTimeStringWithSeconds(plainDateTimeMs: PlainDateTimeMs): string {
  return toPlainTimeString(plainDateTimeMs, { smallestUnit: "second" });
}
