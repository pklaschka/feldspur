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

/**
 * Routes each of the two players to its ear.
 *
 * @returns Lets go of the audio routing again.
 */
export function connectToEars(reference: HTMLMediaElement, proposed: HTMLMediaElement): () => void {
  const audioContext = new AudioContext();
  for (const [player, pan] of [
    [reference, PAN_BY_ROLE.reference],
    [proposed, PAN_BY_ROLE.proposed],
  ] as const) {
    const ear = new StereoPannerNode(audioContext, { pan });
    audioContext.createMediaElementSource(player).connect(ear).connect(audioContext.destination);
  }
  return () => void audioContext.close();
}

/** Lets both players sound from the starting points of the pair. A file that cannot play stays silent. */
export function startPlayers(reference: HTMLMediaElement, proposed: HTMLMediaElement, pair: ListenedPair): void {
  reference.currentTime = pair.reference.startMediaMs / 1000;
  proposed.currentTime = pair.proposed.startMediaMs / 1000;
  for (const player of [reference, proposed]) void player.play().catch(() => {});
}
