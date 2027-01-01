// @vitest-environment happy-dom
/**
 * Room “Zeitachse”, the moment after “Abspielen” (`usePlayer`): several recordings under the playhead start together,
 * and until they do, the playhead waits.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { PROJECT, SESSION_ID, SESSION_VIEW } from "../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { playback } from "../../../../src/renderer/platform/playback.ts";
import { resetRoomStores } from "../../../../src/renderer/platform/roomStore.ts";
import { correctRightPlayerTempo } from "../../../../src/renderer/rooms/timeline/tasks/deviceClocks/stereoPairCheck/stereoPlayers.ts";
import { getStereoPair } from "../../../../src/renderer/rooms/timeline/model/stereoPair.ts";
import { findRecordingsAt, getPlayableRecordings } from "../../../../src/renderer/model/playback/playableRecordings.ts";
import { closeApps, openApp, press, settleAfter } from "../../shell/shell-app.tsx";
import { standInForPlayersAndWebAudio } from "../../../stand-in-players.ts";

const ROOM = `/session/${SESSION_ID}/timeline`;
/** A moment at which two recordings run: a second into the tripod camera's video, beside the recorder. */
const POSITION_PLAIN_DATE_TIME_MS =
  SESSION_VIEW.sources.find((source) => source.id === "v1")!.startPlainDateTimeMs! + 1000;
/** `HTMLMediaElement.HAVE_METADATA`, written out because happy-dom has no such constants. */
const HAVE_METADATA = 1;

describe("after “Abspielen”, while the recordings still load", () => {
  let players: ReturnType<typeof standInForPlayersAndWebAudio>;
  beforeEach(async () => {
    players = standInForPlayersAndWebAudio();
    vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockReturnValue(HAVE_METADATA);
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW });
    await settleAfter(() => playback.seek(POSITION_PLAIN_DATE_TIME_MS));
  });
  afterEach(() => {
    closeApps();
    resetRoomStores();
    playback.reset();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("the button offers “Anhalten” at once, nothing sounds, and the playhead waits", async () => {
    // Given
    const recordings = getPlayableRecordings(SESSION_VIEW);
    expect(findRecordingsAt(recordings, POSITION_PLAIN_DATE_TIME_MS).length).toBeGreaterThan(1);
    // When
    await press({ key: "F4", code: "F4" });
    // Then
    expect(document.querySelector('main button[aria-keyshortcuts="Space"]')!.textContent).toContain("Anhalten");
    expect(playback.get()).toEqual({
      positionPlainDateTimeMs: POSITION_PLAIN_DATE_TIME_MS,
      playing: true,
      isWarmingUp: true,
    });
    expect(players.play).not.toHaveBeenCalled();
  });

  it("“Anhalten” calls the start off", async () => {
    // When
    await press({ key: "F4", code: "F4" });
    await press({ key: "F4", code: "F4" });
    vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockReturnValue(4);
    await settleAfter(() => new Promise((resolve) => setTimeout(resolve, 50)));
    // Then
    expect(playback.get()).toMatchObject({ playing: false, isWarmingUp: false });
    expect(players.play).not.toHaveBeenCalled();
  });
});

describe("two recordings that sound together in “Zur Kontrolle anhören”", () => {
  const { a: left, b: right } = SESSION_VIEW.proposals[0]!;
  const pair = getStereoPair({ left, right }, SESSION_VIEW)!;

  it.each`
    rightOffsetSeconds | playbackRate | case
    ${0.005}           | ${1}         | ${"in step: the right one keeps its tempo"}
    ${-0.02}           | ${1.02}      | ${"the right one behind: it runs a little faster"}
    ${0.02}            | ${0.98}      | ${"the right one ahead: it runs a little slower"}
  `("$case", ({ rightOffsetSeconds, playbackRate }) => {
    // Given: both have played for a second
    const leftPlayer = createPlayingPlayer(pair.left.startMediaMs / 1000 + 1);
    const rightPlayer = createPlayingPlayer(pair.right.startMediaMs / 1000 + 1 + (rightOffsetSeconds as number));
    // When
    correctRightPlayerTempo(leftPlayer, rightPlayer, pair);
    // Then
    expect(rightPlayer.playbackRate).toBeCloseTo(playbackRate as number, 6);
    expect(leftPlayer.playbackRate).toBe(1);
  });
});

/** A player that plays, as far as the page can tell, at a point of its file in seconds. */
function createPlayingPlayer(currentTime: number): HTMLMediaElement {
  const player = document.createElement("audio");
  player.currentTime = currentTime;
  Object.defineProperties(player, { paused: { value: false }, seeking: { value: false } });
  return player;
}
