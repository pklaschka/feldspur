/**
 * Which time mark a line gets that is being typed: a moment before the point heard, since one can only begin to type
 * once the words are heard. Tested in `apps/desktop/test/renderer/rooms/transcription/recording/room-transcription-transcript-lines.test.ts`.
 */
import { toMilliseconds } from "@feldspur/core/time";
import type { TranscriptLineView } from "../../../../../shared/api/index.ts";
import type { RecordingPlayerSnapshot } from "../../recordingPlayer/index.ts";
import { findTranscriptLineAtPosition } from "../transcriptLines.ts";

/** How long it takes from the first word heard to the first character typed. */
const TYPING_REACTION_DURATION_MS = toMilliseconds({ seconds: 1, milliseconds: 500 });

/**
 * The time mark of a line whose first character is typed now: `TYPING_REACTION_DURATION_MS` before the point heard; at
 * a faster tempo more of the recording goes by meanwhile, so the lead grows with it. It never reaches back behind
 * what was heard: not before the point the playback was last sent to (whoever jumps to a point and types there means
 * that point), and it stays 1 ms after the line before, so lines stand in the order they are typed.
 *
 * @param transcriptLines The recording's lines, those on their way into the project included, sorted by time mark.
 * @returns The time mark in whole ms from the start of the file.
 */
export function getNewTranscriptLineAtMediaMs(
  snapshot: Pick<RecordingPlayerSnapshot, "positionMediaMs" | "listeningStartMediaMs" | "playbackRate">,
  transcriptLines: readonly Pick<TranscriptLineView, "atMediaMs">[],
): number {
  const { positionMediaMs, listeningStartMediaMs, playbackRate } = snapshot;
  const previousTranscriptLine = findTranscriptLineAtPosition(transcriptLines, positionMediaMs);
  const earliestAtMediaMs = Math.max(
    listeningStartMediaMs,
    previousTranscriptLine ? previousTranscriptLine.atMediaMs + 1 : 0,
  );
  const leadDurationMs = TYPING_REACTION_DURATION_MS * playbackRate;
  return Math.round(Math.min(positionMediaMs, Math.max(positionMediaMs - leadDurationMs, earliestAtMediaMs)));
}
