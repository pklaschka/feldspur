/**
 * The top of the dialog “Uhrzeit eintragen” (`TimeEntry.tsx`): the file the time is for, with what helps to guess
 * when it was made.
 */
import { Trans } from "@lingui/react/macro";
import { formatClock } from "@feldspur/core/time";
import { useState } from "react";
import type { SessionView, SourceRow } from "../../../shared/api.ts";
import { useMediaAddress } from "../../platform/index.ts";
import { neighboursOf } from "./fileTasks.ts";
import styles from "./TimeEntrySubject.module.css";

/**
 * The file a time of day is being entered for: its picture where it is an image, its name, its device, what time it
 * has so far, and the times of the files the same device made right before and after it. Those two frame when the
 * file was made, since a camera numbers its files in order. Part of the dialog “Uhrzeit eintragen”.
 */
export function TimeEntrySubject(props: { row: SourceRow; view: SessionView }) {
  const { row, view } = props;
  // An original that is not at its place shows no picture; the dialog works without it.
  const [broken, setBroken] = useState(false);
  const address = useMediaAddress();
  const device = row.deviceLabel;
  return (
    <div className={styles.timeEntrySubject}>
      {row.previewable && !broken && <img src={address(row.id)} alt="" onError={() => setBroken(true)} />}
      <div className={styles.facts}>
        <p className={styles.fileName}>{row.fileName}</p>
        <p>
          {row.startMs === null ? (
            <Trans comment="Entering a time by hand, below the file name; {device}: name of the device">
              {device} · keine lesbare Uhrzeit in der Datei
            </Trans>
          ) : (
            <SoFar device={device} clock={formatClock(row.startMs)} />
          )}
        </p>
        <p>
          <Neighbours row={row} view={view} />
        </p>
      </div>
    </div>
  );
}

/** Where a file that already has a time lies so far. */
function SoFar(props: { device: string; clock: string }) {
  const { device, clock } = props;
  return (
    <Trans comment="Entering a time by hand, below the file name; {device}: name of the device, {clock}: time of day">
      {device} · liegt bisher bei {clock}
    </Trans>
  );
}

/** One sentence on the timed files of the same device right before and after this one by name. */
function Neighbours(props: { row: SourceRow; view: SessionView }) {
  const { before, after } = neighboursOf(props.row, props.view);
  const [a, b] = [before?.label ?? "", after?.label ?? ""];
  const [aAt, bAt] = [before, after].map((other) => (other?.startMs == null ? "" : formatClock(other.startMs)));
  // lingui-set comment="Entering a time by hand: files of the same device around this one; {a}, {b}: short labels, {aAt}, {bAt}: times of day"
  if (before && after) {
    return (
      <Trans>
        Davor liegt {a} um {aAt}, danach {b} um {bAt}.
      </Trans>
    );
  }
  if (before) {
    return (
      <Trans>
        Davor liegt {a} um {aAt}, danach nichts mehr von diesem Gerät.
      </Trans>
    );
  }
  if (after) {
    return (
      <Trans>
        Danach liegt {b} um {bAt}, davor nichts von diesem Gerät.
      </Trans>
    );
  }
  // lingui-reset
  return (
    <Trans comment="Entering a time by hand: no other file of the device has a time of day">
      Von diesem Gerät hat keine andere Datei eine Uhrzeit.
    </Trans>
  );
}
