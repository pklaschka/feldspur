import { Trans, useLingui } from "@lingui/react/macro";
import { useState } from "react";
import type { DeviceView, SessionView, SourceView } from "../../../shared/api.ts";
import { useErrorToast } from "../../errors/index.ts";
import {
  findDeviceClockFiles,
  findObservedTimeSenseOfFile,
  type AnchorPoint,
  type AnchorPrecision,
} from "./anchorPoints.ts";
import { AnchorFlowResult } from "./AnchorFlowResult.tsx";
import { DeviceClockPointPane } from "./DeviceClockPointPane.tsx";
import { TaskPanelFlowHeader } from "./TaskPanelFlowHeader.tsx";
import { ReferencePointPane } from "./ReferencePointPane.tsx";
import { useAnchorFlowReference, type AnchorChange } from "./useAnchorFlowReference.ts";
import { useSessionChangeMutation } from "./useSessionChangeMutation.ts";
import { useAnchorFlowPlayback } from "./useAnchorFlowPlayback.ts";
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
  const showErrorToast = useErrorToast();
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
            onError: showErrorToast,
          })
        }
        onCancel={() => onClose(false)}
      />
    </>
  );
}

/**
 * The two panes and the result of “Anker setzen”. What the second pane knows and what follows from it lives in
 * `useAnchorFlowReference`; this part lays out the panes and lets them share the one playing file.
 */
function AnchorFlowBody(props: {
  sessionView: SessionView;
  device: DeviceView;
  files: readonly SourceView[];
  deviceClockPoint: AnchorPoint;
  onDeviceClockPointChange: (deviceClockPoint: AnchorPoint) => void;
  note: string;
  onNoteChange: (note: string) => void;
  isPending: boolean;
  onSetAnchor: (anchorChange: AnchorChange) => void;
  onCancel: () => void;
}) {
  const { sessionView, device, files, deviceClockPoint, note } = props;
  const reference = useAnchorFlowReference(sessionView, device.id, deviceClockPoint);
  const { playedFileId, claimPlayback } = useAnchorFlowPlayback(
    deviceClockPoint.source,
    reference.isFromRecording ? (reference.referencePoint?.source ?? null) : null,
  );
  return (
    <div className={styles.anchorFlow}>
      <DeviceClockPointPane
        deviceLabel={device.label}
        files={files}
        deviceClockPoint={deviceClockPoint}
        onChange={props.onDeviceClockPointChange}
        referenceTimeOrigin={reference.referenceTimeOrigin}
        playedFileId={playedFileId}
        onClaimPlayback={claimPlayback}
      />
      <span className={styles.equals} aria-hidden>
        =
      </span>
      <ReferencePointPane
        referenceTimeOrigin={reference.referenceTimeOrigin}
        onReferenceTimeOriginChange={reference.setReferenceTimeOrigin}
        recordings={reference.recordings}
        referencePoint={reference.referencePoint}
        onChange={reference.setChosenReferencePoint}
        observedPlainTimeString={reference.observedPlainTimeString}
        onObservedPlainTimeStringChange={reference.setObservedPlainTimeString}
        chosenObservedTimeSense={
          findObservedTimeSenseOfFile(deviceClockPoint.source) === null ? reference.chosenObservedTimeSense : null
        }
        onChosenObservedTimeSenseChange={reference.setChosenObservedTimeSense}
        playedFileId={playedFileId}
        onClaimPlayback={claimPlayback}
      />
      <AnchorFlowResultOfReference
        reference={reference}
        deviceLabel={device.label}
        fileCount={files.length}
        note={note}
        onNoteChange={props.onNoteChange}
        isPending={props.isPending}
        onSetAnchor={props.onSetAnchor}
        onCancel={props.onCancel}
      />
    </div>
  );
}

/**
 * The last column of “Anker setzen” for the way the second pane gives the moment: a recording offers the precision of
 * an anchor, a time that is read or heard the precision of that time. It sets the anchor with the change that the
 * second pane describes.
 */
function AnchorFlowResultOfReference({
  reference,
  onSetAnchor,
  ...sharedAnchorFlowResultProps
}: {
  reference: ReturnType<typeof useAnchorFlowReference>;
  deviceLabel: string;
  fileCount: number;
  note: string;
  onNoteChange: (note: string) => void;
  isPending: boolean;
  onSetAnchor: (anchorChange: AnchorChange) => void;
  onCancel: () => void;
}) {
  const { t } = useLingui();
  const anchorPrecisionOptions = useAnchorPrecisionOptions();
  const observedTimePrecisionOptions = useObservedTimePrecisionOptions();
  const setAnchor = () => {
    const anchorChange = reference.getAnchorChange(sharedAnchorFlowResultProps.note);
    if (anchorChange) onSetAnchor(anchorChange);
  };
  // Both ways stand in the same place without a key, so React keeps the one result and its live region.
  return reference.isFromRecording ? (
    <AnchorFlowResult
      {...sharedAnchorFlowResultProps}
      anchorOffsetMs={reference.anchorOffsetMs}
      onSetAnchor={setAnchor}
      precisionQuestion={t({
        comment: "Label of the choice in “Anker setzen” of how exactly the two points show the same moment",
        message: "Wie genau triffst du den Moment?",
      })}
      precision={reference.anchorPrecision}
      precisionOptions={anchorPrecisionOptions}
      onPrecisionChange={reference.setAnchorPrecision}
    />
  ) : (
    <AnchorFlowResult
      {...sharedAnchorFlowResultProps}
      anchorOffsetMs={reference.anchorOffsetMs}
      onSetAnchor={setAnchor}
      // As where a time is typed in the sidebar of a file, with the same levels (design “uhrzeit-eintragen”).
      precisionQuestion={t({
        comment: "Label of the choice of how exactly a typed time of day is known",
        message: "Wie genau?",
      })}
      precision={reference.observedTimePrecision}
      precisionOptions={observedTimePrecisionOptions}
      onPrecisionChange={reference.setObservedTimePrecision}
    />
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
