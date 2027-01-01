import { useEffect, useState } from "react";
import type { SessionView, SourceView } from "../../../../shared/api/index.ts";
import { playback, useMediaAddress } from "../../../platform/index.ts";
import {
  getAppliedVolumeOfSource,
  getAudioSourceCandidatesOfSession,
  type PlayableRecording,
} from "../../../model/index.ts";
import { transcription, transcriptionSettings } from "../store.ts";
import type { AudioSourceSound } from "./audioSourcePlayer.ts";
import { RecordingMediaPlayer } from "./recordingMediaPlayer.ts";
import type { RecordingPlayerSession } from "./recordingMediaPlayerOptions.ts";
import type { RecordingPlayer } from "./recordingPlayer.ts";
import { applyVolume, releaseVolume } from "../../../sound/index.ts";

/**
 * The player for the open recording: one per open recording, held by the room. It starts at the point the room's
 * store remembers for the recording (`positionMediaMsBySourceId`) with the tempo and the audible recording kept there.
 * The point is stored again whenever the playback pauses and as the recording is left; a chosen tempo and a chosen
 * “Ton hören von” are stored as they change. The shared playback of the session follows the point, so the minimap
 * shows it. A `seek` before the media element is ready is kept and applied once it is.
 *
 * @param source The open recording; `null` while the room shows something else.
 * @returns The player, the same object as long as the same recording is open; `null` without a recording.
 */
export function useRecordingPlayer(sessionView: SessionView, source: SourceView | null): RecordingPlayer | null {
  const getMediaAddress = useMediaAddress();
  const [held, setHeld] = useState<{ sourceId: string; player: RecordingMediaPlayer } | null>(null);
  const isPlayerOfSource = held?.sourceId === source?.id;
  let player = isPlayerOfSource ? (held?.player ?? null) : null;
  if (source && !player) {
    const createAudioSourceSound = (recording: PlayableRecording): AudioSourceSound => {
      const audioSourceSound = new Audio();
      // Before the address: only a player loaded this way can be given its volume (`applyVolume`).
      audioSourceSound.crossOrigin = "anonymous";
      audioSourceSound.src = getMediaAddress(recording.sourceId);
      applyVolume(audioSourceSound, recording.appliedVolume);
      return audioSourceSound;
    };
    player = new RecordingMediaPlayer({
      sourceId: source.id,
      session: getRecordingPlayerSession(sessionView, source),
      positionMediaMs: transcription.get().positionMediaMsBySourceId[source.id] ?? 0,
      playbackRate: transcriptionSettings.get().playbackRate,
      audioSourceId: transcription.get().audioSourceIdBySourceId[source.id] ?? source.id,
      createAudioSourceSound,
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
  // Syncs the room's stores with the player: the point it is at when it pauses, the tempo and the audible recording as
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

/** What the player needs of the session, from its view. */
function getRecordingPlayerSession(sessionView: SessionView, source: SourceView): RecordingPlayerSession {
  return {
    recordingDurationMs: source.durationMs,
    startPlainDateTimeMs: source.startPlainDateTimeMs,
    isOriginalMissing: source.file === "missing",
    appliedVolume: getAppliedVolumeOfSource(source),
    audioSourceCandidates: getAudioSourceCandidatesOfSession(sessionView, source),
  };
}

/** Writes the player's current state into the room's stores, where it differs from what they hold. */
function rememberPlayerState(player: RecordingPlayer): void {
  const { sourceId, positionMediaMs, isPlaying, playbackRate, audioSourceId } = player.getSnapshot();
  const remembered = transcription.get();
  // Not while it plays: the point changes 60 times a second then, and pausing stores the point where it stopped.
  if (!isPlaying && remembered.positionMediaMsBySourceId[sourceId] !== positionMediaMs)
    transcription.send({ type: "rememberPosition", sourceId, positionMediaMs });
  if ((remembered.audioSourceIdBySourceId[sourceId] ?? sourceId) !== audioSourceId)
    transcription.send({ type: "setAudioSource", sourceId, audioSourceId });
  if (transcriptionSettings.get().playbackRate !== playbackRate)
    transcriptionSettings.send({ type: "setPlaybackRate", playbackRate });
}
