/**
 * The kinds of files as the room “Material” names them: the word with its count (“5 Fotos”). Their icons are
 * `KIND_ICON` in `platform`.
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg, plural } from "@lingui/core/macro";
import type { SourceView } from "../../../shared/api.ts";

type Kind = SourceView["kind"];

/**
 * A count of files of one kind in words, such as “5 Fotos”; shown with `i18n._(…)`.
 *
 * @param count How many files of this kind there are.
 */
export const KIND_COUNT = {
  // lingui-set comment="Part of the line in a device's head that counts its files per kind"
  video: (count) => msg`${plural(count, { one: "# Video", other: "# Videos" })}`,
  audio: (count) => msg`${plural(count, { one: "# Tonaufnahme", other: "# Tonaufnahmen" })}`,
  photo: (count) => msg`${plural(count, { one: "# Foto", other: "# Fotos" })}`,
  diary: (count) => msg`${plural(count, { one: "# Tagebuchscan", other: "# Tagebuchscans" })}`,
  note: (count) => msg`${plural(count, { one: "# Notiz", other: "# Notizen" })}`,
  gps: (count) => msg`${plural(count, { one: "# GPS-Spur", other: "# GPS-Spuren" })}`,
  other: (count) => msg`${plural(count, { one: "# weitere Datei", other: "# weitere Dateien" })}`,
  // lingui-reset
} as const satisfies Record<Kind, (count: number) => MessageDescriptor>;

/** The kinds of files in the order the room names them. */
export const KINDS = Object.keys(KIND_COUNT) as Kind[];
