import { useLocation } from "@tanstack/react-router";
import { useEffect } from "react";
import type { RecordingPlayer } from "./recording/recordingPlayer.ts";
import { HIGHLIGHT_DURATION_MS, transcription } from "./store.ts";

/**
 * What a navigation into the room can carry besides the address, in the router's `state` (so no value is added to the
 * address): `opensNewNote` asks for a new note on the recording, starting at the point the address names (“Notiz” in
 * the sidebar of the time axis); `highlightedSourceNoteId` names the note to point out (“Öffnen” in the list “Offen”).
 * Whoever navigates writes `state: { opensNewNote: true }`.
 */
interface TranscriptionArrivalState {
  opensNewNote?: boolean;
  highlightedSourceNoteId?: string;
}

/** The navigations whose `state` was already acted on, by the router's key, so “Zurück” onto one does not repeat it. */
const handledArrivalKeys = new Set<string>();

/**
 * Brings the room to where a navigation points: the playback of the open recording goes to the point the address
 * names and stands there (it does not start playing), also when the same address is opened again; what the
 * navigation's `state` asks for is handed to the room's store once.
 *
 * @param player The player of the open recording; `null` while the room shows something else.
 * @param atMediaMs The point the address names (`?at=`), in ms from the start of the file; `undefined` for none.
 */
export function useArrival(player: RecordingPlayer | null, atMediaMs: number | undefined): void {
  const arrivalKey = useLocation({ select: (location) => location.state.__TSR_key ?? location.state.key ?? "" });
  // The router's type of `state` knows only its own keys; what a navigation adds is read as what this room expects.
  const opensNewNote = useLocation({
    select: (location) => (location.state as TranscriptionArrivalState).opensNewNote === true,
  });
  const highlightedSourceNoteId = useLocation({
    select: (location) => (location.state as TranscriptionArrivalState).highlightedSourceNoteId,
  });
  // Syncs the player (outside React) with the point the address names; `arrivalKey` runs it again for a navigation to
  // the same address (the same search hit clicked twice).
  useEffect(() => {
    if (!player || atMediaMs === undefined) return;
    player.pause();
    player.seek(atMediaMs);
    transcription.send({
      type: "rememberPosition",
      sourceId: player.getSnapshot().sourceId,
      positionMediaMs: atMediaMs,
    });
  }, [player, atMediaMs, arrivalKey]);
  // Syncs the room's store with what the navigation asked for besides the address, once per navigation.
  useEffect(() => {
    if (!player || handledArrivalKeys.has(arrivalKey)) return;
    if (!opensNewNote && highlightedSourceNoteId === undefined) return;
    handledArrivalKeys.add(arrivalKey);
    if (opensNewNote) transcription.send({ type: "requestNewNote", sourceId: player.getSnapshot().sourceId });
    if (highlightedSourceNoteId !== undefined)
      transcription.send({
        type: "showHighlight",
        highlight: { kind: "sourceNote", sourceNoteId: highlightedSourceNoteId },
      });
  }, [player, arrivalKey, opensNewNote, highlightedSourceNoteId]);
}

/**
 * Ends the pointing out of whatever a jump led to (`highlight` in the room's store) after `HIGHLIGHT_DURATION_MS`, for
 * every part of the room in one place.
 */
export function useHighlightEnd(): void {
  const highlight = transcription.useValue((state) => state.highlight);
  // Syncs a timer with the highlight in the store: each new highlight gets its own full moment.
  useEffect(() => {
    if (!highlight) return;
    const timer = setTimeout(() => transcription.send({ type: "endHighlight" }), HIGHLIGHT_DURATION_MS);
    return () => clearTimeout(timer);
  }, [highlight]);
}
