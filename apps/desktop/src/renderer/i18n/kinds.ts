/**
 * The words for the kinds of sources, for one file and with their count. Several modules list files per kind (the room “Material”,
 * the message after a clock was synced on the timeline), and rooms do not know each other, so the words live here.
 * The icons of the kinds are `SOURCE_KIND_ICON` in `platform`.
 */
import type { I18n, MessageDescriptor } from "@lingui/core";
import { msg, plural } from "@lingui/core/macro";
import type { SourceKind } from "@feldspur/core";

/**
 * A count of files of one kind in words, such as “5 Fotos”, as one item of a list of counts per kind (the files of a
 * device, what was collected, what moved after a clock was synced); shown with `i18n._(…)`. Files of no known kind
 * are “weitere Dateien”: the files beside the counted kinds.
 *
 * @param fileCount How many files of this kind there are.
 */
export const SOURCE_KIND_COUNT = {
  // lingui-set comment="A count of files of one kind, one item of a list of such counts (“2 Videos, 5 Fotos”)"
  video: (fileCount) => msg`${plural(fileCount, { one: "# Video", other: "# Videos" })}`,
  audio: (fileCount) => msg`${plural(fileCount, { one: "# Tonaufnahme", other: "# Tonaufnahmen" })}`,
  photo: (fileCount) => msg`${plural(fileCount, { one: "# Foto", other: "# Fotos" })}`,
  diary: (fileCount) => msg`${plural(fileCount, { one: "# Tagebuchscan", other: "# Tagebuchscans" })}`,
  note: (fileCount) => msg`${plural(fileCount, { one: "# Notiz", other: "# Notizen" })}`,
  gps: (fileCount) => msg`${plural(fileCount, { one: "# GPS-Spur", other: "# GPS-Spuren" })}`,
  other: (fileCount) => msg`${plural(fileCount, { one: "# weitere Datei", other: "# weitere Dateien" })}`,
  // lingui-reset
} as const satisfies Record<SourceKind, (fileCount: number) => MessageDescriptor>;

/** What one file of each kind is called, for a place that names the kind of a single file; shown with `i18n._(…)`. */
export const SOURCE_KIND_NAME = {
  // lingui-set comment="What kind of file one file of a session is, in the list of its details"
  video: msg`Video`,
  audio: msg`Tonaufnahme`,
  photo: msg`Foto`,
  diary: msg`Tagebuchscan`,
  note: msg`Notiz`,
  gps: msg`GPS-Spur`,
  other: msg`Andere Datei`,
  // lingui-reset
} as const satisfies Record<SourceKind, MessageDescriptor>;

/** The kinds of sources in the order a list of counts names them. */
export const SOURCE_KINDS = Object.keys(SOURCE_KIND_COUNT) as SourceKind[];

/**
 * A count of files in words: by their kind when all are of one (“3 Fotos”, “40 Videos”), else “12 Dateien”.
 *
 * @param sources The files counted; at least one.
 */
export function formatFileCount(sources: readonly { sourceKind: SourceKind }[], i18n: I18n): string {
  const fileCount = sources.length;
  const firstSourceKind = sources[0]?.sourceKind;
  if (firstSourceKind !== undefined && sources.every((source) => source.sourceKind === firstSourceKind))
    return i18n._(SOURCE_KIND_COUNT[firstSourceKind](fileCount));
  return i18n._(
    msg({
      comment:
        "A count of files of mixed kinds, such as what a drag carries, what a folded device holds or what a decision is about; stands inside other sentences",
      message: plural(fileCount, { one: "# Datei", other: "# Dateien" }),
    }),
  );
}
