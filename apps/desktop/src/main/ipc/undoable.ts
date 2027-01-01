/**
 * Registering IPC calls that change data: every call is an undo step and a row in the change log
 * (`packages/core/src/db/history.ts`). The files in this folder use this instead of `ipcMain.handle` as soon as a call
 * writes to the project; the one exception is work state, which is no step (`History.saveWorkState`). Like `handle`,
 * both are typed by their channel against `FeldspurApi`.
 */
import { resolveTimeline, type Id, type PlainDateTimeMs, type ProjectStore } from "@feldspur/core";
import { handle } from "./handle.ts";
import { updateSessionDateFromMaterial } from "../time-evidence/index.ts";
import { getSessionView } from "../view/index.ts";
import type { CallArgs, CallChannel, CallReply, SessionView } from "../../shared/api/index.ts";
import { requireStore } from "../open-project.ts";

/** A channel whose call replies with the new view of the changed session: its reply type takes a `SessionView`. */
type SessionChangeChannel = { [C in CallChannel]: SessionView extends CallReply<C> ? C : never }[CallChannel];

/**
 * Register an IPC call that changes data, as one undo step with the label `label`. Whatever `handler` returns goes back
 * to the UI; if it builds a view as well, that happens in the same step, which does no harm because it writes nothing.
 */
export function handleUndoableChange<C extends CallChannel>(
  channel: C,
  /** Label in the history; a function if it should name the affected source (read before the change). */
  label: string | ((store: ProjectStore, ...args: CallArgs<C>) => string),
  handler: (event: Electron.IpcMainInvokeEvent, ...args: CallArgs<C>) => CallReply<C>,
): void {
  handle(channel, (event, ...args) => {
    const store = requireStore();
    const text = typeof label === "string" ? label : label(store, ...args);
    return store.history.record(text, () => handler(event, ...args));
  });
}

/**
 * Register an IPC call that changes one session, as one undo step: `change` returns the id of the changed session, and
 * the UI gets that session's new view as the reply (what `useSessionChangeMutation` in the renderer expects). The most
 * common form of `handleUndoableChange`. The view says which files the step moved and where they were before
 * (`SessionView.placementsBeforeChange`), read from the project as it was before the step
 * (`History.readBeforeLastStep`), so the UI need not remember an older view. A session whose date follows its material
 * gets the day of its earliest recording in the same step (`updateSessionDateFromMaterial`).
 */
export function handleSessionChange<C extends SessionChangeChannel>(
  channel: C,
  label: string | ((store: ProjectStore, ...args: CallArgs<C>) => string),
  change: (store: ProjectStore, ...args: CallArgs<C>) => string,
): void {
  handle(channel, (_event, ...args) => {
    const store = requireStore();
    const text = typeof label === "string" ? label : label(store, ...args);
    // Counted without reading the project file, so a file that cannot be written fails in the step itself, which names
    // it (`core/db/save.changeNotSaved`).
    const recordedStepCount = store.history.getRecordedStepCount();
    // A change can give a recording a new place; a date that follows the material moves within the same step.
    const sessionId = store.history.record(text, () => {
      const changedSessionId = change(store, ...args);
      updateSessionDateFromMaterial(store, changedSessionId);
      return changedSessionId;
    });
    // Only a step that changed something is the last step; else the last step is an older one.
    const hasRecordedStep = store.history.getRecordedStepCount() !== recordedStepCount;
    const previousStartPlainDateTimeMsBySourceId = hasRecordedStep
      ? (store.history.readBeforeLastStep(() => getStartPlainDateTimeMsBySourceId(store, sessionId)) ?? undefined)
      : undefined;
    // `SessionChangeChannel` only admits channels whose reply takes a `SessionView`; TypeScript cannot see that
    // through the generic `C`, hence the assertion.
    return getSessionView(store, sessionId, previousStartPlainDateTimeMsBySourceId) as CallReply<C>;
  });
}

/** Where the session's files are on the timeline, by source id; files without a place are missing. */
function getStartPlainDateTimeMsBySourceId(store: ProjectStore, sessionId: string): Map<Id, PlainDateTimeMs> {
  // A step can create the session it returns; before it, there were no files with a place.
  if (!store.listSessions().some((session) => session.id === sessionId)) return new Map();
  const { placements } = resolveTimeline(store.loadResolveInput(sessionId));
  return new Map([...placements].map(([sourceId, placement]) => [sourceId, placement.startPlainDateTimeMs]));
}
