/**
 * Undo and redo, the parts without React: which steps announce themselves with a message, and where “Zeigen” leads.
 *
 * The history itself lives in the project file (`packages/core/src/db/history.ts`) and belongs to the whole project,
 * not to a session. The UI knows only the label of the top step in each direction and a counter. The main process
 * assigns the labels when a call registers with `undoable(…)` (`apps/desktop/src/main/ipc/`); they are German
 * sentences so far (keys instead of sentences come with the stage “Englisch”), and `NOTIFY` must match them literally.
 */
import type { HistoryTarget, SessionView } from "../../shared/api.ts";

/** Steps after which a message with “Rückgängig” appears: the message replaces asking beforehand. */
const NOTIFY: ReadonlySet<string> = new Set([
  "Quelle entfernt",
  "Zeitbelege neu gelesen",
  "Bestätigungen entfernt",
  "Anker entfernt",
  "Anker gesetzt",
  "Anker geändert",
  "Vorschlag übernommen",
  "Lage bestätigt",
  "Zeitbeleg gelöscht",
  "Tagebucheintrag gelöscht",
  "Notiz gelöscht",
  "Geräte zusammengeführt",
  "Widerspruch entschieden",
  "Widerspruch neu entschieden",
  "Widersprüche entschieden",
  "Entscheidung zurückgenommen",
]);

/**
 * Whether a new step with this label shows a message.
 *
 * @param label Label of the step; often with an addition after a colon (“Lage bestätigt: F-003”), which does not count.
 */
export function notifies(label: string): boolean {
  return NOTIFY.has(label.split(":")[0]!);
}

/** Where a step changed something: a room of the open session and the spot in it, as the address carries it. */
export interface ShownPlace {
  room: string;
  search: { source: string; at?: number };
}

/**
 * Reads the spot out of the raw values after the `?` of a room's address: a source and, in a recording or note, the
 * time in it. Whatever does not fit is dropped.
 */
export function readSpot(search: Record<string, unknown>): Partial<ShownPlace["search"]> {
  return {
    ...(typeof search.source === "string" ? { source: search.source } : undefined),
    ...(typeof search.at === "number" ? { at: search.at } : undefined),
  };
}

/** The room in which each kind of change is looked at. */
const ROOM_OF: Record<HistoryTarget["kind"], string> = {
  line: "transcription",
  note: "transcription",
  diary: "timeline",
  source: "material",
};

/**
 * Where “Zeigen” leads after undoing or redoing a step.
 *
 * @param target What the main process names as the changed spot; `null` if the step has none.
 * @param view The open session's view after the step; `null` when no session is open.
 * @returns The place, or `null` if the spot is not in the open session (the history spans the whole project).
 */
export function placeOfTarget(target: HistoryTarget | null, view: SessionView | null): ShownPlace | null {
  if (!target || !view?.rows.some((row) => row.id === target.sourceId)) return null;
  return {
    room: ROOM_OF[target.kind],
    search: target.atMs === undefined ? { source: target.sourceId } : { source: target.sourceId, at: target.atMs },
  };
}
