/**
 * A count of files in words, for the sentences of the room “Material” that say what a drag carries or a folded device
 * holds.
 */
import type { I18n } from "@lingui/core";
import { msg, plural } from "@lingui/core/macro";
import type { SourceView } from "../../../shared/api.ts";
import { SOURCE_KIND_COUNT } from "../../i18n/index.ts";

/**
 * A count of files in words: by their kind when all are of one (“3 Fotos”, “4 Videos”), else “5 Dateien”.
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
        "A count of files of mixed kinds in the room “Material”: what a drag carries, what a folded device holds",
      message: plural(fileCount, { one: "# Datei", other: "# Dateien" }),
    }),
  );
}
