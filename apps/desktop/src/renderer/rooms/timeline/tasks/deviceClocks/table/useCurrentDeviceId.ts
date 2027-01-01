import { useSearch } from "@tanstack/react-router";
import type { SessionView } from "../../../../../../shared/api/index.ts";
import { findCurrentDeviceId } from "../../../model/index.ts";
import { timeline } from "../../../store.ts";
import { useOpenTask } from "../../../useOpenTask.ts";

/**
 * The device the room sets off while the table of clocks is the thing to work on: its row in the table
 * (`DeviceClockRow`, `aria-current`) and its track on the axis (`TimelineTrack`) stand out together, as in the design
 * (`zeitachse-uebernommen`, `zeitachse-unsicher`). Which device that is, says `findCurrentDeviceId`.
 *
 * @returns `null` when no device is to be looked at in particular, and while something else holds the attention: a
 *   flow in the place of the table (the flow “Anker setzen” sets off its own device's track), another task than
 *   “Uhren”, the panel folded to its header, or a selected file with its sidebar (design `zeitachse-datei`).
 */
export function useCurrentDeviceId(sessionView: SessionView): string | null {
  const justSyncedDeviceIds = timeline.useValue((state) => state.justSyncedDeviceIds);
  const isTableInPanel = timeline.useValue((state) => state.taskPanelFlow === null && !state.isTaskPanelCollapsed);
  const isClocksTaskOpen = useOpenTask() === "clocks";
  const isTableShown = isTableInPanel && isClocksTaskOpen;
  const search: { source?: string } = useSearch({ strict: false });
  const isFileInspected = sessionView.sources.some((source) => source.id === search.source);
  if (!isTableShown || isFileInspected) return null;
  return findCurrentDeviceId(sessionView, justSyncedDeviceIds);
}
