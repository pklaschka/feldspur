/**
 * Volume when listening: a recording that sounds in the app goes through the same gain, compressor and limiter as in
 * the montage video, with the numbers from `@feldspur/core/volume` (`getAppliedVolume`, `COMPRESSOR`, `LIMIT_DB`;
 * the FFmpeg side is `getAppliedVolumeFFmpegFilter` in `packages/media/src/analysis/audio.ts`). The file itself stays as it
 * is.
 *
 * A media element can be handed to Web Audio only once in its life, and only when it was loaded with
 * `crossOrigin="anonymous"`; otherwise it stays silent. So the routing of a player stays with its element
 * (`applyVolume`), and a player that never needed one is left alone.
 *
 * Players that are to run in step all go through Web Audio or none does: from `play()` to the first sound it takes a
 * player about 85 ms on its own, but next to nothing in Web Audio (measured in the app on Linux).
 */
import { SECOND_DURATION_MS } from "@feldspur/core/time";
import { type AppliedVolume, COMPRESSOR, LIMIT_DB, toGain } from "@feldspur/core/volume";

/**
 * Gain, compressor and limiter for one sound, as a piece of a Web Audio graph: what comes in at `inputNode` leaves at
 * `outputNode` with the applied volume. Whoever builds the graph connects its source to `inputNode` and `outputNode` to
 * where the sound goes on.
 */
export interface VolumeRouting {
  inputNode: AudioNode;
  /** Its gain is free for how loud someone listens (`setListeningGain`). */
  outputNode: GainNode;
  /** Changes what is done to the sound; `null` passes it through unchanged. */
  setAppliedVolume: (appliedVolume: AppliedVolume | null) => void;
}

/** A player that `applyVolume` handed to Web Audio: the node it became there, and the routing behind it. */
interface PlayerRouting {
  mediaSource: MediaElementAudioSourceNode;
  volumeRouting: VolumeRouting;
}

/**
 * The limiter at the end of the chain as Web Audio can build it: a compressor that lets next to nothing above
 * `LIMIT_DB` through (20:1, the steepest Web Audio allows, without a knee), the counterpart of FFmpeg's `alimiter`.
 * Attack and release are those `alimiter` has by default, as the montage leaves them as they are.
 */
const LIMITER = { ratio: 20, kneeDb: 0, attackSeconds: 0.005, releaseSeconds: 0.05 } as const;

/**
 * The routing of each player that `applyVolume` handed to Web Audio. Kept after `releaseVolume` as well: Web Audio
 * accepts a player only once in its life, so a released player that plays again is reconnected through it.
 */
const routingsByPlayer = new WeakMap<HTMLMediaElement, PlayerRouting>();

/** One audio context for every player routed by `applyVolume`, made when the first one needs it. */
let sharedAudioContext: AudioContext | null = null;

/**
 * Builds the volume routing for one sound in `audioContext`.
 *
 * @param appliedVolume What is done to the sound at first (`getAppliedVolume`); `null` passes it through unchanged.
 */
export function createVolumeRouting(audioContext: AudioContext, appliedVolume: AppliedVolume | null): VolumeRouting {
  const inputNode = new GainNode(audioContext);
  const outputNode = new GainNode(audioContext);
  // Web Audio adds the makeup gain itself (`COMPRESSOR.makeupDb` is its formula), FFmpeg gets it spelled out.
  const compressor = new DynamicsCompressorNode(audioContext, {
    threshold: COMPRESSOR.thresholdDb,
    ratio: COMPRESSOR.ratio,
    knee: COMPRESSOR.kneeDb,
    attack: COMPRESSOR.attackDurationMs / SECOND_DURATION_MS,
    release: COMPRESSOR.releaseDurationMs / SECOND_DURATION_MS,
  });
  const limiter = new DynamicsCompressorNode(audioContext, {
    threshold: LIMIT_DB,
    ratio: LIMITER.ratio,
    knee: LIMITER.kneeDb,
    attack: LIMITER.attackSeconds,
    release: LIMITER.releaseSeconds,
  });
  let currentAppliedVolume: AppliedVolume | null | undefined;
  const setAppliedVolume = (nextAppliedVolume: AppliedVolume | null) => {
    const isSame =
      currentAppliedVolume !== undefined &&
      currentAppliedVolume?.gainDb === nextAppliedVolume?.gainDb &&
      currentAppliedVolume?.isVolumeCompressed === nextAppliedVolume?.isVolumeCompressed;
    if (isSame) return;
    currentAppliedVolume = nextAppliedVolume;
    for (const node of [inputNode, compressor, limiter]) node.disconnect();
    inputNode.gain.value = nextAppliedVolume ? toGain(nextAppliedVolume.gainDb) : 1;
    // Unchanged means untouched: no limiter either, as the montage applies no filter then.
    if (!nextAppliedVolume) inputNode.connect(outputNode);
    else if (nextAppliedVolume.isVolumeCompressed) inputNode.connect(compressor).connect(limiter).connect(outputNode);
    else inputNode.connect(limiter).connect(outputNode);
  };
  setAppliedVolume(appliedVolume);
  return { inputNode, outputNode, setAppliedVolume };
}

/**
 * Closes that audio context. Only for a page that goes away as a whole (the embedded viewer): a running one keeps the
 * players connected to it, and with them the document, until Chromium tidies up by itself. The players routed so far
 * stay silent.
 */
export function closeSharedAudioContext(): void {
  // Rejected when it is closed already: then there is nothing left to do.
  void sharedAudioContext?.close().catch(() => undefined);
  sharedAudioContext = null;
}

/**
 * Lets a player sound with the volume that applies to its recording. The first call with a volume hands the player to
 * Web Audio, later calls change what its routing does (and connect it again after `releaseVolume`); calling it again
 * with the same volume costs nothing, so it may be called at every frame. A player whose sound stays unchanged and
 * that was never routed is left alone, unless `setListeningGain` routes it.
 *
 * The player must have been loaded with `crossOrigin="anonymous"`, and must not be routed by anyone else.
 *
 * @param appliedVolume What is done to the sound (`getAppliedVolume`); `null` leaves it as it is in the file.
 */
export function applyVolume(player: HTMLMediaElement, appliedVolume: AppliedVolume | null): void {
  const knownRouting = routingsByPlayer.get(player);
  if (knownRouting) {
    connectToLoudspeakers(knownRouting);
    knownRouting.volumeRouting.setAppliedVolume(appliedVolume);
  } else if (appliedVolume) createPlayerRouting(player, appliedVolume);
}

/**
 * Sets how loud a player is heard, on top of the volume of its recording; 0 silences it. Safe while the player runs in
 * step with others: its position stays exact. Hands the player to Web Audio if `applyVolume` has not.
 *
 * It is done behind the routing and not at the player itself (`volume`, `muted`), for two reasons:
 * - A player whose own sound is off runs by another clock in Chromium. Its position jumps by about 45 ms each time the
 *   sound goes off or on, and the picture with it.
 * - The compressor and the limiter come after the player's own `volume` and would make up for most of it: a raised
 *   recording would stay as loud until the sound falls below their threshold.
 *
 * @param listeningGain Factor for the sound, 0 … 1.
 */
export function setListeningGain(player: HTMLMediaElement, listeningGain: number): void {
  const playerRouting = routingsByPlayer.get(player) ?? createPlayerRouting(player, null);
  playerRouting.volumeRouting.outputNode.gain.value = listeningGain;
}

/**
 * Takes a player out of the audio graph while it is not needed, so the graph does not keep it: a player made in
 * passing (the sounds of the time axis) once it stops, a player in the page as it leaves the page or its recording
 * changes (`usePlayerVolume`). A later `applyVolume` connects it again.
 */
export function releaseVolume(player: HTMLMediaElement): void {
  const playerRouting = routingsByPlayer.get(player);
  if (!playerRouting) return;
  playerRouting.mediaSource.disconnect();
  playerRouting.volumeRouting.outputNode.disconnect();
}

/** Hands a player to Web Audio, which can be done only once in its life, and connects it to the loudspeakers. */
function createPlayerRouting(player: HTMLMediaElement, appliedVolume: AppliedVolume | null): PlayerRouting {
  sharedAudioContext ??= new AudioContext();
  const audioContext = sharedAudioContext;
  const playerRouting = {
    mediaSource: audioContext.createMediaElementSource(player),
    volumeRouting: createVolumeRouting(audioContext, appliedVolume),
  };
  connectToLoudspeakers(playerRouting);
  // A context made without a click right before it waits; playing is what wakes it.
  player.addEventListener("play", () => void audioContext.resume());
  if (!player.paused) void audioContext.resume();
  routingsByPlayer.set(player, playerRouting);
  return playerRouting;
}

/**
 * Leads a player's sound through its routing to the loudspeakers; connecting what is connected already changes nothing.
 */
function connectToLoudspeakers({ mediaSource, volumeRouting }: PlayerRouting): void {
  mediaSource.connect(volumeRouting.inputNode);
  volumeRouting.outputNode.connect(mediaSource.context.destination);
}
