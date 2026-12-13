/**
 * Listening to a suggestion (“Zur Kontrolle anhören”): which two recordings sound, from which point of each file, and
 * in which ear. The suggestion names one moment in both files; both start the same span before it, so they sound as
 * the suggestion lays them. If it fits, they sound like one.
 */
import { toMilliseconds } from "@feldspur/core/time";
import type { ProposalRow, SessionView, SourceRow } from "../../../shared/api.ts";

/** One of the two recordings that sound together. */
export interface ListenedRecording {
  sourceId: string;
  /** Short name of the file, such as “A-01”. */
  label: string;
  deviceLabel: string;
  /** Whether the file has a picture to show while it sounds. */
  isVideo: boolean;
  /** Where in the file listening starts, in ms from its start. */
  startMediaMs: number;
  /** Start of the file on the time axis; `null` while it has no position. */
  startPlainDateTimeMs: number | null;
}

/** The two recordings of a suggestion: the one the clock is measured against, and the one whose clock would be synced. */
export interface ListenedPair {
  /** Sounds in the left ear. */
  reference: ListenedRecording;
  /** Sounds in the right ear. */
  proposed: ListenedRecording;
}

/** Listening starts this long before the moment the suggestion names, as far as both files reach back. */
const LEAD_IN_DURATION_MS = toMilliseconds({ seconds: 5 });

/** Where each recording sounds: all the way to one side, so the ear tells them apart. */
const PAN_BY_ROLE = { reference: -1, proposed: 1 } as const satisfies Record<keyof ListenedPair, number>;

/**
 * The two recordings to listen to for a suggestion, each from the same span before the moment the suggestion names.
 *
 * @returns `null` when one of the two files is not in the session any more.
 */
export function getListenedPair(proposal: ProposalRow, view: Pick<SessionView, "rows">): ListenedPair | null {
  const referenceRow = view.rows.find((row) => row.id === proposal.a.sourceId);
  const proposedRow = view.rows.find((row) => row.id === proposal.b.sourceId);
  if (!referenceRow || !proposedRow) return null;
  const leadInDurationMs = Math.min(LEAD_IN_DURATION_MS, proposal.a.atMediaMs, proposal.b.atMediaMs);
  return {
    reference: toListenedRecording(referenceRow, proposal.a.atMediaMs - leadInDurationMs),
    proposed: toListenedRecording(proposedRow, proposal.b.atMediaMs - leadInDurationMs),
  };
}

function toListenedRecording(row: SourceRow, startMediaMs: number): ListenedRecording {
  return {
    sourceId: row.id,
    label: row.label,
    deviceLabel: row.deviceLabel,
    isVideo: row.kind === "video",
    startMediaMs,
    startPlainDateTimeMs: row.startPlainDateTimeMs,
  };
}

/** How far apart two players may run before the one is put back in step with the other, by ear: an echo begins. */
const MAX_DRIFT_DURATION_MS = toMilliseconds({ milliseconds: 40 });

/**
 * The audio routing of a pair of players. `createMediaElementSource` takes a player only once in its life, also after
 * its `AudioContext` was closed, so the routing stays with the elements and is used again when an effect runs a second
 * time with the same elements (React's StrictMode does that as a component appears).
 */
interface EarRouting {
  audioContext: AudioContext;
  /** The closing that `release` scheduled, called off when the same players are connected again right away. */
  closeTimer: ReturnType<typeof setTimeout> | null;
}

/** The routing of each player that went through `connectToEars`, both players of a pair under the same one. */
const earRoutings = new WeakMap<HTMLMediaElement, EarRouting>();

/**
 * Routes each of the two players to its ear. Connecting the same two players again, before the release took effect,
 * keeps their routing.
 *
 * @returns Lets go of the audio routing again: closes its `AudioContext` once the players are not connected again in
 *   the same task.
 */
export function connectToEars(reference: HTMLMediaElement, proposed: HTMLMediaElement): () => void {
  const knownRouting = earRoutings.get(reference);
  const routing =
    knownRouting && earRoutings.get(proposed) === knownRouting && knownRouting.audioContext.state !== "closed"
      ? knownRouting
      : createEarRouting(reference, proposed);
  if (routing.closeTimer !== null) clearTimeout(routing.closeTimer);
  routing.closeTimer = null;
  return () => {
    routing.closeTimer = setTimeout(() => void routing.audioContext.close(), 0);
  };
}

function createEarRouting(reference: HTMLMediaElement, proposed: HTMLMediaElement): EarRouting {
  const audioContext = new AudioContext();
  for (const [player, pan] of [
    [reference, PAN_BY_ROLE.reference],
    [proposed, PAN_BY_ROLE.proposed],
  ] as const) {
    const ear = new StereoPannerNode(audioContext, { pan });
    audioContext.createMediaElementSource(player).connect(ear).connect(audioContext.destination);
  }
  const routing = { audioContext, closeTimer: null };
  earRoutings.set(reference, routing);
  earRoutings.set(proposed, routing);
  return routing;
}

/**
 * Lets both players sound from the given points of their files at the same moment: both stop, each goes to its point and
 * waits until it can play on, then both start together, so they do not sound apart by what one of them took to load.
 * A file that cannot play keeps both silent (its player reports the error).
 *
 * @param referenceMediaMs, proposedMediaMs Where in each file to start, in ms from its start.
 * @param signal Calls off a start that still waits for the files.
 */
export async function startPlayers(
  reference: HTMLMediaElement,
  proposed: HTMLMediaElement,
  { referenceMediaMs, proposedMediaMs }: { referenceMediaMs: number; proposedMediaMs: number },
  signal: AbortSignal,
): Promise<void> {
  for (const player of [reference, proposed]) player.pause();
  reference.currentTime = referenceMediaMs / 1000;
  proposed.currentTime = proposedMediaMs / 1000;
  await Promise.all([whenPlayable(reference, signal), whenPlayable(proposed, signal)]);
  if (signal.aborted) return;
  // The routing may have been made without a click right before it; a suspended context would stay silent.
  void earRoutings.get(reference)?.audioContext.resume();
  for (const player of [reference, proposed]) void player.play().catch(() => {});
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

/**
 * Whether the two sounding players drifted apart, further than the ear lets pass (one stalled for its file, say).
 * Both run on the same `AudioContext`, so a drift comes from such a stall, not from running at different speeds.
 *
 * @returns The points to start both from again, in step with the reference; `null` while they are in step.
 */
export function findPointsInStep(reference: HTMLMediaElement, proposed: HTMLMediaElement, pair: ListenedPair) {
  if (reference.seeking || proposed.seeking) return null;
  const points = getPointsInStep(reference, pair);
  if (!points) return null;
  if (Math.abs(proposed.currentTime * 1000 - points.proposedMediaMs) <= MAX_DRIFT_DURATION_MS) return null;
  return points;
}

/**
 * Where both players stand when the other recording is in step with the reference's player.
 *
 * @returns `null` while the reference stands before its starting point (the pair has not sounded yet).
 */
export function getPointsInStep(reference: HTMLMediaElement, pair: ListenedPair) {
  const referenceMediaMs = reference.currentTime * 1000;
  if (referenceMediaMs < pair.reference.startMediaMs) return null;
  return {
    referenceMediaMs,
    proposedMediaMs: referenceMediaMs + pair.proposed.startMediaMs - pair.reference.startMediaMs,
  };
}

/** Puts a player at a point of its file, in ms from its start. */
export function setPlayerTime(player: HTMLMediaElement, mediaMs: number): void {
  player.currentTime = mediaMs / 1000;
}
