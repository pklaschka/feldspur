/**
 * The shape of what a room reports as still to be done in a session (the list “Offen” in the session's header). Each
 * room names its points itself (`RoomEntry.getOpenPoints` in `shell/rooms.ts`), because the rooms do not know each
 * other; `shell` puts the groups together and counts them. The shape lives here, where every room and `shell` may
 * reach it.
 */
import type { I18n, MessageDescriptor } from "@lingui/core";
import type { ToOptions } from "@tanstack/react-router";
import type { ExportStatus } from "../../shared/api.ts";

/**
 * One point of the list “Offen”: a sentence and the link that leads to the exact place where it is done.
 */
export interface OpenPoint {
  /** Stays the same while the point is open, so the list keeps its rows; unique within the session. */
  id: string;
  /**
   * The sentence, untranslated, with its values (“<0>2</0> Originaldateien fehlen, V-04 und V-05”). Numbers and names
   * the sentence stresses stand between `<0>` and `</0>`; they are drawn bold.
   */
  text: MessageDescriptor;
  /**
   * How many things the point stands for (two missing originals are two): the header's “10 offen” adds these up.
   * At least 1.
   */
  count: number;
  /** The link at the end of the row (“Originale suchen…”, “Einordnen”) and the address it leads to. */
  action: { label: MessageDescriptor; to: ToOptions };
}

/** The points of one part of a room under one heading of the list (“Zeitachse · Tagebuch”). */
export interface OpenPointGroup {
  /** Unique among all groups of the list; also names the group in tests. */
  id: string;
  /** The heading, untranslated: the room's name, and after a dot the task where the room has tasks. */
  heading: MessageDescriptor;
  /** The points, never empty: a group without points is left out. */
  points: OpenPoint[];
}

/** What a room may need beyond the session's view to name its points. */
export interface OpenPointContext {
  /** The language of the interface, for numbers written into a point's values (“0:12”). */
  locale: string;
  /** The interface's translations, for counts in words written into a point's values (“40 Videos”). */
  i18n: I18n;
  /**
   * The session's last export compared with the session now (`getExportStatusQuery`): `null` if never exported,
   * `undefined` while it is not known yet (asked, or the question failed).
   */
  exportStatus: ExportStatus | null | undefined;
}

/** How many things the groups stand for together: the number on the button “10 offen”. */
export function countOpenPoints(groups: readonly OpenPointGroup[]): number {
  return groups.reduce((pointSum, group) => pointSum + group.points.reduce((sum, point) => sum + point.count, 0), 0);
}
