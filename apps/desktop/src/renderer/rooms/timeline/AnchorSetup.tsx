import { Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useId, useRef, useState } from "react";
import type { DeviceRow, SessionView } from "../../../shared/api.ts";
import { formatErrorLine } from "../../errors/index.ts";
import { Button, LinkButton, showToast } from "../../ui/index.ts";
import {
  findDeviceClockFiles,
  findLikelyTrueTimePoint,
  findTrueTimeRecordings,
  getAnchorOffsetMs,
  toAnchorInput,
  type AnchorPoint,
  type AnchorPrecision,
} from "./anchorPoints.ts";
import { AnchorSetupResult } from "./AnchorSetupResult.tsx";
import { DeviceClockHelp } from "./DeviceClockHelp.tsx";
import { DeviceClockPointPane } from "./DeviceClockPointPane.tsx";
import { TrueTimePointPane } from "./TrueTimePointPane.tsx";
import { useSessionChange } from "./useSessionChange.ts";
import styles from "./AnchorSetup.module.css";

/** Properties of `AnchorSetup`. */
export interface AnchorSetupProps {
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
export function AnchorSetup({ view, device, onClose }: AnchorSetupProps) {
  const { i18n } = useLingui();
  const files = findDeviceClockFiles(view, device.id);
  const recordings = findTrueTimeRecordings(view, device.id);
  const firstFile = files[0];
  const [chosenDeviceClockPoint, setDeviceClockPoint] = useState<AnchorPoint | null>(null);
  const [chosenTrueTimePoint, setTrueTimePoint] = useState<AnchorPoint | null>(null);
  const [anchorPrecision, setAnchorPrecision] = useState<AnchorPrecision>("second");
  const [note, setNote] = useState("");
  const sessionChangeMutation = useSessionChange(view.session.id);
  const deviceClockPoint = chosenDeviceClockPoint ?? (firstFile ? { row: firstFile, atMediaMs: 0 } : null);
  // Until a point is picked in the second pane, it follows the first: the recording that ran at that time.
  const trueTimePoint =
    chosenTrueTimePoint ?? (deviceClockPoint ? findLikelyTrueTimePoint(deviceClockPoint, recordings) : null);
  const setAnchor = () => {
    if (!deviceClockPoint || !trueTimePoint) return;
    const input = toAnchorInput(deviceClockPoint, trueTimePoint, anchorPrecision, note);
    sessionChangeMutation.mutate((platform) => platform.addAnchor(input), {
      onSuccess: () => onClose(true),
      onError: (error) => showToast({ text: formatErrorLine(error, i18n) }),
    });
  };
  return (
    <>
      <AnchorSetupHeader deviceLabel={device.label} onShowClocks={() => onClose(false)} />
      {deviceClockPoint ? (
        <div className={styles.anchorSetup}>
          <DeviceClockPointPane
            deviceLabel={device.label}
            files={files}
            deviceClockPoint={deviceClockPoint}
            onChange={setDeviceClockPoint}
          />
          <span className={styles.equals} aria-hidden>
            =
          </span>
          <TrueTimePointPane recordings={recordings} trueTimePoint={trueTimePoint} onChange={setTrueTimePoint} />
          <AnchorSetupResult
            deviceLabel={device.label}
            fileCount={files.length}
            anchorOffsetMs={trueTimePoint ? getAnchorOffsetMs(deviceClockPoint, trueTimePoint) : null}
            anchorPrecision={anchorPrecision}
            onAnchorPrecisionChange={setAnchorPrecision}
            note={note}
            onNoteChange={setNote}
            isPending={sessionChangeMutation.isPending}
            onSet={setAnchor}
            onCancel={() => onClose(false)}
          />
        </div>
      ) : (
        <p className={styles.noFiles}>
          <Trans comment="In “Anker setzen” for a device none of whose files lies on the time axis by the device's clock">
            Von diesem Gerät liegt noch keine Datei nach seiner Uhr auf der Zeitachse. Ohne eine solche Datei lässt sich
            kein Anker setzen.
          </Trans>
        </p>
      )}
    </>
  );
}

/**
 * The head of the task panel while an anchor is set: “Uhren” leads back, then the title, a sentence on what to do, and
 * “Wie funktioniert das?”. The title takes the focus as it appears.
 */
function AnchorSetupHeader({ deviceLabel, onShowClocks }: { deviceLabel: string; onShowClocks: () => void }) {
  const title = useRef<HTMLHeadingElement>(null);
  const helpId = useId();
  useEffect(() => title.current?.focus(), []);
  return (
    <div className={styles.header}>
      <Button variant="ghost" size="sm" icon="back" onClick={onShowClocks}>
        <Trans comment="Button in the head of “Anker setzen” that leads back to the table of clocks">Uhren</Trans>
      </Button>
      <h2 ref={title} tabIndex={-1} className={styles.title}>
        <Trans comment="Title of the task panel while an anchor is set; {deviceLabel}: name of the device">
          Anker für {deviceLabel}
        </Trans>
      </h2>
      <p className={styles.task}>
        <Trans comment="Next to the title “Anker für …”: what to do">
          Zeig denselben Moment in zwei Quellen. Daraus berechnet Feldspur, wie weit die Uhr abweicht.
        </Trans>
      </p>
      <LinkButton
        className={styles.helpLink}
        aria-haspopup="dialog"
        {...{ commandfor: helpId, command: "toggle-popover" }}
      >
        <Trans comment="Link in the head of the task panel that opens a short explanation of the task at hand">
          Wie funktioniert das?
        </Trans>
      </LinkButton>
      <DeviceClockHelp id={helpId} />
    </div>
  );
}
