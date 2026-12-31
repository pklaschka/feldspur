import type { I18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useQueryClient } from "@tanstack/react-query";
import type { SessionView } from "../../shared/api/index.ts";
import { NOTIFYING_STEP } from "../../shared/steps.ts";
import {
  getSessionViewQuery,
  setPendingUndoMessageText,
  usePlatform,
  type UndoMessageText,
} from "../platform/index.ts";
import { getEnteredPlainTimeString } from "./placementEvidence.ts";
import type { useSessionChangeMutation } from "./useSessionChangeMutation.ts";

/**
 * Deletes a time evidence someone entered. Where it had set the clock of a device, that clock is no longer synced by
 * it, and other files can move with it: the message with “Rückgängig” then says so.
 *
 * @param sessionChangeMutation Makes the call; while it is busy, nothing is deleted.
 * @returns Takes the id of the time evidence and what to do once it is deleted or could not be.
 */
export function useDeleteTimeEvidenceFunction(
  sessionId: string,
  sessionChangeMutation: ReturnType<typeof useSessionChangeMutation>,
) {
  const { i18n } = useLingui();
  const platform = usePlatform();
  const queryClient = useQueryClient();
  return (evidenceId: string, callbacks: { onSuccess: () => void; onError?: (error: unknown) => void }) => {
    if (sessionChangeMutation.isPending) return;
    const sessionViewBefore = queryClient.getQueryData(getSessionViewQuery(platform, sessionId).queryKey);
    sessionChangeMutation.mutate((calledPlatform) => calledPlatform.removeEvidence(evidenceId), {
      ...callbacks,
      onSuccess: (sessionViewAfter) => {
        const undoMessageText =
          sessionViewBefore &&
          getTimeEvidenceDeletedUndoMessageText(evidenceId, sessionViewBefore, sessionViewAfter, i18n);
        if (undoMessageText) setPendingUndoMessageText(undoMessageText);
        callbacks.onSuccess();
      },
    });
  };
}

/**
 * What to say after a time evidence was deleted that had set the clock of its file's device.
 *
 * @returns `null` when no clock went with it: then the step's label says enough.
 */
function getTimeEvidenceDeletedUndoMessageText(
  evidenceId: string,
  sessionViewBefore: SessionView,
  sessionViewAfter: SessionView,
  i18n: I18n,
): UndoMessageText | null {
  const source = sessionViewBefore.sources.find(({ evidence }) => evidence.some(({ id }) => id === evidenceId));
  const deletedTimeEvidence = source?.evidence.find(({ id }) => id === evidenceId);
  const isSyncedByHand = (sessionView: SessionView) =>
    sessionView.devices.some((device) => device.id === source?.deviceId && device.offsetBasis === "manual");
  if (!source || !deletedTimeEvidence || !isSyncedByHand(sessionViewBefore) || isSyncedByHand(sessionViewAfter))
    return null;
  const sourceLabel = source.label;
  const enteredPlainTimeString = getEnteredPlainTimeString(deletedTimeEvidence);
  const deviceLabel = source.deviceLabel;
  return {
    stepName: NOTIFYING_STEP.timeEvidenceDeleted,
    lead: i18n._(
      msg({
        comment:
          "First sentence of the message after a time evidence entered by hand was deleted; {sourceLabel}: short label of the file, like F-003; {enteredPlainTimeString}: the time it names, hh:mm:ss",
        message: `Zeitbeleg gelöscht: ${sourceLabel}, ${enteredPlainTimeString}.`,
      }),
    ),
    text: i18n._(
      msg({
        comment:
          "Second sentence of the message after a time evidence entered by hand was deleted: the clock of a device had been set by it; {deviceLabel}: name of the device",
        message: `Damit entfällt auch der Abgleich für die Uhr von ${deviceLabel}.`,
      }),
    ),
  };
}
