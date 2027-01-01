/**
 * The row “Aufnahmen, zum Vergleich” of the time axis while the task “Tagebuch” is open (design `zeitachse-tagebuch`).
 */
import { Plural, Trans } from "@lingui/react/macro";
import { toCSSVars } from "../../../../ui/index.ts";
import { TRACK_HEADER_ATTRIBUTE } from "../timelineViewport.ts";
import { formatPercent } from "../../../../model/index.ts";
import { getComparedRecordings, type Track } from "../../model/index.ts";
import styles from "./CollapsedTimelineTrack.module.css";

/**
 * One low row of the time axis in the mode `focus="diary"`: every audio and video recording of the session as a thin
 * line at its place, sound above, video below, in the color of its kind. The row is also shown in a session without
 * recordings (empty, so the axis keeps its rows); nothing in it can be clicked or reached by Tab. Screen readers read
 * out one sentence with the number of recordings instead of the lines (“Keine Aufnahme auf der Achse.” without any).
 * Takes the place of the episode track (second row of the grid).
 */
export function CollapsedTimelineTrack({ tracks }: { tracks: readonly Track[] }) {
  const recordings = getComparedRecordings(tracks);
  const recordingCount = recordings.length;
  return (
    <div className={styles.collapsedTimelineTrack}>
      <h3 className={styles.header} {...{ [TRACK_HEADER_ATTRIBUTE]: true }}>
        <Trans comment="Name of the row above the diary's track while the task “Tagebuch” is open: thin lines that show where recordings lie, only to compare with the diary entries">
          Aufnahmen, zum Vergleich
        </Trans>
      </h3>
      <div className={styles.trackLane}>
        <p data-visually-hidden>
          <Plural
            comment="For screen readers, in the row “Aufnahmen, zum Vergleich” above the diary's track: the lines of the recordings are not read out"
            value={recordingCount}
            _0="Keine Aufnahme auf der Achse."
            one="Eine Aufnahme liegt auf der Achse, nur zum Vergleich gezeigt."
            other="# Aufnahmen liegen auf der Achse, nur zum Vergleich gezeigt."
          />
        </p>
        {recordings.map((recording) => (
          <span
            key={recording.id}
            className={styles.recordingLine}
            data-kind={recording.source.sourceKind === "video" ? "video" : "audio"}
            aria-hidden="true"
            style={toCSSVars({
              "start-axis-fraction": formatPercent(recording.startAxisFraction),
              "length-axis-fraction": formatPercent(recording.lengthAxisFraction),
            })}
          />
        ))}
      </div>
    </div>
  );
}
