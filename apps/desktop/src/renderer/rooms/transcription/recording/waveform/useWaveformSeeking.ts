import { type KeyboardEvent, type PointerEvent, useRef } from "react";
import { KEY_STEP_DURATION_MS, LARGE_KEY_STEP_DURATION_MS, SEEK_KEY_TARGETS } from "../../../../session/index.ts";
import { transcription } from "../../store.ts";
import type { RecordingPlayer } from "../../recordingPlayer/index.ts";
import { WAVEFORM_OVERVIEW_ATTRIBUTE } from "./WaveformOverview.tsx";
import { getMediaMsAtWaveformFraction, getWaveformWindow } from "../../model/index.ts";

/** The stretch of the recording a press maps onto while the pointer stays down: from edge to edge of what it hit. */
interface SeekDrag {
  fromMediaMs: number;
  toMediaMs: number;
  /** The element whose width the stretch spans: the waveform, or the strip with the whole file. */
  element: Element;
}

/** Marks the band of a note in the waveform with the note's id: a press on it points the note out in the list. */
export const WAVEFORM_NOTE_BAND_ATTRIBUTE = "data-source-note-id";

/**
 * Seeking in the waveform with pointer and keyboard. A press goes to the point under the pointer and dragging goes
 * on from there; the stretch under the pointer is the one shown at the press and stays that for the whole drag, so the
 * point does not run away while the waveform moves below the pointer. A press on the strip with the whole file means
 * a point of the whole file, a press on the band of a note also points the note out. ← and → go a second, with Shift
 * five, Home and End to the ends.
 *
 * @param waveformWindowDurationMs How much time the waveform shows.
 * @returns The handlers for the slider element.
 */
export function useWaveformSeeking(player: RecordingPlayer, waveformWindowDurationMs: number) {
  const seekDrag = useRef<SeekDrag | null>(null);
  const seekToPointer = (event: PointerEvent<HTMLElement>) => {
    const drag = seekDrag.current;
    if (!drag) return;
    const box = drag.element.getBoundingClientRect();
    if (box.width === 0) return;
    const fraction = (event.clientX - box.left) / box.width;
    player.seek(getMediaMsAtWaveformFraction(drag, fraction, player.getSnapshot().recordingDurationMs));
  };
  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0 || !(event.target instanceof Element)) return;
    const { positionMediaMs, recordingDurationMs } = player.getSnapshot();
    const overview = event.target.closest(`[${WAVEFORM_OVERVIEW_ATTRIBUTE}]`);
    seekDrag.current = overview
      ? { fromMediaMs: 0, toMediaMs: recordingDurationMs, element: overview }
      : {
          ...getWaveformWindow(positionMediaMs, waveformWindowDurationMs, recordingDurationMs),
          element: event.currentTarget,
        };
    event.currentTarget.setPointerCapture(event.pointerId);
    seekToPointer(event);
    const sourceNoteId = event.target
      .closest(`[${WAVEFORM_NOTE_BAND_ATTRIBUTE}]`)
      ?.getAttribute(WAVEFORM_NOTE_BAND_ATTRIBUTE);
    if (sourceNoteId) transcription.send({ type: "showHighlight", highlight: { kind: "sourceNote", sourceNoteId } });
  };
  const endDrag = () => {
    seekDrag.current = null;
  };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    // With Alt, Ctrl or ⌘ the keys belong to commands (Alt and ↑ steps through the lines).
    if (event.altKey || event.ctrlKey || event.metaKey || !Object.hasOwn(SEEK_KEY_TARGETS, event.key)) return;
    event.preventDefault();
    const getTargetMediaMs = SEEK_KEY_TARGETS[event.key as keyof typeof SEEK_KEY_TARGETS];
    player.seek(
      getTargetMediaMs(player.getSnapshot(), event.shiftKey ? LARGE_KEY_STEP_DURATION_MS : KEY_STEP_DURATION_MS),
    );
  };
  return { onPointerDown, onPointerMove: seekToPointer, onPointerUp: endDrag, onPointerCancel: endDrag, onKeyDown };
}
