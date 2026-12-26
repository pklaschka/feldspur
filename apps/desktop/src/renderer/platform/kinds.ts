/**
 * The kinds of sources as every part of the UI draws them. They are values of the project's state, and both the rooms
 * and “Projekt und Datensatz” show them, so the table lives here and not in one of the two.
 */
import type { SourceKind } from "@feldspur/core";

/**
 * The icon that stands for a kind of source, for a file or for a device that mostly holds this kind. The values are
 * names of `Icon` in `ui`; `platform` does not know `ui`, so the type is checked where an icon is drawn.
 */
export const SOURCE_KIND_ICON = {
  video: "video",
  audio: "mic",
  photo: "camera",
  diary: "book",
  note: "file",
  gps: "file",
  other: "file",
} as const satisfies Record<SourceKind, string>;
