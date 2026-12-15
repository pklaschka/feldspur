/** Stand-ins for media players and Web Audio in tests of what sounds: happy-dom has neither. */
import { vi } from "vite-plus/test";

/**
 * Players that play and stop as far as the page can tell, and Web Audio that routes nothing: happy-dom has neither.
 * Undo with `vi.unstubAllGlobals()` and `vi.restoreAllMocks()` after each test.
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
  vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockReturnValue(HTMLMediaElement.HAVE_ENOUGH_DATA);
  const createNode = () => ({ connect: (next: unknown) => next });
  const createMediaElementSource = vi.fn(createNode);
  vi.stubGlobal(
    "AudioContext",
    class {
      state = "running";
      destination = createNode();
      createMediaElementSource = createMediaElementSource;
      resume = async () => {};
      close = async () => {
        this.state = "closed";
      };
    },
  );
  vi.stubGlobal(
    "StereoPannerNode",
    class {
      connect = (next: unknown) => next;
    },
  );
  return { play, createMediaElementSource, isPlaying: (player: HTMLMediaElement) => playingPlayers.has(player) };
}
