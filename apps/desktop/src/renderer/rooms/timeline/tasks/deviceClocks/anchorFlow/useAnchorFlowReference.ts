import { useState } from "react";
import { NOTIFYING_STEP, ROOM_ANNOUNCED_STEP } from "../../../../../../shared/steps.ts";
import type { SessionView } from "../../../../../../shared/api/index.ts";
import type { Platform } from "../../../../../platform/index.ts";
import {
  createObservedTimeEvidenceInput,
  findLikelyReferencePoint,
  findReferenceRecordings,
  getAnchorOffsetMs,
  getAnchorOffsetMsFromObservedTime,
  toAnchorInput,
  type AnchorPoint,
  type AnchorPrecision,
  type ObservedTimeSense,
} from "../anchorPoints.ts";
import type { ObservedTimePrecision } from "../../../observedTimePrecision.ts";
import type { ReferenceTimeOrigin } from "./ReferencePointPane.tsx";
import { usePendingAnchorOnAxis } from "./usePendingAnchorOnAxis.ts";

/**
 * A change that sets the anchor: the call to the main process that the two panes describe, and the name of the step
 * the main process labels it with, so the message after it says what moved.
 */
export interface AnchorChange {
  stepName: typeof NOTIFYING_STEP.anchorSet | typeof ROOM_ANNOUNCED_STEP.timeEntered;
  change: (platform: Platform) => Promise<SessionView>;
}

/**
 * What the second pane of “Anker setzen” knows: where the moment comes from (a recording or a time that is read or
 * heard), the point in the recording or the typed time with how it was observed, and how exactly each way hits the
 * moment. From it follows how far the device's clock is off, which the time axis shows while the flow is open
 * (`usePendingAnchorOnAxis`).
 *
 * @param deviceId The device whose clock the anchor syncs; its own files are no reference.
 * @param deviceClockPoint The moment in a file of the device (first pane).
 * @returns The state with its setters, `anchorOffsetMs` (`null` until the moment was shown in the second pane), and
 *   `getAnchorChange(note)`, which is `null` while nothing follows yet.
 */
export function useAnchorFlowReference(sessionView: SessionView, deviceId: string, deviceClockPoint: AnchorPoint) {
  const recordings = findReferenceRecordings(sessionView, deviceId);
  // The recording comes first, also while none has a known time: its pane then says how to get one.
  const [referenceTimeOrigin, setReferenceTimeOrigin] = useState<ReferenceTimeOrigin>("recording");
  const [chosenReferencePoint, setChosenReferencePoint] = useState<AnchorPoint | null>(null);
  const [observedPlainTimeString, setObservedPlainTimeString] = useState("");
  // Asked only for a video, which can show a clock or have a time said; the picture comes first, as in the hint.
  const [chosenObservedTimeSense, setChosenObservedTimeSense] = useState<ObservedTimeSense>("seen");
  const [anchorPrecision, setAnchorPrecision] = useState<AnchorPrecision>("second");
  const [observedTimePrecision, setObservedTimePrecision] = useState<ObservedTimePrecision>("exact");
  const isFromRecording = referenceTimeOrigin === "recording";
  // Nothing follows before the moment was shown in the second pane: where the recording starts is only a guess.
  const anchorOffsetMs = isFromRecording
    ? chosenReferencePoint && getAnchorOffsetMs(deviceClockPoint, chosenReferencePoint)
    : getAnchorOffsetMsFromObservedTime(deviceClockPoint, sessionView, observedPlainTimeString);
  usePendingAnchorOnAxis(deviceClockPoint, isFromRecording ? chosenReferencePoint : null, anchorOffsetMs);
  const getAnchorChange = (note: string): AnchorChange | null => {
    if (anchorOffsetMs === null) return null;
    if (isFromRecording && chosenReferencePoint) {
      const anchorInput = toAnchorInput(deviceClockPoint, chosenReferencePoint, anchorPrecision, note);
      return { stepName: NOTIFYING_STEP.anchorSet, change: (platform) => platform.addAnchor(anchorInput) };
    }
    const timeEvidenceInput = createObservedTimeEvidenceInput(
      deviceClockPoint,
      chosenObservedTimeSense,
      observedPlainTimeString,
      observedTimePrecision,
      note,
    );
    return {
      stepName: ROOM_ANNOUNCED_STEP.timeEntered,
      change: (platform) => platform.addTimeEvidence(timeEvidenceInput),
    };
  };
  return {
    recordings,
    referenceTimeOrigin,
    setReferenceTimeOrigin,
    isFromRecording,
    // Until a point is picked in the second pane, it follows the first: the recording that ran at that time.
    referencePoint: chosenReferencePoint ?? findLikelyReferencePoint(deviceClockPoint, recordings),
    setChosenReferencePoint,
    observedPlainTimeString,
    setObservedPlainTimeString,
    chosenObservedTimeSense,
    setChosenObservedTimeSense,
    anchorPrecision,
    setAnchorPrecision,
    observedTimePrecision,
    setObservedTimePrecision,
    anchorOffsetMs,
    getAnchorChange,
  };
}
