/** Stand-ins for media players and Web Audio in tests of what sounds: happy-dom has neither. */
import { vi } from "vite-plus/test";

/** `HTMLMediaElement.HAVE_ENOUGH_DATA`, written out because happy-dom has no such constants. */
const HAVE_ENOUGH_DATA = 4;

/** A Web Audio node as far as the tests follow it: what it is, how it was made, and where its sound goes next. */
interface StandInNode {
  kind: "source" | "gain" | "compressor" | "panner" | "destination";
  /** The audio context the node belongs to; the context's own destination belongs to none here. */
  context: { destination: StandInNode } | null;
  options: Record<string, number>;
  gain: { value: number };
  next: StandInNode | null;
  connect: (next: StandInNode) => StandInNode;
  disconnect: () => void;
}

/**
 * The node each player was handed to Web Audio as. Kept across tests: an audio context that outlives a test (the one
 * shared by `applyVolume`) goes on noting its players here.
 */
const sourceNodes = new WeakMap<HTMLMediaElement, StandInNode>();

/**
 * Hands a player to Web Audio. One for all tests, cleared by each `standInForPlayersAndWebAudio()`, for the same
 * reason: the audio context that outlives a test still reports here.
 */
const createMediaElementSource = vi.fn(function (this: { destination: StandInNode }, player: HTMLMediaElement) {
  const sourceNode = createStandInNode("source", this, {});
  sourceNodes.set(player, sourceNode);
  return sourceNode;
});

/**
 * Players that play and stop as far as the page can tell, and Web Audio that routes nothing but remembers where each sound would go (`getRouteOf`): happy-dom
 * has neither. Undo with `vi.unstubAllGlobals()` and `vi.restoreAllMocks()` after each test.
 */
export function standInForPlayersAndWebAudio() {
  const playingPlayers = new WeakSet<HTMLMediaElement>();
  const play = vi.fn(async function (this: HTMLMediaElement) {
    playingPlayers.add(this);
    this.dispatchEvent(new Event("play"));
  });
  vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(play);
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(function (this: HTMLMediaElement) {
    if (playingPlayers.delete(this)) this.dispatchEvent(new Event("pause"));
  });
  vi.spyOn(HTMLMediaElement.prototype, "paused", "get").mockImplementation(function (this: HTMLMediaElement) {
    return !playingPlayers.has(this);
  });
  vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockReturnValue(HAVE_ENOUGH_DATA);
  createMediaElementSource.mockClear();
  vi.stubGlobal(
    "AudioContext",
    class {
      state = "running";
      destination = createStandInNode("destination", null, {});
      createMediaElementSource = createMediaElementSource;
      resume = async () => {};
      close = async () => {
        this.state = "closed";
      };
    },
  );
  const stubNode = (name: string, kind: StandInNode["kind"]) =>
    vi.stubGlobal(
      name,
      // A constructor that returns an object hands out that object.
      function (audioContext: { destination: StandInNode }, options: Record<string, number> = {}) {
        return createStandInNode(kind, audioContext, options);
      },
    );
  stubNode("StereoPannerNode", "panner");
  stubNode("GainNode", "gain");
  stubNode("DynamicsCompressorNode", "compressor");
  /**
   * What a player's sound passes on its way to the loudspeakers, in order, each node with the values the tests look
   * at (a gain as a factor, a compressor by threshold in dB and ratio, a panner by its side). Empty for a player that
   * was never handed to Web Audio; without `"destination"` at the end, the player is cut off.
   */
  const getRouteOf = (player: HTMLMediaElement): string[] => {
    const route: string[] = [];
    for (let node = sourceNodes.get(player)?.next; node; node = node.next) {
      if (node.kind === "gain" && node.gain.value !== 1) route.push(`gain ×${node.gain.value.toFixed(2)}`);
      if (node.kind === "compressor") route.push(`compressor ${node.options.threshold} dB 1:${node.options.ratio}`);
      if (node.kind === "panner") route.push(`pan ${node.options.pan}`);
      if (node.kind === "destination") route.push("destination");
    }
    return route;
  };
  return {
    play,
    createMediaElementSource,
    getRouteOf,
    isPlaying: (player: HTMLMediaElement) => playingPlayers.has(player),
  };
}

function createStandInNode(
  kind: StandInNode["kind"],
  context: StandInNode["context"],
  options: Record<string, number>,
): StandInNode {
  const node: StandInNode = {
    kind,
    context,
    options,
    gain: { value: 1 },
    next: null,
    connect: (next) => (node.next = next),
    disconnect: () => (node.next = null),
  };
  return node;
}
