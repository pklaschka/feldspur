/**
 * Volume when listening: a recording that sounds in the app goes through the same gain, compressor and limiter as in
 * the montage video, with the numbers from `@feldspur/core/volume` (`getAppliedVolume`, `COMPRESSOR`, `LIMIT_DB`;
 * the FFmpeg side is `getAppliedVolumeFFmpegFilter` in `packages/media/src/audio.ts`). The file itself stays as it
 * is.
 *
 * A media element can be handed to Web Audio only once in its life, and only when it was loaded with
 * `crossOrigin="anonymous"`; otherwise it stays silent. So the routing of a player stays with its element
 * (`applyVolume`), and a player that never needed one is left alone.
 */
import { COMPRESSOR, getAppliedVolume, LIMIT_DB, toGain, type AppliedVolume } from "@feldspur/core/volume";
import type { SourceView } from "../../shared/api.ts";

/**
 * What is done to the sound of a file when it is listened to: the same as in the montage video, from its volume
 * setting and its measured volume level.
 *
 * @returns `null` when the sound stays as it is in the file, and for a file without sound.
 */
export function getAppliedVolumeOfSource(source: Pick<SourceView, "volume">): AppliedVolume | null {
  return source.volume && getAppliedVolume(source.volume.setting, source.volume.volumeLevelDb);
}

/**
 * The limiter at the end of the chain as Web Audio can build it: a compressor that lets next to nothing above
 * `LIMIT_DB` through, the counterpart of FFmpeg's `alimiter`.
 */
const LIMITER = { ratio: 20, kneeDb: 0, attackSeconds: 0.001, releaseSeconds: 0.1 } as const;

/**
 * Gain, compressor and limiter for one sound, as a piece of a Web Audio graph: what comes in at `input` leaves at
 * `output` with the applied volume. Whoever builds the graph connects its source to `input` and `output` to where the
 * sound goes on.
 */
export interface VolumeRouting {
  input: AudioNode;
  output: AudioNode;
  /** Changes what is done to the sound; `null` passes it through unchanged. */
  setAppliedVolume: (appliedVolume: AppliedVolume | null) => void;
}

/**
 * Builds the volume routing for one sound in `audioContext`.
 *
 * @param appliedVolume What is done to the sound at first (`getAppliedVolume`); `null` passes it through unchanged.
 */
export function createVolumeRouting(audioContext: AudioContext, appliedVolume: AppliedVolume | null): VolumeRouting {
  const input = new GainNode(audioContext);
  const output = new GainNode(audioContext);
  // Web Audio adds the makeup gain itself (`COMPRESSOR.makeupDb` is its formula), FFmpeg gets it spelled out.
  const compressor = new DynamicsCompressorNode(audioContext, {
    threshold: COMPRESSOR.thresholdDb,
    ratio: COMPRESSOR.ratio,
    knee: COMPRESSOR.kneeDb,
    attack: COMPRESSOR.attackMs / 1000,
    release: COMPRESSOR.releaseMs / 1000,
  });
  const limiter = new DynamicsCompressorNode(audioContext, {
    threshold: LIMIT_DB,
    ratio: LIMITER.ratio,
    knee: LIMITER.kneeDb,
    attack: LIMITER.attackSeconds,
    release: LIMITER.releaseSeconds,
  });
  let current: AppliedVolume | null | undefined;
  const setAppliedVolume = (next: AppliedVolume | null) => {
    const isSame = current !== undefined && current?.gainDb === next?.gainDb && current?.compress === next?.compress;
    if (isSame) return;
    current = next;
    for (const node of [input, compressor, limiter]) node.disconnect();
    input.gain.value = next ? toGain(next.gainDb) : 1;
    // Unchanged means untouched: no limiter either, as the montage applies no filter then.
    if (!next) input.connect(output);
    else if (next.compress) input.connect(compressor).connect(limiter).connect(output);
    else input.connect(limiter).connect(output);
  };
  setAppliedVolume(appliedVolume);
  return { input, output, setAppliedVolume };
}

/** One audio context for every player routed by `applyVolume`, made when the first one needs it. */
let sharedAudioContext: AudioContext | null = null;

/** The routing of each player that `applyVolume` handed to Web Audio. */
const routingsByPlayer = new WeakMap<HTMLMediaElement, VolumeRouting>();

/**
 * Lets a player sound with the volume that applies to its recording. The first call with a volume hands the player to
 * Web Audio, later calls change what its routing does; calling it again with the same volume costs nothing, so it may
 * be called at every frame. A player whose sound stays unchanged and that was never routed is left alone.
 *
 * The player must have been loaded with `crossOrigin="anonymous"`, and must not be routed by anyone else.
 *
 * @param appliedVolume What is done to the sound (`getAppliedVolume`); `null` leaves it as it is in the file.
 */
export function applyVolume(player: HTMLMediaElement, appliedVolume: AppliedVolume | null): void {
  const knownRouting = routingsByPlayer.get(player);
  if (knownRouting) {
    knownRouting.setAppliedVolume(appliedVolume);
    return;
  }
  if (!appliedVolume) return;
  sharedAudioContext ??= new AudioContext();
  const audioContext = sharedAudioContext;
  const routing = createVolumeRouting(audioContext, appliedVolume);
  audioContext.createMediaElementSource(player).connect(routing.input);
  routing.output.connect(audioContext.destination);
  // A context made without a click right before it waits; playing is what wakes it.
  player.addEventListener("play", () => void audioContext.resume());
  if (!player.paused) void audioContext.resume();
  routingsByPlayer.set(player, routing);
}

/**
 * Takes a player that is not needed any more out of the audio graph, so the graph does not keep it. For players made
 * in passing (the sounds of the time axis); a player in the page goes with its element.
 */
export function releaseVolume(player: HTMLMediaElement): void {
  routingsByPlayer.get(player)?.output.disconnect();
  routingsByPlayer.delete(player);
}
