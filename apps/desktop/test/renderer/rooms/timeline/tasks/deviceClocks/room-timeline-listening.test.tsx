// @vitest-environment happy-dom
/**
 * Room “Zeitachse”, listening to a suggestion (`apps/desktop/src/renderer/rooms/timeline`): which two recordings sound
 * from where, and the pane “Zur Kontrolle anhören” as the user meets it. The sound itself (Web Audio, the players)
 * is the platform's; the tests stand in for it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { SessionView } from "../../../../../../src/shared/api/index.ts";
import { PROJECT, SESSION_ID, SESSION_VIEW } from "../../../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { playback } from "../../../../../../src/renderer/platform/playback.ts";
import { resetRoomStores } from "../../../../../../src/renderer/platform/roomStore.ts";
import { connectToEars } from "../../../../../../src/renderer/rooms/timeline/tasks/deviceClocks/stereoPairCheck/stereoPlayers.ts";
import { getStereoPair } from "../../../../../../src/renderer/rooms/timeline/model/stereoPair.ts";
import {
  applyTimelineEvent,
  timeline,
  type TimelineState,
} from "../../../../../../src/renderer/rooms/timeline/store.ts";
import { click, closeApps, fire, openApp, press, settleAfter } from "../../../../shell/shell-app.tsx";
import { standInForPlayersAndWebAudio } from "../../../../../stand-in-players.ts";

const ROOM = `/session/${SESSION_ID}/timeline`;
const PROPOSAL = SESSION_VIEW.proposals[0]!;
/** Ties the recorder's A-01 (6:10 in) to the start of the tripod camera's V-01. */
const ANCHOR = SESSION_VIEW.anchors[0]!;

describe("the two recordings of a suggestion", () => {
  it("start the same span before the moment the suggestion names", () => {
    // When: the moment lies at 22:20 of the reference and 0:20 of the phone's video
    const pair = getStereoPair(toStereoPairPoints(PROPOSAL), SESSION_VIEW)!;

    // Then: five seconds before it in both
    expect(pair.left).toMatchObject({ sourceId: "a1", label: "A-01", startMediaMs: 1_335_000 });
    expect(pair.right).toMatchObject({ sourceId: "v3", label: "V-03", startMediaMs: 15_000, isVideo: true });
  });

  it("start at the beginning of the file that does not reach back that far", () => {
    // Given: the moment lies two seconds into the phone's video
    const proposal = { ...PROPOSAL, b: { ...PROPOSAL.b, atMediaMs: 2_000 } };

    // When
    const pair = getStereoPair(toStereoPairPoints(proposal), SESSION_VIEW)!;

    // Then
    expect(pair.right.startMediaMs).toBe(0);
    expect(pair.left.startMediaMs).toBe(PROPOSAL.a.atMediaMs - 2_000);
  });

  it("are none when a file has left the session", () => {
    expect(
      getStereoPair(toStereoPairPoints(PROPOSAL), {
        sources: SESSION_VIEW.sources.filter((source) => source.id !== "v3"),
      }),
    ).toBeNull();
  });
});

describe("what the room remembers about listening", () => {
  it("unfolds the task panel for the suggestion and forgets it when listening stops", () => {
    // Given
    const state: TimelineState = {
      rememberedViewport: null,
      lastOpenTaskId: "clocks",
      isTaskPanelCollapsed: true,
      taskPanelFlow: null,
      pendingAnchor: null,
      anchorFlowPlayedFileId: null,
      justSyncedDeviceIds: [],
      onlyAudibleSourceId: null,
      freshDiaryEntryId: null,
    };

    // When
    applyTimelineEvent(state, { type: "startFlow", flow: { kind: "proposalCheck", anchorId: "proposal-1" } });

    // Then
    expect(state).toMatchObject({
      isTaskPanelCollapsed: false,
      taskPanelFlow: { kind: "proposalCheck", anchorId: "proposal-1" },
    });

    // When
    applyTimelineEvent(state, { type: "endFlow" });

    // Then
    expect(state.taskPanelFlow).toBeNull();
  });
});

describe("the routing of the two players to the ears", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("hands each player to Web Audio only once, also when the same players are connected again right away", () => {
    // Given: React's StrictMode runs the effect, cleans it up and runs it again with the same players
    const { createMediaElementSource } = standInForPlayersAndWebAudio();
    const leftPlayer = document.createElement("audio");
    const rightPlayer = document.createElement("video");

    // When
    connectToEars(leftPlayer, rightPlayer)();
    connectToEars(leftPlayer, rightPlayer);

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
    const app = await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW, ...calls });
    await click(getButton(getClockRow("Handy Testperson A")!, "Anhören"));
    return app;
  };
  const getLeftPlayer = () => getRoom().querySelector("audio")!;
  const getRightPlayer = () => getRoom().querySelector("video")!;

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

  it("says on the picture that the place of the recording is uncertain, as long as the suggestion is not accepted", async () => {
    // When
    await openListening();

    // Then: the name stands in one corner of the picture, “Lage unsicher” beside it
    const picture = getRoom().querySelector("figure")!;
    expect(picture.querySelector("figcaption")!.textContent).toBe("V-03 · Handy Testperson A");
    expect(picture.querySelector("strong")!.textContent).toBe("Lage unsicher");
  });

  it("opens from the row's menu as well, for a narrow table that shows only the main button", async () => {
    // Given
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW });
    const menuItem = [...getClockRow("Handy Testperson A")!.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
      (candidate) => candidate.textContent === "Mit A-01 anhören",
    );

    // When
    await click(menuItem);

    // Then
    expect(getRoom().querySelector("tbody")).toBeNull();
    expect(getRoom().textContent).toContain("Vorschlag: Handy Testperson A geht 0:12 vor.");
  });

  it("lets both recordings sound from their starting points as it appears", async () => {
    // When
    await openListening();

    // Then: the reference as sound only, the phone's video with its picture
    const leftPlayer = getRoom().querySelector("audio")!;
    const rightPlayer = getRoom().querySelector("video")!;
    expect(players.play).toHaveBeenCalledTimes(2);
    expect(leftPlayer.currentTime).toBe(1335);
    expect(rightPlayer.currentTime).toBe(15);
    expect(leftPlayer.crossOrigin).toBe("anonymous");
    expect(rightPlayer.crossOrigin).toBe("anonymous");
    // And: the red line stands where the reference starts
    const { startPlainDateTimeMs } = SESSION_VIEW.sources.find((source) => source.id === "a1")!;
    expect(playback.get().positionPlainDateTimeMs).toBe(startPlainDateTimeMs! + 1_335_000);
  });

  it("stops and goes on with the button above the axis, as the space bar does", async () => {
    // Given: the pair has sounded for five seconds
    await openListening();
    const getPlaybackButton = () => getRoom().querySelector<HTMLButtonElement>('button[aria-keyshortcuts="Space"]')!;
    expect(getPlaybackButton().textContent).toContain("Anhalten");
    getLeftPlayer().currentTime = 1_340;

    // When
    await click(getPlaybackButton());

    // Then
    expect(players.isPlaying(getLeftPlayer())).toBe(false);
    expect(players.isPlaying(getRightPlayer())).toBe(false);

    // When
    await click(getPlaybackButton());

    // Then: both go on where they stopped, in step
    expect(players.isPlaying(getLeftPlayer())).toBe(true);
    expect(players.isPlaying(getRightPlayer())).toBe(true);
    expect(getLeftPlayer().currentTime).toBe(1340);
    expect(getRightPlayer().currentTime).toBe(20);
  });

  it("sounds again from the start with “Noch einmal anhören”, whether the pair sounds or not", async () => {
    // Given
    await openListening();
    getLeftPlayer().currentTime = 1_340;

    // When: while it sounds
    await click(getButton(getRoom(), "Noch einmal anhören"));

    // Then
    expect(getLeftPlayer().currentTime).toBe(1335);
    expect(players.isPlaying(getRightPlayer())).toBe(true);

    // When: after it was stopped
    await settleAfter(() => playback.pause());
    getLeftPlayer().currentTime = 1_340;
    await click(getButton(getRoom(), "Noch einmal anhören"));

    // Then
    expect(getLeftPlayer().currentTime).toBe(1335);
    expect(getRightPlayer().currentTime).toBe(15);
    expect(players.isPlaying(getLeftPlayer())).toBe(true);
  });

  it("keeps the time axis silent: the shared playback plays the pair alone", async () => {
    // When: the playhead stands on two recordings of the axis, and the playback runs
    await openListening();

    // Then: only the two players of the pane were started
    expect(playback.get().playing).toBe(true);
    expect(players.play).toHaveBeenCalledTimes(2);
  });

  it("stops as the task panel is folded, so nothing sounds out of sight", async () => {
    // Given
    await openListening();

    // When
    await settleAfter(() => timeline.send({ type: "toggleTaskPanel" }));

    // Then
    expect(players.isPlaying(getLeftPlayer())).toBe(false);
    expect(players.isPlaying(getRightPlayer())).toBe(false);
  });

  it("plays a recording without a picture as sound only", async () => {
    // Given: the suggestion lays the recorder's second file against the first
    const proposal = { ...PROPOSAL, b: { sourceId: "a2", atMediaMs: 20_000 } };
    await openListening({ getSession: async () => ({ ...SESSION_VIEW, proposals: [proposal] }) });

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
    await fire(getRightPlayer(), new Event("error"));

    // Then
    expect(getRoom().textContent).toContain("V-03 lässt sich nicht abspielen.");
    expect(getRoom().querySelector('[role="status"]:not([data-toast] *)')).toBe(status);
    expect(players.isPlaying(getLeftPlayer())).toBe(false);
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
      ...SESSION_VIEW,
      devices: SESSION_VIEW.devices.map((device) =>
        device.id === "phone" ? { ...device, offsetMs: 12_000, offsetBasis: "anchor" } : device,
      ),
      anchors: [
        ...SESSION_VIEW.anchors,
        { ...SESSION_VIEW.anchors[0]!, id: PROPOSAL.anchorId, a: PROPOSAL.a, b: PROPOSAL.b },
      ],
      proposals: [],
    };
    const confirmAnchor = vi.fn(async () => afterAccepting);
    await openListening({ confirmAnchor });

    // When
    await click(getButton(getRoom(), "Übernehmen"));

    // Then: the row says so and settles
    const row = getClockRow("Handy Testperson A")!;
    expect(confirmAnchor).toHaveBeenCalledExactlyOnceWith(PROPOSAL.anchorId);
    expect(row.textContent).toContain("eben übernommen");
    expect(/settle/.test(row.className)).toBe(true);
    expect(row.contains(document.activeElement)).toBe(true);
    // And: its menu offers to listen to the accepted anchor together with the reference
    const menuItemTexts = [...row.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent);
    expect(menuItemTexts).toContain("Mit A-01 anhören");
  });

  it("discards the suggestion and goes back to the table", async () => {
    // Given
    const removeAnchor = vi.fn(async () => ({ ...SESSION_VIEW, proposals: [] }));
    await openListening({ removeAnchor });

    // When
    await click(getButton(getRoom(), "Verwerfen"));

    // Then
    expect(removeAnchor).toHaveBeenCalledExactlyOnceWith(PROPOSAL.anchorId);
    expect(getClockRow("Handy Testperson A")!.textContent).toContain("nicht abgeglichen");
  });

  it("goes back to the table with “Uhren”, the suggestion still waiting and the tab keeping the focus", async () => {
    // Given
    await openListening();
    const clocksTab = getRoom().querySelector<HTMLAnchorElement>('nav[aria-label="Aufgabe"] a')!;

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
    const withoutProposal = { ...SESSION_VIEW, proposals: [] };
    await openListening({
      getHistoryState: async () => ({ undo: "Analyse", redo: "Analyse", serial: ++serial }),
      undo: async () => ({ label: "Analyse", project: PROJECT, sessionView: withoutProposal, historyTarget: null }),
      redo: async () => ({ label: "Analyse", project: PROJECT, sessionView: SESSION_VIEW, historyTarget: null }),
    });

    // When
    await press({ key: "z", ctrlKey: true });

    // Then
    expect(getRoom().textContent).not.toContain("Zur Kontrolle anhören");
    expect(getClockRow("Handy Testperson A")!.contains(document.activeElement)).toBe(true);
    expect(timeline.get().taskPanelFlow).toBeNull();

    // When: redone, the suggestion is back
    await press({ key: "z", ctrlKey: true, shiftKey: true });

    // Then: it waits in its row; nothing sounds by itself
    expect(getClockRow("Handy Testperson A")!.textContent).toContain("Vorschlag: 0:12 vor");
    expect(getRoom().textContent).not.toContain("Zur Kontrolle anhören");
  });
});

describe("listening to a set anchor", () => {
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
  const getTaskPanel = () => getRoom().querySelector('section[aria-label="Arbeitsbereich"]')!;
  const getButton = (text: string) =>
    [...getTaskPanel().querySelectorAll("button")].find((button) => button.textContent === text);
  const getMenuItem = (text: string) =>
    [...getRoom().querySelectorAll('[role="menuitem"]')].find((item) => item.textContent.includes(text));
  const openAnchorCheck = async (sessionView: SessionView = SESSION_VIEW) => {
    const app = await openApp(ROOM, PROJECT, { getSession: async () => sessionView });
    await click(getMenuItem("Mit A-01 anhören"));
    return app;
  };

  it("takes the place of the table from the menu of the clock and says which anchor sounds in which ear", async () => {
    // When
    await openAnchorCheck();

    // Then
    const text = getTaskPanel().textContent;
    expect(getTaskPanel().querySelector("tbody")).toBeNull();
    expect(text).toContain("Zur Kontrolle anhören");
    expect(text).toContain("Du hörst beide Tonspuren so, wie der Anker sie legt.");
    expect(text).toContain("A-01 · Rekorderim linken Ohr");
    expect(text).toContain("V-01 · Kamera Stativim rechten Ohr");
    expect(document.activeElement?.textContent).toBe("Anker: A-01 = V-01");
    // And: the picture says nothing about the place of a recording whose clock is synced
    expect(getTaskPanel().querySelector("figure")!.textContent).toBe("V-01 · Kamera Stativ");
  });

  it("lets both recordings sound from the anchor's moment, as far back as both reach", async () => {
    // When: the anchor lies at the very start of the camera's video
    await openAnchorCheck();

    // Then: no lead-in, the recorder from 6:10
    expect(players.play).toHaveBeenCalledTimes(2);
    expect(getTaskPanel().querySelector("audio")!.currentTime).toBe(ANCHOR.a.atMediaMs / 1000);
    expect(getTaskPanel().querySelector("video")!.currentTime).toBe(0);
  });

  it("puts the recording of the synced device in the right ear, whichever end of the anchor it is", async () => {
    // Given: the anchor names the camera's video first
    const sessionView = { ...SESSION_VIEW, anchors: [{ ...ANCHOR, a: ANCHOR.b, b: ANCHOR.a }] };

    // When
    await openAnchorCheck(sessionView);

    // Then
    expect(getTaskPanel().textContent).toContain("V-01 · Kamera Stativim rechten Ohr");
  });

  it("goes back to the table with “Fertig”, the anchor unchanged and the device's row taking the focus", async () => {
    // Given
    await openAnchorCheck();
    players.play.mockClear();

    // When
    await click(getButton("Fertig"));

    // Then
    expect(getTaskPanel().querySelector("tbody")).not.toBeNull();
    expect(timeline.get().taskPanelFlow).toBeNull();
    expect(document.activeElement?.closest("tr")?.textContent).toContain("Kamera Stativ");
    expect(players.play).not.toHaveBeenCalled();
  });

  it("gives the focus back to the row of what was listened to last, not to an earlier anchor's row", async () => {
    // Given: the tripod camera's anchor was listened to, then the phone's suggestion
    const removeAnchor = vi.fn(async () => ({ ...SESSION_VIEW, proposals: [] }));
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW, removeAnchor });
    await click(getMenuItem("Mit A-01 anhören"));
    await click(getButton("Fertig"));
    const phoneRow = [...getTaskPanel().querySelectorAll("tbody tr")].find((row) =>
      row.textContent.includes("Handy Testperson A"),
    )!;
    await click([...phoneRow.querySelectorAll("button")].find((button) => button.textContent === "Anhören"));

    // When: the suggestion is discarded in the pane, whose button goes with the focus
    await click(getButton("Verwerfen"));

    // Then: the phone's row takes the focus
    expect(removeAnchor).toHaveBeenCalledOnce();
    expect(document.activeElement?.closest("tr")?.textContent).toContain("Handy Testperson A");
  });

  it("goes on to the fine alignment of the same anchor", async () => {
    // Given
    await openAnchorCheck();

    // When
    await click(getButton("Fein abgleichen"));

    // Then
    expect(timeline.get().taskPanelFlow).toEqual({ kind: "anchorRefinement", anchorId: ANCHOR.id });
  });

  it("opens from the card of the anchor, which closes", async () => {
    // Given
    await openApp(`${ROOM}?anchor=${ANCHOR.id}`, PROJECT, { getSession: async () => SESSION_VIEW });
    const card = [...getRoom().querySelectorAll("dialog")].find((dialog) =>
      dialog.textContent.includes("Anker: A-01"),
    )!;

    // When
    await click([...card.querySelectorAll("button")].find((button) => button.textContent === "Anhören"));

    // Then
    expect(timeline.get().taskPanelFlow).toEqual({ kind: "anchorCheck", anchorId: ANCHOR.id });
    expect(document.activeElement?.textContent).toBe("Anker: A-01 = V-01");
  });

  it("is not offered for an anchor that does not tie two recordings", async () => {
    // Given: the photo camera's clock is set by an anchor between a recording and a photo
    const photo = SESSION_VIEW.sources.find((source) => source.deviceId === "camera")!;
    const sessionView = { ...SESSION_VIEW, anchors: [{ ...ANCHOR, b: { sourceId: photo.id, atMediaMs: 0 } }] };

    // When
    await openApp(`${ROOM}?anchor=${ANCHOR.id}`, PROJECT, { getSession: async () => sessionView });

    // Then
    const anchorMenu = getMenuItem("Anker ansehen oder löschen…")!.closest('[role="menu"]')!;
    const anchorMenuItems = [...anchorMenu.querySelectorAll('[role="menuitem"]')];
    expect(anchorMenuItems.some((menuItem) => menuItem.textContent.includes("anhören"))).toBe(false);
    const card = [...getRoom().querySelectorAll("dialog")].find((dialog) =>
      dialog.textContent.includes("Anker: A-01"),
    )!;
    expect([...card.querySelectorAll("button")].some((button) => button.textContent === "Anhören")).toBe(false);
  });

  it("goes back to the table when the anchor is undone meanwhile", async () => {
    // Given
    const app = await openApp(ROOM, PROJECT, {
      getSession: async () => SESSION_VIEW,
      getHistoryState: async () => ({ undo: "Anker", redo: null, serial: 1 }),
      undo: async () => ({
        label: "Anker",
        project: PROJECT,
        sessionView: { ...SESSION_VIEW, anchors: [] },
        historyTarget: null,
      }),
    });
    await click(getMenuItem("Mit A-01 anhören"));

    // When
    await press({ key: "z", ctrlKey: true });

    // Then
    expect(app.host.textContent).not.toContain("Zur Kontrolle anhören");
    expect(timeline.get().taskPanelFlow).toBeNull();
    expect(getTaskPanel().querySelector("tbody")).not.toBeNull();
  });
});

function toStereoPairPoints(proposal: Pick<typeof PROPOSAL, "a" | "b">) {
  return { left: proposal.a, right: proposal.b };
}
