import { useEffect, useState } from "react";
import type { SessionView, SourceView } from "../../../../shared/api.ts";
import {
  applyVolume,
  getAppliedVolumeOfSource,
  playback,
  releaseVolume,
  useMediaAddress,
} from "../../../platform/index.ts";
import { getPlayableRecordings, type PlayableRecording } from "../../../session/index.ts";
import { transcription, transcriptionSettings } from "../store.ts";
import { getHeardSourceCandidates } from "./heardSources.ts";
import { RecordingMediaPlayer, type HeardSound, type RecordingPlayerSession } from "./recordingMediaPlayer.ts";
import type { RecordingPlayer } from "./recordingPlayer.ts";

/** What the player needs of the session, from its view. */
function getRecordingPlayerSession(sessionView: SessionView, source: SourceView): RecordingPlayerSession {
  return {
    durationMs: source.durationMs,
    startPlainDateTimeMs: source.startPlainDateTimeMs,
    isOriginalMissing: source.file === "missing",
    appliedVolume: getAppliedVolumeOfSource(source),
    heardSourceCandidates: getHeardSourceCandidates(source, getPlayableRecordings(sessionView)),
  };
}

/**
 * The player for the open recording: one per open recording, held by the room. It starts at the point the room's
 * store remembers for the recording (`positionMediaMsBySourceId`) with the tempo and the heard recording kept there.
 * The point is stored again whenever the playback pauses and as the recording is left; a chosen tempo and a chosen
 * “Ton hören von” are stored as they change. The shared playback of the session follows the point, so the day strip
 * shows it. A `seek` before the medium is ready is kept and applied once it is.
 *
 * @param source The open recording; `null` while the room shows something else.
 * @returns The player, the same object as long as the same recording is open; `null` without a recording.
 */
export function useRecordingPlayer(sessionView: SessionView, source: SourceView | null): RecordingPlayer | null {
  const getMediaAddress = useMediaAddress();
  const [held, setHeld] = useState<{ sourceId: string; player: RecordingMediaPlayer } | null>(null);
  let player = held?.sourceId === source?.id ? (held?.player ?? null) : null;
  if (source && !player) {
    const createHeardSound = (recording: PlayableRecording): HeardSound => {
      const heardSound = new Audio();
      // Before the address: only a player loaded this way can be given its volume (`applyVolume`).
      heardSound.crossOrigin = "anonymous";
      heardSound.src = getMediaAddress(recording.sourceId);
      applyVolume(heardSound, recording.appliedVolume);
      return heardSound;
    };
    player = new RecordingMediaPlayer({
      sourceId: source.id,
      session: getRecordingPlayerSession(sessionView, source),
      positionMediaMs: transcription.get().positionMediaMsBySourceId[source.id] ?? 0,
      playbackRate: transcriptionSettings.get().playbackRate,
      heardSourceId: transcription.get().heardSourceIdBySourceId[source.id] ?? source.id,
      createHeardSound,
      applyVolume: (mediaPlayer, appliedVolume) => applyVolume(mediaPlayer as HTMLMediaElement, appliedVolume),
      releaseVolume: (mediaPlayer) => releaseVolume(mediaPlayer as HTMLMediaElement),
      reportPlainDateTimeMs: playback.tick,
    });
    setHeld({ sourceId: source.id, player });
  }
  // Syncs the player (outside React) with every new view of the session: length, place on the time axis, volumes.
  useEffect(() => {
    if (player && source) player.updateSession(getRecordingPlayerSession(sessionView, source));
  }, [player, sessionView, source]);
  // Syncs the room's stores with the player: what it stands at when it pauses, the tempo and the heard recording as
  // they change; as the recording is left (or the room), the player stops and its point is kept.
  useEffect(() => {
    if (!player) return;
    const stopRemembering = player.subscribe(() => rememberPlayerState(player));
    return () => {
      stopRemembering();
      player.dispose();
      rememberPlayerState(player);
    };
  }, [player]);
  return player;
}

/** Writes what the player stands at into the room's stores, where it differs from what they hold. */
function rememberPlayerState(player: RecordingPlayer): void {
  const { sourceId, positionMediaMs, isPlaying, playbackRate, heardSourceId } = player.getSnapshot();
  const remembered = transcription.get();
  // Not while it plays: the point changes 60 times a second then, and the pause stores where it came to stand.
  if (!isPlaying && remembered.positionMediaMsBySourceId[sourceId] !== positionMediaMs)
    transcription.send({ type: "rememberPosition", sourceId, positionMediaMs });
  if ((remembered.heardSourceIdBySourceId[sourceId] ?? sourceId) !== heardSourceId)
    transcription.send({ type: "setHeardSource", sourceId, heardSourceId });
  if (transcriptionSettings.get().playbackRate !== playbackRate)
    transcriptionSettings.send({ type: "setPlaybackRate", playbackRate });
}
