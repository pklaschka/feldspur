// @vitest-environment happy-dom
/**
 * Room “Zeitachse”, listening to a suggestion (`apps/desktop/src/renderer/rooms/timeline`): which two recordings sound
 * from where, and the pane “Zur Kontrolle anhören” as the user meets it. The sound itself (Web Audio, the players)
 * is the platform's; the tests stand in for it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { SessionView } from "../src/shared/api.ts";
import { PROJECT, SESSION_ID, VIEW } from "../src/renderer/gallery/fixtures.ts";
import { playback, resetRoomStores } from "../src/renderer/platform/index.ts";
import { connectToEars, getListenedPair } from "../src/renderer/rooms/timeline/listenedPair.ts";
import { step, timeline, type TimelineState } from "../src/renderer/rooms/timeline/store.ts";
import { click, closeApps, fire, openApp, press, settleAfter } from "./shell-app.tsx";

const ROOM = `/session/${SESSION_ID}/timeline`;
const PROPOSAL = VIEW.proposals[0]!;

describe("the two recordings of a suggestion", () => {
  it("start the same span before the moment the suggestion names", () => {
    // When: the moment lies at 22:20 of the reference and 0:20 of the phone's video
    const pair = getListenedPair(PROPOSAL, VIEW)!;

    // Then: five seconds before it in both
    expect(pair.reference).toMatchObject({ sourceId: "a1", label: "A-01", startMediaMs: 1_335_000 });
    expect(pair.proposed).toMatchObject({ sourceId: "v3", label: "V-03", startMediaMs: 15_000, isVideo: true });
  });

  it("start at the beginning of the file that does not reach back that far", () => {
    // Given: the moment lies two seconds into the phone's video
    const proposal = { ...PROPOSAL, b: { ...PROPOSAL.b, atMediaMs: 2_000 } };

    // When
    const pair = getListenedPair(proposal, VIEW)!;

    // Then
    expect(pair.proposed.startMediaMs).toBe(0);
    expect(pair.reference.startMediaMs).toBe(PROPOSAL.a.atMediaMs - 2_000);
  });

  it("are none when a file has left the session", () => {
    expect(getListenedPair(PROPOSAL, { rows: VIEW.rows.filter((row) => row.id !== "v3") })).toBeNull();
  });
});

describe("what the room remembers about listening", () => {
  it("unfolds the work area for the suggestion and forgets it when listening stops", () => {
    // Given
    const state: TimelineState = {
      rememberedAxisView: null,
      isWorkAreaCollapsed: true,
      listenedProposalId: null,
      anchoredDeviceId: null,
    };

    // When
    step(state, { type: "listenToProposal", anchorId: "proposal-1" });

    // Then
    expect(state).toMatchObject({ isWorkAreaCollapsed: false, listenedProposalId: "proposal-1" });

    // When
    step(state, { type: "stopListening" });

    // Then
    expect(state.listenedProposalId).toBeNull();
  });
});

/** Players that play and stop as far as the page can tell, and Web Audio that routes nothing: happy-dom has neither. */
function standInForPlayersAndWebAudio() {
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

describe("the routing of the two players to the ears", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("hands each player to Web Audio only once, also when the same players are connected again right away", () => {
    // Given: React's StrictMode runs the effect, cleans it up and runs it again with the same players
    const { createMediaElementSource } = standInForPlayersAndWebAudio();
    const reference = document.createElement("audio");
    const proposed = document.createElement("video");

    // When
    connectToEars(reference, proposed)();
    connectToEars(reference, proposed);

    // Then
    expect(createMediaElementSource).toHaveBeenCalledTimes(2);
  });
});

describe("the pane “Zur Kontrolle anhören”", () => {
  let players: ReturnType<typeof standInForPlayersAndWebAudio>;
  beforeEach(() => {
    players = standInForPlayersAndWebAudio();
  });
  afterEach(() => {
    closeApps();
    resetRoomStores();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const getRoom = () => document.querySelector("main")!;
  const getClockRow = (deviceLabel: string) =>
    [...getRoom().querySelectorAll("tbody tr")].find((row) => row.textContent.includes(deviceLabel));
  const getButton = (within: Element, text: string) =>
    [...within.querySelectorAll("button")].find((button) => button.textContent === text);
  const openListening = async (calls: Parameters<typeof openApp>[2] = {}) => {
    const app = await openApp(ROOM, PROJECT, { getSession: async () => VIEW, ...calls });
    await click(getButton(getClockRow("Handy Testperson A")!, "Anhören"));
    return app;
  };
  const getReferencePlayer = () => getRoom().querySelector("audio")!;
  const getProposedPlayer = () => getRoom().querySelector("video")!;

  it("takes the place of the table, says what the suggestion is and which recording is in which ear", async () => {
    // When
    await openListening();

    // Then
    const text = getRoom().textContent;
    expect(getRoom().querySelector("tbody")).toBeNull();
    expect(text).toContain("Zur Kontrolle anhören");
    expect(text).toContain("Vorschlag: Handy Testperson A geht 0:12 vor.");
    expect(text).toContain("A-01 · Rekorderim linken Ohr");
    expect(text).toContain("V-03 · Handy Testperson Aim rechten Ohr");
    expect(document.activeElement?.textContent).toBe("Vorschlag: Handy Testperson A geht 0:12 vor.");
  });

  it("lets both recordings sound from their starting points as it appears", async () => {
    // When
    await openListening();

    // Then: the reference as sound only, the phone's video with its picture
    const reference = getRoom().querySelector("audio")!;
    const proposed = getRoom().querySelector("video")!;
    expect(players.play).toHaveBeenCalledTimes(2);
    expect(reference.currentTime).toBe(1335);
    expect(proposed.currentTime).toBe(15);
    expect(reference.crossOrigin).toBe("anonymous");
    expect(proposed.crossOrigin).toBe("anonymous");
    // And: the red line stands where the reference starts
    const { startPlainDateTimeMs } = VIEW.rows.find((row) => row.id === "a1")!;
    expect(playback.get().positionPlainDateTimeMs).toBe(startPlainDateTimeMs! + 1_335_000);
  });

  it("stops and goes on with the button above the axis, as the space bar does", async () => {
    // Given: the pair has sounded for five seconds
    await openListening();
    const getPlaybackButton = () => getRoom().querySelector<HTMLButtonElement>('button[aria-keyshortcuts="Space"]')!;
    expect(getPlaybackButton().textContent).toContain("Anhalten");
    getReferencePlayer().currentTime = 1_340;

    // When
    await click(getPlaybackButton());

    // Then
    expect(players.isPlaying(getReferencePlayer())).toBe(false);
    expect(players.isPlaying(getProposedPlayer())).toBe(false);

    // When
    await click(getPlaybackButton());

    // Then: both go on where they stopped, in step
    expect(players.isPlaying(getReferencePlayer())).toBe(true);
    expect(players.isPlaying(getProposedPlayer())).toBe(true);
    expect(getReferencePlayer().currentTime).toBe(1340);
    expect(getProposedPlayer().currentTime).toBe(20);
  });

  it("sounds again from the start with “Noch einmal anhören”, whether the pair sounds or not", async () => {
    // Given
    await openListening();
    getReferencePlayer().currentTime = 1_340;

    // When: while it sounds
    await click(getButton(getRoom(), "Noch einmal anhören"));

    // Then
    expect(getReferencePlayer().currentTime).toBe(1335);
    expect(players.isPlaying(getProposedPlayer())).toBe(true);

    // When: after it was stopped
    await settleAfter(() => playback.pause());
    getReferencePlayer().currentTime = 1_340;
    await click(getButton(getRoom(), "Noch einmal anhören"));

    // Then
    expect(getReferencePlayer().currentTime).toBe(1335);
    expect(getProposedPlayer().currentTime).toBe(15);
    expect(players.isPlaying(getReferencePlayer())).toBe(true);
  });

  it("keeps the time axis silent: the shared playback plays the pair alone", async () => {
    // When: the playhead stands on two recordings of the axis, and the playback runs
    await openListening();

    // Then: only the two players of the pane were started
    expect(playback.get().playing).toBe(true);
    expect(players.play).toHaveBeenCalledTimes(2);
  });

  it("stops as the work area is folded, so nothing sounds out of sight", async () => {
    // Given
    await openListening();

    // When
    await settleAfter(() => timeline.send({ type: "toggleWorkArea" }));

    // Then
    expect(players.isPlaying(getReferencePlayer())).toBe(false);
    expect(players.isPlaying(getProposedPlayer())).toBe(false);
  });

  it("plays a recording without a picture as sound only", async () => {
    // Given: the suggestion lays the recorder's second file against the first
    const proposal = { ...PROPOSAL, b: { sourceId: "a2", atMediaMs: 20_000 } };
    await openListening({ getSession: async () => ({ ...VIEW, proposals: [proposal] }) });

    // Then
    expect(getRoom().querySelector("video")).toBeNull();
    expect(getRoom().querySelectorAll("audio")).toHaveLength(2);
    expect(getRoom().textContent).toContain("A-02 · Rekorderim rechten Ohr");
    expect(players.play).toHaveBeenCalledTimes(2);
  });

  it("says which file cannot be played, and nothing sounds", async () => {
    // Given
    await openListening();
    const status = getRoom().querySelector('[role="status"]:not([data-toast] *)');

    // When: the phone's original is missing
    await fire(getProposedPlayer(), new Event("error"));

    // Then
    expect(getRoom().textContent).toContain("V-03 lässt sich nicht abspielen.");
    expect(getRoom().querySelector('[role="status"]:not([data-toast] *)')).toBe(status);
    expect(players.isPlaying(getReferencePlayer())).toBe(false);
    expect(getButton(getRoom(), "Noch einmal anhören")!.disabled).toBe(true);
  });

  it("is forgotten as the room is left: coming back shows the table, and nothing sounds", async () => {
    // Given
    const { history } = await openListening();
    players.play.mockClear();

    // When
    await settleAfter(() => history.push(`/session/${SESSION_ID}/material`));
    await settleAfter(() => history.push(ROOM));

    // Then
    expect(getClockRow("Handy Testperson A")!.textContent).toContain("Vorschlag: 0:12 vor");
    expect(getRoom().textContent).not.toContain("Zur Kontrolle anhören");
    expect(players.play).not.toHaveBeenCalled();
  });

  it("accepts the suggestion and goes back to the table, which says so", async () => {
    // Given
    const afterAccepting: SessionView = {
      ...VIEW,
      devices: VIEW.devices.map((device) =>
        device.id === "phone" ? { ...device, offsetMs: 12_000, offsetBasis: "anchor" } : device,
      ),
      anchors: [...VIEW.anchors, { ...VIEW.anchors[0]!, id: PROPOSAL.anchorId, a: PROPOSAL.a, b: PROPOSAL.b }],
      proposals: [],
    };
    const confirmAnchor = vi.fn(async () => afterAccepting);
    await openListening({ confirmAnchor });

    // When
    await click(getButton(getRoom(), "Übernehmen"));

    // Then
    const row = getClockRow("Handy Testperson A")!;
    expect(confirmAnchor).toHaveBeenCalledExactlyOnceWith(PROPOSAL.anchorId);
    expect(row.textContent).toContain("eben übernommen");
    expect(row.contains(document.activeElement)).toBe(true);
  });

  it("discards the suggestion and goes back to the table", async () => {
    // Given
    const rejectAnchor = vi.fn(async () => ({ ...VIEW, proposals: [] }));
    await openListening({ rejectAnchor });

    // When
    await click(getButton(getRoom(), "Verwerfen"));

    // Then
    expect(rejectAnchor).toHaveBeenCalledExactlyOnceWith(PROPOSAL.anchorId);
    expect(getClockRow("Handy Testperson A")!.textContent).toContain("nicht abgeglichen");
  });

  it("goes back to the table with “Uhren”, the suggestion still waiting and the tab keeping the focus", async () => {
    // Given
    await openListening();
    const clocksTab = getRoom().querySelector<HTMLInputElement>('input[type="radio"]')!;

    // When
    clocksTab.focus();
    await click(clocksTab);

    // Then
    expect(getClockRow("Handy Testperson A")!.textContent).toContain("Vorschlag: 0:12 vor");
    expect(document.activeElement).toBe(clocksTab);
    expect(players.isPlaying(getRoom().querySelector("audio") ?? document.createElement("audio"))).toBe(false);
  });

  it("goes back to the table when the suggestion is undone, the row taking the focus, and stays there on redo", async () => {
    // Given: the suggestion came with the last step, which is undone and redone
    let serial = 0;
    const withoutProposal = { ...VIEW, proposals: [] };
    await openListening({
      historyState: async () => ({ undo: "Analyse", redo: "Analyse", serial: ++serial }),
      undo: async () => ({ label: "Analyse", project: PROJECT, view: withoutProposal, target: null }),
      redo: async () => ({ label: "Analyse", project: PROJECT, view: VIEW, target: null }),
    });

    // When
    await press({ key: "z", ctrlKey: true });

    // Then
    expect(getRoom().textContent).not.toContain("Zur Kontrolle anhören");
    expect(getClockRow("Handy Testperson A")!.contains(document.activeElement)).toBe(true);
    expect(timeline.get().listenedProposalId).toBeNull();

    // When: redone, the suggestion is back
    await press({ key: "z", ctrlKey: true, shiftKey: true });

    // Then: it waits in its row; nothing sounds by itself
    expect(getClockRow("Handy Testperson A")!.textContent).toContain("Vorschlag: 0:12 vor");
    expect(getRoom().textContent).not.toContain("Zur Kontrolle anhören");
  });
});
