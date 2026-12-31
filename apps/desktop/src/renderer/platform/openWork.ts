/**
 * The shape of what a room reports as still to be done in a session (the list “Offen” in the session's header). Each
 * room names its open work items itself (`RoomEntry.getOpenWorkGroups` in `shell/rooms.ts`), because the rooms do not
 * know each other; `shell` puts the groups together and counts them. The shape lives here, where every room and `shell`
 * may reach it.
 */
import type { I18n, MessageDescriptor } from "@lingui/core";
import type { ToOptions } from "@tanstack/react-router";
import type { ExportStatus } from "../../shared/api/index.ts";

/**
 * One open work item (= „offene Aufgabe“) of the list “Offen”: a sentence and the link that leads to the exact place
 * where it is done.
 */
export interface OpenWorkItem {
  /** Stays the same while the task is open, so the list keeps its rows; unique within the session. */
  id: string;
  /**
   * The sentence, untranslated, with its values (“<0>2</0> Originaldateien fehlen, V-04 und V-05”). Numbers and names
   * the sentence stresses stand between `<0>` and `</0>`; they are drawn bold.
   */
  text: MessageDescriptor;
  /**
   * How many things the open work item stands for (two missing originals are two): the header's “10 offen” adds these
   * up. At least 1.
   */
  count: number;
  /** The link at the end of the row (“Originale suchen…”, “Einordnen”) and the address it leads to. */
  action: { label: MessageDescriptor; to: ToOptions };
}

/** The open work items of one part of a room under one heading of the list (“Zeitachse · Tagebuch”). */
export interface OpenWorkGroup {
  /** Unique among all groups of the list; also names the group in tests. */
  id: string;
  /** The heading, untranslated: the room's name, and after a dot the task where the room has tasks. */
  heading: MessageDescriptor;
  /** The open work items, never empty: a group without open work items is left out. */
  workItems: OpenWorkItem[];
}

/** What a room may need beyond the session's view to name its open work items. */
export interface OpenWorkContext {
  /** The language of the interface, for numbers written into an open work item's values (“0:12”). */
  locale: string;
  /** The interface's translations, for counts in words written into an open work item's values (“40 Videos”). */
  i18n: I18n;
  /**
   * The session's last export compared with the session now (`getExportStatusQuery`): `null` if there is
   * none in the export folder, `undefined` while it is not known yet (asked, or the question failed).
   */
  exportStatus: ExportStatus | null | undefined;
}

/** How many things the groups stand for together: the number on the button “10 offen”. */
export function countOpenWork(groups: readonly OpenWorkGroup[]): number {
  return groups.reduce(
    (workItemSum, group) => workItemSum + group.workItems.reduce((sum, openWorkItem) => sum + openWorkItem.count, 0),
    0,
  );
}
