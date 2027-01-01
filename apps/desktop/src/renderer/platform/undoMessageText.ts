/**
 * What a room has to say about the step it just made, for the message with “Rückgängig” that the frame shows after
 * the step (`shell/History.tsx`). The frame only knows the step's name (“Vorschlag übernommen”); the room knows what
 * followed from it (“Handy Testperson A geht 0:12 vor. 1 Video und 5 Fotos liegen jetzt 0:12 Min. früher.”). The room
 * leaves its sentences here as its change succeeds; the frame takes them when the step shows up in the history, or
 * shows the step's name when nothing was left. Kept outside React, like the messages themselves (`ui/messages/toasts.ts`).
 */

/** The sentences a room leaves for the message after its step. */
export interface UndoMessageText {
  /** The name of the step the sentences belong to, as the main process labels it (a value of `NOTIFYING_STEP`). */
  stepName: string;
  /** The first sentence, set bold: what the step did. */
  lead: string;
  /** What followed from it; empty when there is nothing more to say. */
  text: string;
}

let pendingUndoMessageText: UndoMessageText | null = null;

/** Leaves the sentences for the message after the step that was just made; a later call replaces an earlier one. */
export function setPendingUndoMessageText(undoMessageText: UndoMessageText): void {
  pendingUndoMessageText = undoMessageText;
}

/**
 * Takes what a room left for a step, so it is used once only. Whatever was left is gone afterwards, also when it
 * belongs to another step: sentences that missed their step must not turn up after a later one. The frame calls it
 * for every new step in the history, also for one that shows no message.
 *
 * @param stepName The name of the step that showed up in the history, without its addition after a colon.
 * @returns The room's sentences for this step, or `null` when it left none.
 */
export function takePendingUndoMessageText(stepName: string): UndoMessageText | null {
  const undoMessageText = pendingUndoMessageText;
  pendingUndoMessageText = null;
  return undoMessageText?.stepName === stepName ? undoMessageText : null;
}
