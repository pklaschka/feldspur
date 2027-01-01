// @vitest-environment happy-dom
/**
 * Room “Zeitachse”, suggestions from the audio analysis in the table of clocks
 * (`apps/desktop/src/renderer/rooms/timeline`): which one counts, accepting one, discarding one, accepting all clear
 * ones at once.
 */
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { ProposalView, SessionView } from "../../../../../../src/shared/api/index.ts";
import { PROJECT, SESSION_ID, SESSION_VIEW } from "../../../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { getViewWithNothingToDecide } from "../../../../../../src/renderer/gallery/timeline/timeline-views.ts";
import { resetRoomStores } from "../../../../../../src/renderer/platform/roomStore.ts";
import {
  findClearProposals,
  isClearProposal,
} from "../../../../../../src/renderer/rooms/timeline/model/deviceClocks/proposals.ts";
import { showsUndoMessage } from "../../../../../../src/renderer/shell/history.ts";
import { click, closeApps, getToasts, openApp, press } from "../../../../shell/shell-app.tsx";
import { findDeviceProposal } from "../../../../../../src/renderer/model/deviceClock.ts";

const ROOM = `/session/${SESSION_ID}/timeline`;
const PHONE = SESSION_VIEW.devices.find((device) => device.id === "phone")!;
const CAMERA = SESSION_VIEW.devices.find((device) => device.id === "camera")!;
const CLEAR_PROPOSAL = SESSION_VIEW.proposals[0]!;

/** The session after the phone's suggestion was accepted. */
const AFTER_ACCEPTING = createViewAfterAccepting([CLEAR_PROPOSAL]);

describe("suggestions for a device", () => {
  it("takes the most confident one that says how far the clock is off", () => {
    // Given
    const weak = createProposal({ anchorId: "weak", confidence: 0.3 });
    const strong = createProposal({ anchorId: "strong", confidence: 0.9 });
    const withoutOffset = createProposal({ anchorId: "none", confidence: 1, anchorOffsetMs: null });

    // When
    const proposal = findDeviceProposal(PHONE, { proposals: [weak, withoutOffset, strong] });

    // Then
    expect(proposal?.anchorId).toBe("strong");
    expect(findDeviceProposal(CAMERA, SESSION_VIEW)).toBeNull();
  });

  it.each`
    confidence | isClear
    ${0.63}    | ${true}
    ${0.51}    | ${true}
    ${0.5}     | ${false}
    ${0.49}    | ${false}
    ${null}    | ${false}
  `("calls a match of confidence $confidence clear: $isClear", ({ confidence, isClear }) => {
    expect(isClearProposal({ confidence })).toBe(isClear);
  });

  it.each`
    label
    ${"Vorschlag übernommen: Handy Testperson A"}
    ${"Vorschläge übernommen: 2"}
  `("announces the step “$label” with a message", ({ label }) => {
    expect(showsUndoMessage(label)).toBe(true);
  });

  it("accepts at once only clear suggestions of clocks that still wait", () => {
    // Given: a weak suggestion for the camera next to the clear one for the phone
    const weak = createProposal({ anchorId: "weak", deviceId: "camera", confidence: 0.2 });

    // Then
    expect(findClearProposals({ ...SESSION_VIEW, proposals: [CLEAR_PROPOSAL, weak] })).toEqual([CLEAR_PROPOSAL]);
    expect(findClearProposals(AFTER_ACCEPTING)).toEqual([]);
  });
});

describe("suggestions in the table of clocks", () => {
  afterEach(() => {
    closeApps();
    resetRoomStores();
  });

  const getRoom = () => document.querySelector("main")!;
  const getDeviceClockRow = (deviceLabel: string) =>
    [...getRoom().querySelectorAll("tbody tr")].find((row) => row.textContent.includes(deviceLabel))!;
  /** The names of the devices whose tracks on the axis stand out. */
  const getCurrentTrackNames = () =>
    [...getRoom().querySelectorAll("li[data-current] h3")].map((deviceName) => deviceName.textContent);
  const getButton = (within: Element, text: string) =>
    [...within.querySelectorAll("button")].find((button) => button.textContent === text);
  const getMenuItem = (within: Element, text: string) =>
    [...within.querySelectorAll('[role="menuitem"]')].find((item) => item.textContent.includes(text));

  it("sets off the row whose suggestion waits and offers to accept it first when the match is clear", async () => {
    // When
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW });

    // Then
    const row = getDeviceClockRow("Handy Testperson A");
    expect(row.getAttribute("aria-current")).toBe("true");
    expect(row.textContent).toContain("Vorschlag: 0:12 vor");
    expect(row.textContent).toContain("Tonspur passt deutlich");
    expect(getButton(row, "Übernehmen")).toBeDefined();
    expect(getButton(row, "Uhr stimmt")).toBeUndefined();
  });

  it("sets off the track of the device whose row is set off, before and after accepting its suggestion", async () => {
    // Given
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW, confirmAnchor: async () => AFTER_ACCEPTING });

    // Then: only the phone's track stands out, like its row
    expect(getCurrentTrackNames()).toEqual(["Handy Testperson A"]);

    // When
    await click(getButton(getDeviceClockRow("Handy Testperson A"), "Übernehmen"));

    // Then
    expect(getDeviceClockRow("Handy Testperson A").getAttribute("aria-current")).toBe("true");
    expect(getCurrentTrackNames()).toEqual(["Handy Testperson A"]);
  });

  it("sets off no track while the table of clocks is folded away", async () => {
    // Given
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW });

    // When
    await click(document.querySelector<HTMLElement>("main button[aria-controls]"));

    // Then
    expect(getCurrentTrackNames()).toEqual([]);
  });

  it("sets off neither row nor track while a file is selected, which then holds the attention", async () => {
    // When
    await openApp(`${ROOM}?source=${SESSION_VIEW.sources[0]!.id}`, PROJECT, { getSession: async () => SESSION_VIEW });

    // Then
    expect(getDeviceClockRow("Handy Testperson A").getAttribute("aria-current")).toBeNull();
    expect(getCurrentTrackNames()).toEqual([]);
  });

  it("asks to listen first when the audio tracks matched only weakly", async () => {
    // Given
    const sessionView = { ...SESSION_VIEW, proposals: [createProposal({ confidence: 0.3 })] };

    // When
    await openApp(ROOM, PROJECT, { getSession: async () => sessionView });

    // Then
    expect(getDeviceClockRow("Handy Testperson A").textContent).toContain(
      "Tonspur passt nur schwach. Hör erst hinein.",
    );
  });

  it("accepts a suggestion, says so in the row and keeps the focus in it", async () => {
    // Given
    const confirmAnchor = vi.fn(async () => AFTER_ACCEPTING);
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW, confirmAnchor });

    // When
    await click(getButton(getDeviceClockRow("Handy Testperson A"), "Übernehmen"));

    // Then
    const row = getDeviceClockRow("Handy Testperson A");
    expect(confirmAnchor).toHaveBeenCalledExactlyOnceWith(CLEAR_PROPOSAL.anchorId);
    expect(row.textContent).toContain("geht 0:12 vor");
    expect(row.textContent).toContain("eben übernommen");
    expect(row.getAttribute("aria-current")).toBe("true");
    expect(row.contains(document.activeElement)).toBe(true);
  });

  it("accepts a suggestion from the row's menu as well, for a narrow table that shows only the main button", async () => {
    // Given
    const confirmAnchor = vi.fn(async () => AFTER_ACCEPTING);
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW, confirmAnchor });
    expect(getMenuItem(getDeviceClockRow("Fotos Gehege"), "Vorschlag übernehmen")).toBeUndefined();

    // When
    await click(getMenuItem(getDeviceClockRow("Handy Testperson A"), "Vorschlag übernehmen"));

    // Then
    expect(confirmAnchor).toHaveBeenCalledExactlyOnceWith(CLEAR_PROPOSAL.anchorId);
    expect(getDeviceClockRow("Handy Testperson A").textContent).toContain("eben übernommen");
  });

  it("discards a suggestion from the row's menu", async () => {
    // Given
    const removeAnchor = vi.fn(async () => ({ ...SESSION_VIEW, proposals: [] }));
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW, removeAnchor });

    // When
    await click(getMenuItem(getDeviceClockRow("Handy Testperson A"), "Vorschlag verwerfen"));

    // Then: the clock waits without a suggestion again
    const row = getDeviceClockRow("Handy Testperson A");
    expect(removeAnchor).toHaveBeenCalledExactlyOnceWith(CLEAR_PROPOSAL.anchorId);
    expect(row.textContent).toContain("nicht abgeglichen");
    expect(row.getAttribute("aria-current")).toBeNull();
    expect(getMenuItem(row, "Vorschlag verwerfen")).toBeUndefined();
  });

  it("offers to accept all clear suggestions only when at least two wait", async () => {
    // Given: one clear suggestion
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW });

    // Then
    expect(getButton(getRoom(), "Alle eindeutigen übernehmen")).toBeUndefined();
  });

  it("accepts all clear suggestions in one step and leaves the weak ones", async () => {
    // Given: clear suggestions for the phone and the camera, a weak second one for the phone
    const forCamera = createProposal({ anchorId: "proposal-camera", deviceId: "camera" });
    const weak = createProposal({ anchorId: "proposal-weak", confidence: 0.2 });
    const sessionView = { ...SESSION_VIEW, proposals: [CLEAR_PROPOSAL, weak, forCamera] };
    const confirmAnchors = vi.fn(async () => AFTER_ACCEPTING);
    await openApp(ROOM, PROJECT, { getSession: async () => sessionView, confirmAnchors });

    // When
    await click(getButton(getRoom(), "Alle eindeutigen übernehmen"));

    // Then
    expect(confirmAnchors).toHaveBeenCalledExactlyOnceWith(SESSION_ID, [CLEAR_PROPOSAL.anchorId, "proposal-camera"]);
  });
  it("says why when accepting fails, and keeps the button with the focus", async () => {
    // Given
    const confirmAnchor = vi.fn(() => Promise.reject(new Error("kaputt")));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW, confirmAnchor });
    const button = getButton(getDeviceClockRow("Handy Testperson A"), "Übernehmen")!;
    button.focus();

    // When
    await click(button);

    // Then
    expect(getToasts()).toHaveLength(1);
    expect(getButton(getDeviceClockRow("Handy Testperson A"), "Übernehmen")).toBe(document.activeElement);
    expect(getDeviceClockRow("Handy Testperson A").textContent).not.toContain("eben übernommen");
    log.mockRestore();
  });

  it("takes the focus back into the row each time, also after accepting a suggestion again after undo", async () => {
    // Given
    let serial = 0;
    await openApp(ROOM, PROJECT, {
      getSession: async () => SESSION_VIEW,
      confirmAnchor: async () => AFTER_ACCEPTING,
      getHistoryState: async () => ({ undo: "Vorschlag übernommen: Handy Testperson A", redo: null, serial: ++serial }),
      undo: async () => ({
        label: "Vorschlag übernommen",
        project: PROJECT,
        sessionView: SESSION_VIEW,
        historyTarget: null,
      }),
    });
    await click(getButton(getDeviceClockRow("Handy Testperson A"), "Übernehmen"));

    // When: undone, then accepted again from the button
    await press({ key: "z", ctrlKey: true });
    const button = getButton(getDeviceClockRow("Handy Testperson A"), "Übernehmen")!;
    expect(getDeviceClockRow("Handy Testperson A").textContent).not.toContain("eben übernommen");
    button.focus();
    await click(button);

    // Then
    const row = getDeviceClockRow("Handy Testperson A");
    expect(row.textContent).toContain("eben übernommen");
    expect(row.contains(document.activeElement)).toBe(true);
  });

  it("accepts all clear suggestions, says so in their rows and moves the focus on to the search", async () => {
    // Given: clear suggestions for the phone and for the camera's photo F-009, and a second camera whose clock waits
    const forCamera = createProposal({
      anchorId: "proposal-camera",
      deviceId: "camera",
      b: { sourceId: "f9", atMediaMs: 0 },
    });
    const withWaitingCamera = (sessionView: SessionView): SessionView => ({
      ...sessionView,
      devices: [...sessionView.devices, { ...CAMERA, id: "second-camera", label: "Fotos Eingang" }],
    });
    const sessionView = withWaitingCamera({ ...SESSION_VIEW, proposals: [CLEAR_PROPOSAL, forCamera] });
    await openApp(ROOM, PROJECT, {
      getSession: async () => sessionView,
      confirmAnchors: async () => withWaitingCamera(createViewAfterAccepting([CLEAR_PROPOSAL, forCamera])),
    });
    const button = getButton(getRoom(), "Alle eindeutigen übernehmen")!;
    button.focus();

    // When
    await click(button);

    // Then
    expect(getButton(getRoom(), "Alle eindeutigen übernehmen")).toBeUndefined();
    expect(getDeviceClockRow("Handy Testperson A").textContent).toContain("eben übernommen");
    expect(getDeviceClockRow("Fotos Gehege").textContent).toContain("eben übernommen");
    expect(document.activeElement?.textContent).toBe("Vorschläge aus den Tonspuren suchen");
  });

  it("says “Die Zeitachse steht.” once the last clocks are synced, and leaves the search in its place with the focus", async () => {
    // Given: clear suggestions for the phone and for the camera's photo F-009, the last two clocks to sync
    const forCamera = createProposal({
      anchorId: "proposal-camera",
      deviceId: "camera",
      b: { sourceId: "f9", atMediaMs: 0 },
    });
    // And: nothing left to decide, so syncing the clocks is the last that is open
    const afterAccepting = getViewWithNothingToDecide(createViewAfterAccepting([CLEAR_PROPOSAL, forCamera]));
    const sessionView = getViewWithNothingToDecide({ ...SESSION_VIEW, proposals: [CLEAR_PROPOSAL, forCamera] });
    await openApp(ROOM, PROJECT, {
      getSession: async () => sessionView,
      confirmAnchors: async () => afterAccepting,
    });
    const button = getButton(getRoom(), "Alle eindeutigen übernehmen")!;
    button.focus();

    // When
    await click(button);

    // Then
    expect(document.activeElement).toBe(getButton(getRoom(), "Vorschläge aus den Tonspuren suchen"));
    expect(getRoom().textContent).toContain("Die Zeitachse steht. 3 Uhren abgeglichen, 5 Punkte entschieden.");
  });
});

function createProposal(more: Partial<ProposalView>): ProposalView {
  return { ...CLEAR_PROPOSAL, ...more };
}

/** The session after the suggestions for the named devices were accepted. */
function createViewAfterAccepting(proposals: ProposalView[]): SessionView {
  return {
    ...SESSION_VIEW,
    devices: SESSION_VIEW.devices.map((device) =>
      proposals.some((proposal) => proposal.deviceId === device.id)
        ? { ...device, offsetMs: 12_000, offsetBasis: "anchor" }
        : device,
    ),
    anchors: [
      ...SESSION_VIEW.anchors,
      ...proposals.map((proposal) => ({
        ...SESSION_VIEW.anchors[0]!,
        id: proposal.anchorId,
        a: proposal.a,
        b: proposal.b,
      })),
    ],
    proposals: [],
  };
}
