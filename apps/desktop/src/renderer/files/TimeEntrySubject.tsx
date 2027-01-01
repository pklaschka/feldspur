/**
 * The top of the dialog “Uhrzeit eintragen” (`TimeEntry.tsx`): the file the time is for, with what helps to guess
 * when it was made.
 */
import { Trans } from "@lingui/react/macro";
import { toPlainTimeString } from "@feldspur/core/time";
import { useState } from "react";
import type { SessionView, SourceView } from "../../shared/api/index.ts";
import { useMediaAddress } from "../platform/index.ts";
import { getTimedNeighbours } from "../model/index.ts";
import styles from "./TimeEntrySubject.module.css";

/**
 * The file a time of day is being entered for: its picture where it is an image, its name, its device, what time it
 * has so far, and the times of the files the same device made right before and after it. Those two frame when the
 * file was made, since a camera numbers its files in order. Part of the dialog “Uhrzeit eintragen”.
 */
export function TimeEntrySubject(props: { source: SourceView; sessionView: SessionView }) {
  const { source, sessionView } = props;
  // An original that is not at its place shows no picture; the dialog works without it.
  const [hasPictureFailed, setHasPictureFailed] = useState(false);
  const getMediaAddress = useMediaAddress();
  const deviceName = source.deviceLabel;
  return (
    <div className={styles.timeEntrySubject}>
      {source.previewable && !hasPictureFailed && (
        <img src={getMediaAddress(source.id)} alt="" onError={() => setHasPictureFailed(true)} />
      )}
      <div className={styles.knownFacts}>
        <p className={styles.fileName}>{source.fileName}</p>
        <p>
          {source.startPlainDateTimeMs === null ? (
            <Trans comment="Entering a time by hand, below the file name; {deviceName}: name of the device">
              {deviceName} · keine lesbare Uhrzeit in der Datei
            </Trans>
          ) : (
            <CurrentPlacementSentence
              deviceName={deviceName}
              currentTime={toPlainTimeString(source.startPlainDateTimeMs)}
            />
          )}
        </p>
        <p>
          <NeighbourTimes source={source} sessionView={sessionView} />
        </p>
      </div>
    </div>
  );
}

/** Where a file that already has a time is currently placed. */
function CurrentPlacementSentence(props: { deviceName: string; currentTime: string }) {
  const { deviceName, currentTime } = props;
  return (
    <Trans comment="Entering a time by hand, below the file name; {deviceName}: name of the device, {currentTime}: time of day">
      {deviceName} · liegt bisher bei <time dateTime={currentTime}>{currentTime}</time> Uhr
    </Trans>
  );
}

/** One sentence on the timed files of the same device right before and after this one by name. */
function NeighbourTimes(props: { source: SourceView; sessionView: SessionView }) {
  const { before, after } = getTimedNeighbours(props.source, props.sessionView);
  const [beforeLabel, afterLabel] = [before?.label ?? "", after?.label ?? ""];
  const [beforeTime, afterTime] = [before, after].map((neighbour) =>
    neighbour?.startPlainDateTimeMs == null ? "" : toPlainTimeString(neighbour.startPlainDateTimeMs),
  );
  // lingui-set comment="Entering a time by hand: files of the same device around this one; {beforeLabel}, {afterLabel}: short labels, {beforeTime}, {afterTime}: times of day"
  if (before && after) {
    return (
      <Trans>
        Davor liegt {beforeLabel} um <time dateTime={beforeTime}>{beforeTime}</time> Uhr, danach {afterLabel} um{" "}
        <time dateTime={afterTime}>{afterTime}</time> Uhr.
      </Trans>
    );
  }
  if (before) {
    return (
      <Trans>
        Davor liegt {beforeLabel} um <time dateTime={beforeTime}>{beforeTime}</time> Uhr, danach nichts mehr von diesem
        Gerät.
      </Trans>
    );
  }
  if (after) {
    return (
      <Trans>
        Danach liegt {afterLabel} um <time dateTime={afterTime}>{afterTime}</time> Uhr, davor nichts von diesem Gerät.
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
