/**
 * The words for the kinds of sources, with their count. Several modules list files per kind (the room “Material”,
 * the message after a clock was synced on the timeline), and rooms do not know each other, so the words live here.
 * The icons of the kinds are `KIND_ICON` in `platform`.
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg, plural } from "@lingui/core/macro";
import type { SourceKind } from "@feldspur/core";

/**
 * A count of files of one kind in words, such as “5 Fotos”, as one item of a list of counts per kind (the files of a
 * device, what was collected, what moved after a clock was synced); shown with `i18n._(…)`. Files of no known kind
 * are “weitere Dateien”: the files beside the counted kinds.
 *
 * @param count How many files of this kind there are.
 */
export const KIND_COUNT = {
  // lingui-set comment="A count of files of one kind, one item of a list of such counts (“2 Videos, 5 Fotos”)"
  video: (count) => msg`${plural(count, { one: "# Video", other: "# Videos" })}`,
  audio: (count) => msg`${plural(count, { one: "# Tonaufnahme", other: "# Tonaufnahmen" })}`,
  photo: (count) => msg`${plural(count, { one: "# Foto", other: "# Fotos" })}`,
  diary: (count) => msg`${plural(count, { one: "# Tagebuchscan", other: "# Tagebuchscans" })}`,
  note: (count) => msg`${plural(count, { one: "# Notiz", other: "# Notizen" })}`,
  gps: (count) => msg`${plural(count, { one: "# GPS-Spur", other: "# GPS-Spuren" })}`,
  other: (count) => msg`${plural(count, { one: "# weitere Datei", other: "# weitere Dateien" })}`,
  // lingui-reset
} as const satisfies Record<SourceKind, (count: number) => MessageDescriptor>;

/** The kinds of sources in the order a list of counts names them. */
export const KINDS = Object.keys(KIND_COUNT) as SourceKind[];
