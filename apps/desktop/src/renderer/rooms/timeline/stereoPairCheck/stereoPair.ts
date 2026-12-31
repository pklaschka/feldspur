/**
 * Listening to a suggestion or a set anchor (“Zur Kontrolle anhören”): which two recordings sound, from which point
 * of each file, and in which ear. A suggestion or an anchor names one moment in both files; both start the same span
 * before it, so they sound as it lays them. If it fits, they sound like one.
 */
import { SECOND_DURATION_MS, toMilliseconds } from "@feldspur/core/time";
import type { AppliedVolume } from "@feldspur/core/volume";
import type { SessionView, SourceView } from "../../../../shared/api.ts";
import { createVolumeRouting, getAppliedVolumeOfSource, type VolumeRouting } from "../../../platform/index.ts";
import { isPlacementUncertain } from "../../../session/index.ts";
import { getCorrectedPlaybackRate, SOUND_CORRECTION } from "../../../session/mediaSync/index.ts";
import type { StoredAnchorPoint } from "../anchors/anchorPoints.ts";

/** One of the two recordings that sound together. */
export interface StereoPairSide {
  sourceId: string;
  /** Short name of the file, such as “A-01”. */
  label: string;
  deviceLabel: string;
  /** Whether the file has a picture to show while it sounds. */
  isVideo: boolean;
  /** Whether Feldspur only assumes where the file lies on the time axis (`isPlacementUncertain`). */
  isPlacementUncertain: boolean;
  /** Where in the file listening starts, in ms from its start. */
  startMediaMs: number;
  /** Start of the file on the time axis; `null` while it has no position. */
  startPlainDateTimeMs: number | null;
  /** What is done to its sound while it plays, as in the montage video; `null`: it sounds as in the file. */
  appliedVolume: AppliedVolume | null;
}

/**
 * The two recordings of a suggestion or an anchor: the one the clock is measured against, and the one whose clock is
 * (or would be) synced.
 */
export interface StereoPair {
  /** Sounds in the left ear. */
  left: StereoPairSide;
  /** Sounds in the right ear. */
  right: StereoPairSide;
}

/**
 * The two points a stereo pair is made from: one moment, named by a point in each of two files, as a suggestion and
 * a set anchor both have it.
 */
export interface StereoPairPoints {
  /** The point in the file that sounds in the left ear. */
  left: StoredAnchorPoint;
  /** The point in the file that sounds in the right ear. */
  right: StoredAnchorPoint;
}

/**
 * The audio routing of a pair of players. `createMediaElementSource` takes a player only once in its life, also after
 * its `AudioContext` was closed, so the routing stays with the elements and is used again when an effect runs a second
 * time with the same elements (React's StrictMode does that as a component appears).
 */
interface EarRouting {
  audioContext: AudioContext;
  /** What is done to each player's sound before it reaches its ear (`setEarVolumes`). */
  volumeRoutings: Map<HTMLMediaElement, VolumeRouting>;
  /** The closing that `release` scheduled, called off when the same players are connected again right away. */
  closeTimer: ReturnType<typeof setTimeout> | null;
}

/** Listening starts this long before the moment that is named in both files, as far as both files reach back. */
const LEAD_IN_DURATION_MS = toMilliseconds({ seconds: 5 });

/** Where each recording sounds: all the way to one side, so the ear tells them apart. */
const PAN_BY_SIDE = { left: -1, right: 1 } as const satisfies Record<keyof StereoPair, number>;

/** How far apart two players may run before the one is put back in step with the other, by ear: an echo begins. */
const MAX_DRIFT_DURATION_MS = toMilliseconds({ milliseconds: 40 });

/** A pair sounds in real time. */
const PAIR_PLAYBACK_RATE = 1;

/** The routing of each player that went through `connectToEars`: both players of a pair share one routing. */
const earRoutings = new WeakMap<HTMLMediaElement, EarRouting>();

/**
 * The two recordings to listen to for a moment that is named in both, each from the same span before that moment.
 *
 * @returns `null` when one of the two files is not in the session any more.
 */
export function getStereoPair(
  { left, right }: StereoPairPoints,
  sessionView: Pick<SessionView, "sources">,
): StereoPair | null {
  const leftSource = sessionView.sources.find((source) => source.id === left.sourceId);
  const rightSource = sessionView.sources.find((source) => source.id === right.sourceId);
  if (!leftSource || !rightSource) return null;
  const leadInDurationMs = Math.min(LEAD_IN_DURATION_MS, left.atMediaMs, right.atMediaMs);
  return {
    left: getStereoPairSide(leftSource, left.atMediaMs - leadInDurationMs),
    right: getStereoPairSide(rightSource, right.atMediaMs - leadInDurationMs),
  };
}

/**
 * A recording as one side of a stereo pair.
 *
 * @param startMediaMs Where in the file listening starts, in ms from its start.
 */
export function getStereoPairSide(source: SourceView, startMediaMs: number): StereoPairSide {
  return {
    sourceId: source.id,
    label: source.label,
    deviceLabel: source.deviceLabel,
    isVideo: source.sourceKind === "video",
    isPlacementUncertain: isPlacementUncertain(source),
    startMediaMs,
    startPlainDateTimeMs: source.startPlainDateTimeMs,
    appliedVolume: getAppliedVolumeOfSource(source),
  };
}

/**
 * Routes each of the two players to its ear: the left player sounds only in the left ear, the right player only in the
 * right, each through a volume routing that passes the sound on unchanged until `setEarVolumes` says otherwise. The
 * first call for two players builds their audio routing. A later call with the same two players, before a release took
 * effect, finds that routing and keeps it, since a player cannot be routed a second time.
 *
 * @returns Lets go of the audio routing again: closes its `AudioContext` once the players are not connected again in
 *   the same task.
 */
export function connectToEars(leftPlayer: HTMLMediaElement, rightPlayer: HTMLMediaElement): () => void {
  const knownRouting = earRoutings.get(leftPlayer);
  const isKnownRoutingUsable =
    knownRouting !== undefined &&
    earRoutings.get(rightPlayer) === knownRouting &&
    knownRouting.audioContext.state !== "closed";
  const routing: EarRouting = isKnownRoutingUsable
    ? knownRouting
    : { audioContext: new AudioContext(), volumeRoutings: new Map(), closeTimer: null };
  if (!isKnownRoutingUsable) {
    for (const [player, pan] of [
      [leftPlayer, PAN_BY_SIDE.left],
      [rightPlayer, PAN_BY_SIDE.right],
    ] as const) {
      const ear = new StereoPannerNode(routing.audioContext, { pan });
      const volumeRouting = createVolumeRouting(routing.audioContext, null);
      routing.audioContext.createMediaElementSource(player).connect(volumeRouting.inputNode);
      volumeRouting.outputNode.connect(ear).connect(routing.audioContext.destination);
      routing.volumeRoutings.set(player, volumeRouting);
      earRoutings.set(player, routing);
    }
  }
  if (routing.closeTimer !== null) clearTimeout(routing.closeTimer);
  routing.closeTimer = null;
  return () => {
    routing.closeTimer = setTimeout(() => void routing.audioContext.close(), 0);
  };
}

/**
 * Gives each of two players routed by `connectToEars` the volume that applies to its recording, so a quiet and a
 * loud device can be compared by ear as they will sound in the montage video. Does nothing for players that are not
 * routed.
 */
export function setEarVolumes(
  leftPlayer: HTMLMediaElement,
  rightPlayer: HTMLMediaElement,
  appliedVolumes: Record<keyof StereoPair, AppliedVolume | null>,
): void {
  earRoutings.get(leftPlayer)?.volumeRoutings.get(leftPlayer)?.setAppliedVolume(appliedVolumes.left);
  earRoutings.get(rightPlayer)?.volumeRoutings.get(rightPlayer)?.setAppliedVolume(appliedVolumes.right);
}

/**
 * Lets both players sound from the given points of their files at the same moment: both stop, each goes to its point
 * and waits until it can play on, then both start together, so they do not sound apart by what one of them took to
 * load. A file that cannot play keeps both silent (its player reports the error).
 *
 * @param leftMediaMs, rightMediaMs Where in each file to start, in ms from its start.
 * @param signal Calls off a start that still waits for the files.
 */
export async function startPlayers(
  leftPlayer: HTMLMediaElement,
  rightPlayer: HTMLMediaElement,
  { leftMediaMs, rightMediaMs }: { leftMediaMs: number; rightMediaMs: number },
  signal: AbortSignal,
): Promise<void> {
  for (const player of [leftPlayer, rightPlayer]) {
    player.pause();
    player.playbackRate = PAIR_PLAYBACK_RATE;
  }
  leftPlayer.currentTime = leftMediaMs / SECOND_DURATION_MS;
  rightPlayer.currentTime = rightMediaMs / SECOND_DURATION_MS;
  await Promise.all([whenPlayable(leftPlayer, signal), whenPlayable(rightPlayer, signal)]);
  if (signal.aborted) return;
  // The routing may have been made without a click right before it; a suspended context would stay silent.
  void earRoutings.get(leftPlayer)?.audioContext.resume();
  for (const player of [leftPlayer, rightPlayer]) void player.play().catch(() => {});
}

/**
 * Whether the two sounding players drifted apart, further than the ear lets pass (one stalled for its file, say).
 * Both run on the same `AudioContext`, so a drift comes from such a stall, not from running at different speeds.
 *
 * @returns The points to start both from again, in step with the left player; `null` while they are in step.
 */
export function findPointsInStep(leftPlayer: HTMLMediaElement, rightPlayer: HTMLMediaElement, pair: StereoPair) {
  if (leftPlayer.seeking || rightPlayer.seeking) return null;
  const points = getPointsInStep(leftPlayer, pair);
  if (!points) return null;
  if (Math.abs(rightPlayer.currentTime * SECOND_DURATION_MS - points.rightMediaMs) <= MAX_DRIFT_DURATION_MS)
    return null;
  return points;
}

/**
 * Lets the right player catch up with the left one, or wait for it, by a slightly changed tempo while they are a
 * little apart, too little to start both anew (`findPointsInStep`). Call it again and again while the pair sounds.
 */
export function correctRightPlayerTempo(
  leftPlayer: HTMLMediaElement,
  rightPlayer: HTMLMediaElement,
  pair: StereoPair,
): void {
  const points = getPointsInStep(leftPlayer, pair);
  if (!points || leftPlayer.paused || rightPlayer.paused || leftPlayer.seeking || rightPlayer.seeking) return;
  const correctedPlaybackRate = getCorrectedPlaybackRate(
    {
      driftSeconds: rightPlayer.currentTime - points.rightMediaMs / SECOND_DURATION_MS,
      chosenPlaybackRate: PAIR_PLAYBACK_RATE,
      currentPlaybackRate: rightPlayer.playbackRate,
    },
    SOUND_CORRECTION,
  );
  if (rightPlayer.playbackRate !== correctedPlaybackRate) rightPlayer.playbackRate = correctedPlaybackRate;
}

/**
 * Where both players stand when the other recording is in step with the left player.
 *
 * @returns `null` while the left player stands before its starting point (the pair has not sounded yet).
 */
export function getPointsInStep(leftPlayer: HTMLMediaElement, pair: StereoPair) {
  const leftMediaMs = leftPlayer.currentTime * SECOND_DURATION_MS;
  if (leftMediaMs < pair.left.startMediaMs) return null;
  return {
    leftMediaMs,
    rightMediaMs: leftMediaMs + pair.right.startMediaMs - pair.left.startMediaMs,
  };
}

/** Puts a player at a point of its file, in ms from its start. */
export function setPlayerTime(player: HTMLMediaElement, mediaMs: number): void {
  player.currentTime = mediaMs / SECOND_DURATION_MS;
}

/** Resolves once the player has reached its new position and holds enough to play on, or the start is called off. */
function whenPlayable(player: HTMLMediaElement, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const check = () => {
      if (!signal.aborted && (player.seeking || player.readyState < HTMLMediaElement.HAVE_FUTURE_DATA)) return;
      for (const type of ["canplay", "seeked"] as const) player.removeEventListener(type, check);
      signal.removeEventListener("abort", check);
      resolve();
    };
    for (const type of ["canplay", "seeked"] as const) player.addEventListener(type, check);
    signal.addEventListener("abort", check);
    check();
  });
}
