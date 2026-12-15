import { Trans, useLingui } from "@lingui/react/macro";
import { useState } from "react";
import type { DeviceRow, SessionView } from "../../../shared/api.ts";
import { formatErrorLine } from "../../errors/index.ts";
import { showToast } from "../../ui/index.ts";
import {
  findDeviceClockFiles,
  findLikelyReferencePoint,
  findReferenceRecordings,
  getAnchorOffsetMs,
  toAnchorInput,
  type AnchorPoint,
  type AnchorPrecision,
} from "./anchorPoints.ts";
import { AnchorFlowResult } from "./AnchorFlowResult.tsx";
import { DeviceClockPointPane } from "./DeviceClockPointPane.tsx";
import { TaskPanelFlowHeader } from "./TaskPanelFlowHeader.tsx";
import { ReferencePointPane } from "./ReferencePointPane.tsx";
import { useSessionChangeMutation } from "./useSessionChangeMutation.ts";
import styles from "./AnchorFlow.module.css";

/** Properties of `AnchorFlow`. */
export interface AnchorFlowProps {
  view: SessionView;
  /** The device whose clock the anchor syncs. */
  device: DeviceRow;
  /** Called as the flow ends: the anchor is set (`true`) or the flow was left without one. */
  onClose: (isAnchorSet: boolean) => void;
}

/**
 * “Anker setzen” in the task panel, in the place of the task: two panes side by side show the same moment, first in
 * a file of the device, then in a recording whose clock is known; the last column says what follows and sets the
 * anchor. The head leads back to “Uhren” and says in a sentence what to do. The title takes the focus as the flow
 * appears. A device without a file on the axis cannot get an anchor; the flow says so.
 */
export function AnchorFlow({ view, device, onClose }: AnchorFlowProps) {
  const { i18n } = useLingui();
  const files = findDeviceClockFiles(view, device.id);
  const recordings = findReferenceRecordings(view, device.id);
  const firstFile = files[0];
  const [chosenDeviceClockPoint, setChosenDeviceClockPoint] = useState<AnchorPoint | null>(null);
  const [chosenReferencePoint, setChosenReferencePoint] = useState<AnchorPoint | null>(null);
  const [anchorPrecision, setAnchorPrecision] = useState<AnchorPrecision>("second");
  const [note, setNote] = useState("");
  const sessionChangeMutation = useSessionChangeMutation(view.session.id);
  const deviceClockPoint = chosenDeviceClockPoint ?? (firstFile ? { source: firstFile, atMediaMs: 0 } : null);
  // Until a point is picked in the second pane, it follows the first: the recording that ran at that time.
  const referencePoint =
    chosenReferencePoint ?? (deviceClockPoint ? findLikelyReferencePoint(deviceClockPoint, recordings) : null);
  const setAnchor = () => {
    if (!deviceClockPoint || !chosenReferencePoint) return;
    const input = toAnchorInput(deviceClockPoint, chosenReferencePoint, anchorPrecision, note);
    sessionChangeMutation.mutate((platform) => platform.addAnchor(input), {
      onSuccess: () => onClose(true),
      onError: (error) => showToast({ text: formatErrorLine(error, i18n) }),
    });
  };
  return (
    <>
      <AnchorFlowHeader deviceLabel={device.label} onBack={() => onClose(false)} />
      {deviceClockPoint ? (
        <div className={styles.anchorFlow}>
          <DeviceClockPointPane
            deviceLabel={device.label}
            files={files}
            deviceClockPoint={deviceClockPoint}
            onChange={setChosenDeviceClockPoint}
          />
          <span className={styles.equals} aria-hidden>
            =
          </span>
          <ReferencePointPane
            recordings={recordings}
            referencePoint={referencePoint}
            onChange={setChosenReferencePoint}
          />
          <AnchorFlowResult
            deviceLabel={device.label}
            fileCount={files.length}
            // Nothing follows before the moment was shown in the second pane: where it starts is only a guess.
            anchorOffsetMs={chosenReferencePoint ? getAnchorOffsetMs(deviceClockPoint, chosenReferencePoint) : null}
            anchorPrecision={anchorPrecision}
            onAnchorPrecisionChange={setAnchorPrecision}
            note={note}
            onNoteChange={setNote}
            isPending={sessionChangeMutation.isPending}
            onSetAnchor={setAnchor}
            onCancel={() => onClose(false)}
          />
        </div>
      ) : (
        <NoFilesMessage />
      )}
    </>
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
