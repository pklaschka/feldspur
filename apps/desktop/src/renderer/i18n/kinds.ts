/**
 * The words for the kinds of sources, with their count. Several modules list files per kind (the room “Material”,
 * the message after a clock was synced on the timeline), and rooms do not know each other, so the words live here.
 * The icons of the kinds are `SOURCE_KIND_ICON` in `platform`.
 */
import type { MessageDescriptor } from "@lingui/core";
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

/** The kinds of sources in the order a list of counts names them. */
export const SOURCE_KINDS = Object.keys(SOURCE_KIND_COUNT) as SourceKind[];
