/**
 * Undo and redo for the open project: attaches the two commands, and shows the messages that belong to them. A step
 * that replaces asking beforehand (“Quelle entfernt”) announces itself with “Rückgängig”; an undone step says what was
 * undone, offers “Wiederholen” and, where the spot is in the open session, “Zeigen”.
 *
 * In a text field the keys stay with the field (the commands do not apply in inputs): there Ctrl+Z takes back typing.
 */
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams } from "@tanstack/react-router";
import { useEffect, useEffectEvent, useRef } from "react";
import { useCommand } from "../commands/index.ts";
import { useErrorToast } from "../errors/index.ts";
import {
  getHistoryQuery,
  setProject,
  setSessionView,
  invalidateOtherSessionViews,
  takePendingUndoMessageText,
  usePlatform,
  type Platform,
  type UndoMessageText,
} from "../platform/index.ts";
import { showToast } from "../ui/index.ts";
import { EDIT_COMMANDS } from "./commands.ts";
import { getStepName, showsUndoMessage, findShownPlace } from "./history.ts";

/** The message after a step was taken back (`undo`) or done again (`redo`), with what the step did. */
const STEP_DONE_TEXT = {
  undo: (stepLabel: string) =>
    msg({ comment: "Message after undo; {stepLabel}: what the step did", message: `Rückgängig gemacht: ${stepLabel}` }),
  redo: (stepLabel: string) =>
    msg({ comment: "Message after redo; {stepLabel}: what the step did", message: `Wiederholt: ${stepLabel}` }),
} as const;

/**
 * Makes undo and redo work for the open project. It draws nothing itself: it attaches the two commands
 * (`EDIT_COMMANDS.undo` and `.redo`, which the buttons in the header and the keys run) to the project's history, and
 * shows the messages that belong to them:
 *
 * - after a step that replaces asking beforehand (such as “Quelle entfernt”): the step's name with “Rückgängig”, or,
 *   where the room that made the step left sentences about it (`takePendingUndoMessageText`), those sentences;
 * - after a step that shows a message only when its room has something to say (`ROOM_ANNOUNCED_STEP`, such as the
 *   time read in a photo for “Anker setzen”): the room's sentences with “Rückgängig”, else nothing;
 * - after undo or redo: what was undone or redone, with the way back and, if the spot is in the open session, “Zeigen”;
 * - when a step cannot be taken back right now: the reason.
 *
 * Mount it exactly once, inside the frame (`Frame.tsx`): it needs the router, the query client and the platform from
 * context, and a second instance would show every message twice.
 *
 * @returns Nothing visible (`null`).
 */
export function History() {
  const { i18n, t } = useLingui();
  const showErrorToast = useErrorToast();
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { sessionId = null } = useParams({ strict: false });
  const { data: history } = useQuery(getHistoryQuery(platform));
  const undoLabel = t({ comment: "Button in a message: takes the step back", message: "Rückgängig" });
  const redoLabel = t({ comment: "Button in a message: does the undone step again", message: "Wiederholen" });

  const historyStepMutation = useMutation({
    mutationFn: (isRedo: boolean) => (isRedo ? platform.redo(sessionId) : platform.undo(sessionId)),
    onSuccess: (historyStep, isRedo) => {
      setProject(queryClient, historyStep.project);
      if (sessionId && historyStep.sessionView) setSessionView(queryClient, sessionId, historyStep.sessionView);
      // The history spans the project: a step may have changed sessions that are not open.
      invalidateOtherSessionViews(queryClient, sessionId);
      if (!historyStep.label) return;
      const stepLabel = historyStep.label;
      const shownPlace = sessionId ? findShownPlace(historyStep.target, historyStep.sessionView) : null;
      showToast({
        text: i18n._(STEP_DONE_TEXT[isRedo ? "redo" : "undo"](stepLabel)),
        action: { label: isRedo ? undoLabel : redoLabel, run: () => historyStepMutation.mutate(!isRedo) },
        secondary: shownPlace
          ? {
              label: t({ comment: "Button in a message: leads to the spot that changed", message: "Zeigen" }),
              run: () =>
                void navigate({
                  to: "/session/$sessionId/$room",
                  params: { sessionId: sessionId!, room: shownPlace.room },
                  search: shownPlace.search,
                }),
            }
          : undefined,
      });
    },
    onError: showErrorToast,
  });
  useCommand(
    EDIT_COMMANDS.undo,
    () => historyStepMutation.mutate(false),
    Boolean(history?.undo) && !historyStepMutation.isPending,
  );
  useCommand(
    EDIT_COMMANDS.redo,
    () => historyStepMutation.mutate(true),
    Boolean(history?.redo) && !historyStepMutation.isPending,
  );
  useNewStepAnnouncement(history, undoLabel, () => historyStepMutation.mutate(false));
  return null;
}

/**
 * A new step that replaces asking beforehand says so, with the way back. Undo and redo raise no counter, so their own
 * message is not followed by this one.
 *
 * @param history The project's history as the main process last said it; `undefined` until it has.
 * @param undoLabel Text of the button that takes the step back.
 * @param undo Takes the newest step back.
 */
function useNewStepAnnouncement(
  history: Awaited<ReturnType<Platform["getHistoryState"]>> | undefined,
  undoLabel: string,
  undo: () => void,
) {
  const lastSeenSerialRef = useRef<number | null>(null);
  const announceStep = useEffectEvent((stepLabel: string, undoMessageText: UndoMessageText | null) => {
    showToast({
      ...(undoMessageText ? { lead: undoMessageText.lead, text: undoMessageText.text } : { text: stepLabel }),
      action: { label: undoLabel, run: undo },
    });
  });
  useEffect(() => {
    if (!history) return;
    const lastSeenSerial = lastSeenSerialRef.current;
    lastSeenSerialRef.current = history.serial;
    if (lastSeenSerial === null || history.serial <= lastSeenSerial) return;
    // The room that made the step may have left sentences that say more than the step's name. They are taken with
    // every new step, also one that shows nothing, so they cannot turn up after a later step. A step of
    // `ROOM_ANNOUNCED_STEP` shows the room's sentences only.
    const undoMessageText = takePendingUndoMessageText(getStepName(history.undo ?? ""));
    if (history.undo && (showsUndoMessage(history.undo) || undoMessageText))
      announceStep(history.undo, undoMessageText);
  }, [history]);
}
