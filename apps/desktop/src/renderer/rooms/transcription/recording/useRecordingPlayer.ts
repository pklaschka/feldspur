/**
 * The player of the recording that is open in the room: one per open recording, held by the room. Placeholder of
 * package B (Stufe 6), which creates the real `RecordingPlayer` here; until then the room gets a player that stands
 * still at the remembered point and never becomes ready.
 */
import { useState } from "react";
import type { SessionView, SourceView } from "../../../../shared/api.ts";
import { transcription, transcriptionSettings } from "../store.ts";
import type { RecordingPlayer, RecordingPlayerSnapshot } from "./recordingPlayer.ts";

/** A player without a medium: it keeps the point it is sent to and reports it, and never plays. */
function createStandInRecordingPlayer(source: SourceView): RecordingPlayer {
  const listeners = new Set<() => void>();
  let snapshot: RecordingPlayerSnapshot = {
    sourceId: source.id,
    positionMediaMs: transcription.get().positionMediaMsBySourceId[source.id] ?? 0,
    durationMs: source.durationMs ?? 0,
    isPlaying: false,
    playbackRate: transcriptionSettings.get().playbackRate,
    heardSourceId: source.id,
    isHeardSourceCovering: true,
    status: "loading",
  };
  const seek = (positionMediaMs: number) => {
    snapshot = { ...snapshot, positionMediaMs: Math.max(0, Math.min(snapshot.durationMs, positionMediaMs)) };
    for (const listener of listeners) listener();
  };
  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => snapshot,
    attach() {},
    play() {},
    pause() {},
    togglePlayback() {},
    seek,
    skip: (deltaDurationMs) => seek(snapshot.positionMediaMs + deltaDurationMs),
    setPlaybackRate() {},
    setHeardSource() {},
    dispose() {},
  };
}

/**
 * The player for the open recording. It starts at the point the room's store remembers for the recording
 * (`positionMediaMsBySourceId`) with the tempo and the heard recording kept there, stores the point again as the
 * recording is left, and is disposed then. A `seek` before the medium is ready is kept and applied once it is.
 *
 * @param source The open recording; `null` while the room shows something else.
 * @returns The player, the same object as long as the same recording is open; `null` without a recording.
 */
export function useRecordingPlayer(_sessionView: SessionView, source: SourceView | null): RecordingPlayer | null {
  const [standIn, setStandIn] = useState<{ sourceId: string; player: RecordingPlayer } | null>(null);
  if (!source) return null;
  if (standIn?.sourceId === source.id) return standIn.player;
  const player = createStandInRecordingPlayer(source);
  setStandIn({ sourceId: source.id, player });
  return player;
}
