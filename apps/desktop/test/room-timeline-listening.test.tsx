// @vitest-environment happy-dom
/**
 * Room “Zeitachse”, listening to a suggestion (`apps/desktop/src/renderer/rooms/timeline`): which two recordings sound
 * from where, and the pane “Zur Kontrolle anhören” as the user meets it. The sound itself (Web Audio, the players)
 * is the platform's; the tests stand in for it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { SessionView } from "../src/shared/api.ts";
import { PROJECT, SESSION_ID, VIEW } from "../src/renderer/gallery/fixtures.ts";
import { resetRoomStores } from "../src/renderer/platform/index.ts";
import { getListenedPair } from "../src/renderer/rooms/timeline/listening.ts";
import { step, type TimelineState } from "../src/renderer/rooms/timeline/store.ts";
import { click, closeApps, openApp } from "./shell-app.tsx";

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
    const state: TimelineState = { rememberedAxisView: null, isWorkAreaCollapsed: true, listenedProposalId: null };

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

describe("the pane “Zur Kontrolle anhören”", () => {
  const play = vi.fn(async () => {});
  beforeEach(() => {
    // happy-dom has neither players that play nor Web Audio.
    vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(play);
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    const createNode = () => ({ connect: (next: unknown) => next });
    vi.stubGlobal(
      "AudioContext",
      class {
        destination = createNode();
        createMediaElementSource = createNode;
        close = async () => {};
      },
    );
    vi.stubGlobal(
      "StereoPannerNode",
      class {
        connect = (next: unknown) => next;
      },
    );
  });
  afterEach(() => {
    closeApps();
    resetRoomStores();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    play.mockClear();
  });

  const getRoom = () => document.querySelector("main")!;
  const getClockRow = (deviceLabel: string) =>
    [...getRoom().querySelectorAll("tbody tr")].find((row) => row.textContent.includes(deviceLabel));
  const getButton = (within: Element, text: string) =>
    [...within.querySelectorAll("button")].find((button) => button.textContent === text);
  const openListening = async (calls: Parameters<typeof openApp>[2] = {}) => {
    await openApp(ROOM, PROJECT, { getSession: async () => VIEW, ...calls });
    await click(getButton(getClockRow("Handy Testperson A")!, "Anhören"));
  };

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
    expect(play).toHaveBeenCalledTimes(2);
    expect(reference.currentTime).toBe(1335);
    expect(proposed.currentTime).toBe(15);
    expect(reference.crossOrigin).toBe("anonymous");
    expect(proposed.crossOrigin).toBe("anonymous");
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

  it("goes back to the table with “Uhren”, the suggestion still waiting", async () => {
    // Given
    await openListening();

    // When
    await click(getRoom().querySelector<HTMLInputElement>('input[type="radio"]'));

    // Then
    const row = getClockRow("Handy Testperson A")!;
    expect(row.textContent).toContain("Vorschlag: 0:12 vor");
    expect(row.contains(document.activeElement)).toBe(true);
  });
});
