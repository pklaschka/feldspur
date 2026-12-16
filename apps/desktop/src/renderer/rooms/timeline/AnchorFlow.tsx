import { Trans, useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { NOTIFYING_STEP, ROOM_ANNOUNCED_STEP } from "../../../shared/steps.ts";
import type { DeviceView, SessionView } from "../../../shared/api.ts";
import { formatErrorLine } from "../../errors/index.ts";
import type { Platform } from "../../platform/index.ts";
import { showToast } from "../../ui/index.ts";
import {
  findDeviceClockFiles,
  findLikelyReferencePoint,
  findReferenceRecordings,
  getAnchorOffsetMs,
  getAnchorOffsetMsFromObservedTime,
  toAnchorInput,
  createObservedTimeEvidenceInput,
  findObservedTimeSenseOfFile,
  type AnchorPoint,
  type AnchorPrecision,
  type ReferenceTimeOrigin,
  type ObservedTimePrecision,
  type ObservedTimeSense,
} from "./anchorPoints.ts";
import { AnchorFlowResult } from "./AnchorFlowResult.tsx";
import { DeviceClockPointPane } from "./DeviceClockPointPane.tsx";
import { TaskPanelFlowHeader } from "./TaskPanelFlowHeader.tsx";
import { ReferencePointPane } from "./ReferencePointPane.tsx";
import { useSessionChangeMutation } from "./useSessionChangeMutation.ts";
import { useAnchorFlowPlayback } from "./useAnchorFlowPlayback.ts";
import { usePendingAnchorOnAxis } from "./usePendingAnchorOnAxis.ts";
import { useObservedTimePrecisionOptions } from "./useObservedTimePrecisionOptions.ts";
import { setSyncedClockUndoMessageText } from "./syncedClockMessage.ts";
import styles from "./AnchorFlow.module.css";

/** Properties of `AnchorFlow`. */
export interface AnchorFlowProps {
  sessionView: SessionView;
  /** The device whose clock the anchor syncs. */
  device: DeviceView;
  /** Called as the flow ends: the anchor is set (`true`) or the flow was left without one. */
  onClose: (isAnchorSet: boolean) => void;
}

/**
 * “Anker setzen” in the task panel, in the place of the task: two panes side by side show the same moment, first in
 * a file of the device, then in a recording whose clock is known, or as a time that is read or heard at the first
 * point (“Uhrzeit ist zu sehen oder zu hören”); the last column says what follows and sets the anchor. The head
 * leads back to “Uhren” and says in a sentence what to do. The title takes the focus as the flow appears. A device
 * without a file on the axis cannot get an anchor; the flow says so.
 */
export function AnchorFlow({ sessionView, device, onClose }: AnchorFlowProps) {
  const { i18n } = useLingui();
  const files = findDeviceClockFiles(sessionView, device.id);
  const firstFile = files[0];
  const [chosenDeviceClockPoint, setChosenDeviceClockPoint] = useState<AnchorPoint | null>(null);
  const deviceClockPoint = chosenDeviceClockPoint ?? (firstFile ? { source: firstFile, atMediaMs: 0 } : null);
  const [note, setNote] = useState("");
  const sessionChangeMutation = useSessionChangeMutation(sessionView.session.id);
  if (!deviceClockPoint) {
    return (
      <>
        <AnchorFlowHeader deviceLabel={device.label} onBack={() => onClose(false)} />
        <NoFilesMessage />
      </>
    );
  }
  return (
    <>
      <AnchorFlowHeader deviceLabel={device.label} onBack={() => onClose(false)} />
      <AnchorFlowBody
        sessionView={sessionView}
        device={device}
        files={files}
        deviceClockPoint={deviceClockPoint}
        onDeviceClockPointChange={setChosenDeviceClockPoint}
        note={note}
        onNoteChange={setNote}
        isPending={sessionChangeMutation.isPending}
        onSetAnchor={({ stepName, change }) =>
          sessionChangeMutation.mutate(change, {
            onSuccess: (anchoredView) => {
              setSyncedClockUndoMessageText(stepName, device.id, anchoredView, i18n);
              onClose(true);
            },
            onError: (error) => showToast({ tone: "bad", text: formatErrorLine(error, i18n) }),
          })
        }
        onCancel={() => onClose(false)}
      />
    </>
  );
}

/**
 * A change that sets the anchor: the call to the main process that the two panes describe, and the name of the step
 * the main process labels it with, so the message after it says what moved.
 */
interface AnchorChange {
  stepName: typeof NOTIFYING_STEP.anchorSet | typeof ROOM_ANNOUNCED_STEP.timeEntered;
  change: (platform: Platform) => Promise<SessionView>;
}

// long-function: the two ways to know the time share the panes and the result; apart they would repeat each other.
/**
 * The two panes and the result of “Anker setzen”. It holds what the second pane knows (the point in a recording, or
 * the time that is read or heard) and derives from it how far the clock is off and how the anchor is set.
 */
function AnchorFlowBody(props: {
  sessionView: SessionView;
  device: DeviceView;
  files: readonly SessionView["sources"][number][];
  deviceClockPoint: AnchorPoint;
  onDeviceClockPointChange: (deviceClockPoint: AnchorPoint) => void;
  note: string;
  onNoteChange: (note: string) => void;
  isPending: boolean;
  onSetAnchor: (change: AnchorChange) => void;
  onCancel: () => void;
}) {
  const { sessionView, device, files, deviceClockPoint, note } = props;
  const recordings = findReferenceRecordings(sessionView, device.id);
  // The recording comes first, also while none has a known time: its pane then says how to get one.
  const [referenceTimeOrigin, setReferenceTimeOrigin] = useState<ReferenceTimeOrigin>("recording");
  const [chosenReferencePoint, setChosenReferencePoint] = useState<AnchorPoint | null>(null);
  // Until a point is picked in the second pane, it follows the first: the recording that ran at that time.
  const referencePoint = chosenReferencePoint ?? findLikelyReferencePoint(deviceClockPoint, recordings);
  const [observedPlainTimeString, setObservedPlainTimeString] = useState("");
  // Asked only for a video, which can show a clock or have a time said; the picture comes first, as in the hint.
  const [chosenObservedTimeSense, setChosenObservedTimeSense] = useState<ObservedTimeSense>("seen");
  const [anchorPrecision, setAnchorPrecision] = useState<AnchorPrecision>("second");
  const [observedTimePrecision, setObservedTimePrecision] = useState<ObservedTimePrecision>("exact");
  const anchorPrecisionOptions = useAnchorPrecisionOptions();
  const observedTimePrecisionOptions = useObservedTimePrecisionOptions();
  const isFromRecording = referenceTimeOrigin === "recording";
  // Nothing follows before the moment was shown in the second pane: where the recording starts is only a guess.
  const anchorOffsetMs = isFromRecording
    ? chosenReferencePoint && getAnchorOffsetMs(deviceClockPoint, chosenReferencePoint)
    : getAnchorOffsetMsFromObservedTime(deviceClockPoint, sessionView, observedPlainTimeString);
  usePendingAnchorOnAxis(deviceClockPoint, isFromRecording ? chosenReferencePoint : null, anchorOffsetMs);
  const { playedFileId, claimPlayback } = useAnchorFlowPlayback(
    deviceClockPoint.source,
    isFromRecording ? (referencePoint?.source ?? null) : null,
  );
  const setAnchor = () => {
    if (isFromRecording && chosenReferencePoint) {
      const anchorInput = toAnchorInput(deviceClockPoint, chosenReferencePoint, anchorPrecision, note);
      props.onSetAnchor({ stepName: NOTIFYING_STEP.anchorSet, change: (platform) => platform.addAnchor(anchorInput) });
    } else if (!isFromRecording) {
      const timeEvidenceInput = createObservedTimeEvidenceInput(
        deviceClockPoint,
        chosenObservedTimeSense,
        observedPlainTimeString,
        observedTimePrecision,
        note,
      );
      props.onSetAnchor({
        stepName: ROOM_ANNOUNCED_STEP.timeEntered,
        change: (platform) => platform.addTimeEvidence(timeEvidenceInput),
      });
    }
  };
  const sharedAnchorFlowResultProps = {
    deviceLabel: device.label,
    fileCount: files.length,
    anchorOffsetMs,
    note,
    onNoteChange: props.onNoteChange,
    isPending: props.isPending,
    onSetAnchor: setAnchor,
    onCancel: props.onCancel,
  };
  return (
    <div className={styles.anchorFlow}>
      <DeviceClockPointPane
        deviceLabel={device.label}
        files={files}
        deviceClockPoint={deviceClockPoint}
        onChange={props.onDeviceClockPointChange}
        referenceTimeOrigin={referenceTimeOrigin}
        playedFileId={playedFileId}
        onClaimPlayback={claimPlayback}
      />
      <span className={styles.equals} aria-hidden>
        =
      </span>
      <ReferencePointPane
        referenceTimeOrigin={referenceTimeOrigin}
        onReferenceTimeOriginChange={setReferenceTimeOrigin}
        recordings={recordings}
        referencePoint={referencePoint}
        onChange={setChosenReferencePoint}
        observedPlainTimeString={observedPlainTimeString}
        onObservedPlainTimeStringChange={setObservedPlainTimeString}
        chosenObservedTimeSense={
          findObservedTimeSenseOfFile(deviceClockPoint.source) === null ? chosenObservedTimeSense : null
        }
        onChosenObservedTimeSenseChange={setChosenObservedTimeSense}
        playedFileId={playedFileId}
        onClaimPlayback={claimPlayback}
      />
      {/* Both ways stand in the same place without a key, so React keeps the one result and its live region. */}
      {isFromRecording ? (
        <AnchorFlowResult
          {...sharedAnchorFlowResultProps}
          precision={anchorPrecision}
          precisionOptions={anchorPrecisionOptions}
          onPrecisionChange={setAnchorPrecision}
        />
      ) : (
        <AnchorFlowResult
          {...sharedAnchorFlowResultProps}
          precision={observedTimePrecision}
          precisionOptions={observedTimePrecisionOptions}
          onPrecisionChange={setObservedTimePrecision}
        />
      )}
    </div>
  );
}

/** The choices of how exactly two points show the same moment, with their words. */
function useAnchorPrecisionOptions(): { value: AnchorPrecision; label: string }[] {
  const { t } = useLingui();
  return [
    /* lingui-set comment="Choice in “Anker setzen”: how exactly the two points show the same moment" */
    { value: "second", label: t`auf 1 s` },
    { value: "fiveSeconds", label: t`auf 5 s` },
    { value: "halfMinute", label: t`auf 30 s` },
    /* lingui-reset */
  ];
}

/** The head of the flow: “Uhren” leads back, then the title with the device, and a sentence on what to do. */
function AnchorFlowHeader({ deviceLabel, onBack }: { deviceLabel: string; onBack: () => void }) {
  return (
    <TaskPanelFlowHeader
      onBack={onBack}
      title={
        <Trans comment="Title of the task panel while an anchor is set; {deviceLabel}: name of the device">
          Anker für {deviceLabel}
        </Trans>
      }
      hint={
        <Trans comment="Next to the title “Anker für …”: what to do">
          Zeig denselben Moment in zwei Quellen. Daraus berechnet Feldspur, wie weit die Uhr abweicht.
        </Trans>
      }
    />
  );
}

/** What “Anker setzen” says for a device without a file on the axis: it cannot get an anchor. */
function NoFilesMessage() {
  return (
    <p className={styles.noFiles}>
      <Trans comment="In “Anker setzen” for a device none of whose files lies on the time axis by the device's clock">
        Von diesem Gerät liegt noch keine Datei nach seiner Uhr auf der Zeitachse. Ohne eine solche Datei lässt sich
        kein Anker setzen.
      </Trans>
    </p>
  );
}
