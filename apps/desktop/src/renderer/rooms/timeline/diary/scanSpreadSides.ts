/**
 * Which part of a scan page that shows a double page is in view (“Beide Seiten | Links | Rechts”): the switch in
 * `ScanPageToolbar` and what `ScanPageCanvas` draws for it.
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

/** What `SCAN_SPREAD_SIDES` holds for one choice. */
interface ScanSpreadSideTexts {
  /** The choice in the switch. */
  label: MessageDescriptor;
  /** The note over the scan while one half is shown in full width; `null` for the whole double page. */
  note: MessageDescriptor | null;
}

/** The parts of a double page that can be shown, in the order of the switch. */
export const SCAN_SPREAD_SIDES = {
  /** The whole scan page, fitted into the space: both pages of the notebook side by side. */
  both: {
    label: msg({
      comment: "Choice of the switch above a scanned double page of the diary: show both pages of the notebook",
      message: "Beide Seiten",
    }),
    note: null,
  },
  /** The left half in the full width; the rest scrolls vertically. */
  left: {
    label: msg({
      comment: "Choice of the switch above a scanned double page of the diary: show only the left page, larger",
      message: "Links",
    }),
    note: msg`Linke Seite in voller Breite. Nach unten rollen für den Rest.`,
  },
  /** The right half in the full width; the rest scrolls vertically. */
  right: {
    label: msg({
      comment: "Choice of the switch above a scanned double page of the diary: show only the right page, larger",
      message: "Rechts",
    }),
    note: msg`Rechte Seite in voller Breite. Nach unten rollen für den Rest.`,
  },
} as const satisfies Record<string, ScanSpreadSideTexts>;

/** A part of a double page that can be shown: a key of `SCAN_SPREAD_SIDES`. */
export type ScanSpreadSide = keyof typeof SCAN_SPREAD_SIDES;
