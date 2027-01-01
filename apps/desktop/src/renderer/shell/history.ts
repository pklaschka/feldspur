/**
 * Undo and redo, the parts without React: which steps announce themselves with a message, and where “Zeigen” leads.
 *
 * The history itself lives in the project file (`packages/core/src/db/history.ts`) and belongs to the whole project,
 * not to a session. The UI knows only the label of the top step in each direction and a counter. The main process
 * assigns the labels when a call registers with `handleUndoableChange(…)` (`apps/desktop/src/main/ipc/`). The names of
 * the steps that announce themselves are shared with it (`shared/steps.ts`).
 */
import type { HistoryTarget, SessionView } from "../../shared/api/index.ts";
import { NOTIFYING_STEP } from "../../shared/steps.ts";
import type { DiaryTaskSearch } from "../rooms/timeline/index.ts";
import { getRoomPlace, type JumpTargetSearch, type RoomPlace } from "./search/index.ts";

/**
 * Where a step changed something: a place in the open session (room, and task where the room has tasks) and the jump
 * target in it. A scan page is a jump target only the task “Tagebuch” knows (`?scan=&scanPageIndex=`), so it is kept
 * beside the jump target of every room.
 */
export type ShownPlace = RoomPlace & { search: JumpTargetSearch & Pick<DiaryTaskSearch, "scan" | "scanPageIndex"> };

/** The names of the steps after which a message with “Rückgängig” appears, as the main process assigns them. */
const NOTIFYING_STEP_NAMES: ReadonlySet<string> = new Set(Object.values(NOTIFYING_STEP));

/**
 * Whether a new step with this label shows a message.
 *
 * @param label Label of the step; often with an addition after a colon (“Lage bestätigt: F-003”), which does not count.
 */
export function showsUndoMessage(label: string): boolean {
  return NOTIFYING_STEP_NAMES.has(getStepName(label));
}

/**
 * The name of a step: its label without the addition after a colon (“Vorschlag übernommen: Handy” → “Vorschlag
 * übernommen”).
 */
export function getStepName(label: string): string {
  return label.split(":")[0]!;
}

/**
 * Where “Zeigen” leads after undoing or redoing a step.
 *
 * @param target What the main process names as the changed jump target; `null` if the step has none.
 * @param sessionView The open session's view after the step; `null` when no session is open.
 * @returns The place, or `null` if the jump target is not in the open session (the history spans the whole project) or
 *   no longer there (an entry whose creation was undone).
 */
export function findShownPlace(target: HistoryTarget | null, sessionView: SessionView | null): ShownPlace | null {
  if (!target || !sessionView) return null;
  // A scan page is no jump target the search finds (`JumpTargetKind`): its place is the task “Tagebuch”, where it is
  // shown.
  if (target.kind === "scanPage") {
    const isScanPageThere = sessionView.scanPages.some(
      (scanPage) => scanPage.sourceId === target.sourceId && scanPage.scanPageIndex === target.scanPageIndex,
    );
    return isScanPageThere
      ? { room: "timeline", task: "diary", search: { scan: target.sourceId, scanPageIndex: target.scanPageIndex } }
      : null;
  }
  // A decision on a contradiction or an uncertain position: its point in the task “Zu entscheiden” (`?source=` is the
  // decision point shown there), where it can be decided again.
  if (target.kind === "decision") {
    const isSourceThere = sessionView.sources.some((source) => source.id === target.sourceId);
    return isSourceThere ? { room: "timeline", task: "decisions", search: { source: target.sourceId } } : null;
  }
  // What can be undone about a diary entry is mostly its frame and time, so its place is the task “Tagebuch”, unlike
  // that of a search hit in its text. The entry itself, in the same form as the search names it (`toJumpTargetSearch`
  // in `search.ts`); also one without a scan, and none that the step took away.
  if (target.kind === "diaryEntry") {
    const isDiaryEntryThere = sessionView.diaryEntries.some((diaryEntry) => diaryEntry.id === target.diaryEntryId);
    return isDiaryEntryThere ? { room: "timeline", task: "diary", search: { diaryEntry: target.diaryEntryId } } : null;
  }
  if (!sessionView.sources.some((source) => source.id === target.sourceId)) return null;
  const { sourceId: source, atMediaMs: at } = target;
  return { ...getRoomPlace(target.kind), search: at === undefined ? { source } : { source, at } };
}
