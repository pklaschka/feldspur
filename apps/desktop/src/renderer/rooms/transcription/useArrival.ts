import { useLocation } from "@tanstack/react-router";
import { useEffect } from "react";
import type { RecordingPlayer } from "./recording/recordingPlayer.ts";
import { HIGHLIGHT_DURATION_MS, transcription, type TranscriptionSearchMark } from "./store.ts";

declare module "@tanstack/react-router" {
  /**
   * What a navigation into the room “Transkription” can carry besides the address, in the router's `state` (so no value
   * is added to the address). Whoever navigates writes `state: { opensNewNote: true }`.
   */
  interface HistoryState {
    /** Asks for a new note on the recording, starting at the point the address names (“Notiz” on the time axis). */
    opensNewNote?: boolean;
    /** The note to point out (“Öffnen” in the list “Offen”). */
    highlightedSourceNoteId?: string;
    /** The hit of the search (Ctrl+K) that led here: its place is pointed out, the words found are marked. */
    searchMark?: TranscriptionSearchMark;
  }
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
  const opensNewNote = useLocation({ select: (location) => location.state.opensNewNote === true });
  const highlightedSourceNoteId = useLocation({ select: (location) => location.state.highlightedSourceNoteId });
  const searchMark = useLocation({ select: (location) => location.state.searchMark });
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
  // Syncs the room's store with the search hit that led here, once per navigation; it may lie in a photo, which has no
  // player.
  useEffect(() => {
    if (!searchMark || handledArrivalKeys.has(arrivalKey)) return;
    handledArrivalKeys.add(arrivalKey);
    transcription.send({ type: "showSearchHit", searchMark });
  }, [arrivalKey, searchMark]);
}

/**
 * Takes the marks off the words a search found with the next key or press anywhere, for every part of the room in one
 * place: a selection in a field ends the same way.
 */
export function useSearchMarkEnd(): void {
  const searchMark = transcription.useValue((state) => state.searchMark);
  // Syncs the store with the keyboard and the pointer while words are marked.
  useEffect(() => {
    if (!searchMark) return;
    const endSearchMark = () => transcription.send({ type: "endSearchMark" });
    document.addEventListener("keydown", endSearchMark, { capture: true, once: true });
    document.addEventListener("pointerdown", endSearchMark, { capture: true, once: true });
    return () => {
      document.removeEventListener("keydown", endSearchMark, { capture: true });
      document.removeEventListener("pointerdown", endSearchMark, { capture: true });
    };
  }, [searchMark]);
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
