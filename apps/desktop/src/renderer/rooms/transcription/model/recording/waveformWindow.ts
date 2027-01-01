/**
 * Which stretch of a recording the waveform of the room “Transkription” shows around the point of the playback, and
 * in which tiles its peaks are fetched. Pure, tested in `apps/desktop/test/renderer/rooms/transcription/recording/room-transcription-waveform-window.test.ts`.
 */
/** The stretch of a recording the waveform shows, and where the mark of the playback is in it. */
export interface WaveformWindow {
  /** The left edge, in ms from the start of the file. */
  fromMediaMs: number;
  /** The right edge, in ms from the start of the file; always `waveformWindowDurationMs` after the left one. */
  toMediaMs: number;
  /** Where the mark is between the left edge (0) and the right one (1). */
  markFraction: number;
}

/** Where in the waveform the mark of the playback is while the recording reaches beyond both edges. */
const WAVEFORM_MARK_FRACTION = 0.25;

/**
 * The stretch the waveform shows: the mark of the playback stays at a quarter of the width and the sound moves past
 * below it. Near the start and the end of the file the stretch stops at the file's edge and the mark moves instead. A
 * recording shorter than the window starts at the left edge; after its end the rest stays empty.
 *
 * @param positionMediaMs The current point of the playback, in ms from the start of the file.
 * @param waveformWindowDurationMs How much time the waveform shows (“Ausschnitt”).
 * @param recordingDurationMs Length of the recording.
 */
export function getWaveformWindow(
  positionMediaMs: number,
  waveformWindowDurationMs: number,
  recordingDurationMs: number,
): WaveformWindow {
  const latestFromMediaMs = Math.max(0, recordingDurationMs - waveformWindowDurationMs);
  const fromMediaMs = Math.min(
    latestFromMediaMs,
    Math.max(0, positionMediaMs - WAVEFORM_MARK_FRACTION * waveformWindowDurationMs),
  );
  return {
    fromMediaMs,
    toMediaMs: fromMediaMs + waveformWindowDurationMs,
    markFraction: Math.min(1, Math.max(0, (positionMediaMs - fromMediaMs) / waveformWindowDurationMs)),
  };
}

/**
 * The tiles whose peaks the waveform holds for the window shown. Each tile is as long as the window; the tiles follow
 * each other without gaps from the start of the file, so their peaks are fetched once and can be reused. Besides the
 * tiles the window touches, the neighbour on each side is included too, so its peaks are there before the playback
 * reaches it.
 *
 * @returns The tiles' numbers, counted from 0 at the start of the file, in order; none is beyond the file's end.
 */
export function getWaveformTileIndices(
  waveformWindow: Pick<WaveformWindow, "fromMediaMs" | "toMediaMs">,
  waveformWindowDurationMs: number,
  recordingDurationMs: number,
): number[] {
  const lastTileIndex = Math.max(0, Math.ceil(recordingDurationMs / waveformWindowDurationMs) - 1);
  const firstShownTileIndex = Math.floor(waveformWindow.fromMediaMs / waveformWindowDurationMs);
  const lastShownTileIndex = Math.ceil(waveformWindow.toMediaMs / waveformWindowDurationMs) - 1;
  const tileIndices: number[] = [];
  for (
    let tileIndex = Math.max(0, firstShownTileIndex - 1);
    tileIndex <= Math.min(lastTileIndex, lastShownTileIndex + 1);
    tileIndex++
  )
    tileIndices.push(tileIndex);
  return tileIndices;
}

/**
 * The point of the recording under a place of the waveform.
 *
 * @param waveformFraction The place between the left edge (0) and the right one (1); beyond them counts as the edge.
 * @returns The point in ms from the start of the file, inside the recording.
 */
export function getMediaMsAtWaveformFraction(
  waveformWindow: Pick<WaveformWindow, "fromMediaMs" | "toMediaMs">,
  waveformFraction: number,
  recordingDurationMs: number,
): number {
  const fraction = Math.min(1, Math.max(0, waveformFraction));
  const mediaMs = waveformWindow.fromMediaMs + fraction * (waveformWindow.toMediaMs - waveformWindow.fromMediaMs);
  return Math.round(Math.min(recordingDurationMs, Math.max(0, mediaMs)));
}
