import { toMilliseconds } from "@feldspur/core/time";
import { useLingui } from "@lingui/react/macro";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import type { SessionView } from "../../../shared/api.ts";
import {
  Minimap,
  getContentRange,
  getMinimapMarks,
  formatMoment,
  type MinimapSeekDirection,
} from "../../session/index.ts";
import { announce } from "../../ui/index.ts";
import { findNextRecordingPoint, findRecordingPointAtPlainDateTimeMs } from "./minimapSeek.ts";
import type { RecordingPlayer } from "./recording/recordingPlayer.ts";
import type { TranscriptionSubject } from "./subject.ts";
import styles from "./TranscriptionMinimap.module.css";

/** Properties of `TranscriptionMinimap`. */
export interface TranscriptionMinimapProps {
  sessionView: SessionView;
  /** What the room shows; decides where the playhead stands and which recording a time is looked for in first. */
  subject: TranscriptionSubject;
  /** The player of the open recording; `null` while the room shows something else. */
  player: RecordingPlayer | null;
}

/** How long “Um 12:10 läuft keine Aufnahme.” stays at the strip. */
const NO_RECORDING_HINT_DURATION_MS = toMilliseconds({ seconds: 4 });

const NO_PLAYHEAD = { positionPlainDateTimeMs: null };

/**
 * The minimap of the room “Transkription”: the whole session in one line, a bar per recording, a dot per photo and
 * per diary entry with a time, a stroke along the lower edge per episode (if the session forms episodes), and the
 * playhead. A click or the arrow keys on it set the time: the open recording goes
 * there if it runs then, otherwise the recording that does is opened at that point, and when none runs the strip says
 * so for a moment; an arrow key that steps into a stretch without a recording goes on to the next recording that way.
 * The playhead of an open recording follows its player, which reports to the shared playback. While a diary entry is
 * open, the playhead marks the start of the time it refers to. Nothing is drawn for a session in which nothing has a
 * time yet.
 */
export function TranscriptionMinimap(props: TranscriptionMinimapProps) {
  const { sessionView, subject, player } = props;
  const { i18n, t } = useLingui();
  const navigate = useNavigate();
  const [noRecordingHint, setNoRecordingHint] = useState<string | null>(null);
  // Syncs a timer with the hint: it leaves by itself.
  useEffect(() => {
    if (noRecordingHint === null) return;
    const timer = setTimeout(() => setNoRecordingHint(null), NO_RECORDING_HINT_DURATION_MS);
    return () => clearTimeout(timer);
  }, [noRecordingHint]);
  const contentRange = getContentRange(sessionView);
  if (!contentRange) return null;
  const { bars, dots } = getMinimapMarks(sessionView.sources);
  const diaryEntryDots = sessionView.diaryEntries.flatMap((diaryEntry) =>
    diaryEntry.lookbackRange
      ? [{ id: `diaryEntry:${diaryEntry.id}`, plainDateTimeMs: diaryEntry.lookbackRange.endPlainDateTimeMs }]
      : [],
  );
  const openRecording = subject.kind === "recording" ? subject.source : null;
  const seek = (plainDateTimeMs: number, direction?: MinimapSeekDirection) => {
    const recordingPoint =
      findRecordingPointAtPlainDateTimeMs(sessionView, plainDateTimeMs, openRecording) ??
      // A key that stepped into a stretch without a recording goes on to the next recording that way.
      (direction ? findNextRecordingPoint(sessionView, plainDateTimeMs, direction) : null);
    if (!recordingPoint) {
      const moment = formatMoment(plainDateTimeMs, contentRange, i18n.locale);
      const hint = t({
        comment:
          "Room “Transkription”, shown for a moment at the strip with the whole session after a click on a time at which nothing was recorded; {moment}: the time like 10:15, with the day in front (14.09. 10:15) if the session lies on several days",
        message: `Um ${moment} läuft keine Aufnahme.`,
      });
      setNoRecordingHint(hint);
      announce(hint);
      return;
    }
    setNoRecordingHint(null);
    if (recordingPoint.source.id === openRecording?.id) return player?.seek(recordingPoint.atMediaMs);
    void navigate({
      to: ".",
      search: { source: recordingPoint.source.id, at: recordingPoint.atMediaMs },
    });
  };
  return (
    <div className={styles.transcriptionMinimap}>
      <Minimap
        fromPlainDateTimeMs={contentRange.startPlainDateTimeMs}
        toPlainDateTimeMs={contentRange.endPlainDateTimeMs}
        bars={bars}
        dots={[...dots, ...diaryEntryDots]}
        episodes={sessionView.episodes ?? undefined}
        {...getPlayheadProps(subject)}
        onSeek={seek}
      />
      {noRecordingHint !== null && <p className={styles.noRecordingHint}>{noRecordingHint}</p>}
    </div>
  );
}

/**
 * Where the playhead of the strip stands for a subject: for a recording on the time axis it follows the shared
 * playback (no property), for a diary entry it marks the start of the time the entry refers to, for a photo
 * when it was taken, otherwise there is
 * none.
 */
function getPlayheadProps(subject: TranscriptionSubject): { positionPlainDateTimeMs?: number | null } {
  if (subject.kind === "recording") return subject.source.startPlainDateTimeMs === null ? NO_PLAYHEAD : {};
  if (subject.kind === "diaryEntry")
    return { positionPlainDateTimeMs: subject.diaryEntry.lookbackRange?.startPlainDateTimeMs ?? null };
  if (subject.kind === "photoSubject") return { positionPlainDateTimeMs: subject.source.startPlainDateTimeMs };
  return NO_PLAYHEAD;
}
