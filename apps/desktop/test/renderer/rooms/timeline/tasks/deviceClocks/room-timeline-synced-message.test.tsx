// @vitest-environment happy-dom
/**
 * Room “Zeitachse”, the message after a clock was synced (`apps/desktop/src/renderer/rooms/timeline`): which
 * sentences the room leaves for the frame's message with “Rückgängig”, and that the frame shows them.
 */
import { i18n } from "@lingui/core";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { NOTIFYING_STEP, ROOM_ANNOUNCED_STEP } from "../../../../../../src/shared/steps.ts";
import type { SessionView, SourceView } from "../../../../../../src/shared/api/index.ts";
import { PROJECT, SESSION_ID, SESSION_VIEW } from "../../../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import {
  resetRoomStores,
  setPendingUndoMessageText,
  takePendingUndoMessageText,
} from "../../../../../../src/renderer/platform/index.ts";
import { getSyncedClockUndoMessageText } from "../../../../../../src/renderer/rooms/timeline/tasks/deviceClocks/syncedClockMessage.ts";
import { click, closeApps, getToasts, openApp, type } from "../../../../shell/shell-app.tsx";
import { standInForPlayersAndWebAudio } from "../../../../../stand-in-players.ts";

const ROOM = `/session/${SESSION_ID}/timeline`;
const PROPOSAL = SESSION_VIEW.proposals[0]!;
const PHONE_FILES = SESSION_VIEW.sources.filter(
  (source) => source.deviceId === "phone" && source.startPlainDateTimeMs !== null,
);

/** The session once the phone's suggestion is accepted: its clock is 0:12 ahead, so its files are 0:12 earlier. */
const VIEW_WITH_SYNCED_PHONE: SessionView = {
  ...SESSION_VIEW,
  devices: SESSION_VIEW.devices.map((device) =>
    device.id === "phone" ? { ...device, offsetMs: 12_000, offsetBasis: "anchor" } : device,
  ),
  sources: SESSION_VIEW.sources.map((source) =>
    source.deviceId === "phone" && source.startPlainDateTimeMs !== null
      ? { ...source, startPlainDateTimeMs: source.startPlainDateTimeMs - 12_000 }
      : source,
  ),
  anchors: [
    ...SESSION_VIEW.anchors,
    { ...SESSION_VIEW.anchors[0]!, id: PROPOSAL.anchorId, a: PROPOSAL.a, b: PROPOSAL.b },
  ],
  proposals: [],
};
VIEW_WITH_SYNCED_PHONE.placementsBeforeChange = getPlacementsBeforeChange(
  SESSION_VIEW.sources,
  VIEW_WITH_SYNCED_PHONE.sources,
);

describe("the sentences after a clock was synced", () => {
  it("say how far the clock is off and which files moved how far", () => {
    // When
    const message = getMessage(SESSION_VIEW, VIEW_WITH_SYNCED_PHONE)!;

    // Then
    expect(message.lead).toBe("Handy Testperson A geht 0:12 vor.");
    expect(message.text).toMatch(/ lieg(t|en) jetzt 0:12 Min\. früher\.$/);
    expect(message.text).toContain(PHONE_FILES.length === 1 ? " liegt " : " liegen ");
  });

  it("say that the clock is right when its offset is too small for whole seconds", () => {
    // Given: the phone turned out to be 0,2 s behind
    const sessionView: SessionView = {
      ...VIEW_WITH_SYNCED_PHONE,
      devices: VIEW_WITH_SYNCED_PHONE.devices.map((device) =>
        device.id === "phone" ? { ...device, offsetMs: -200 } : device,
      ),
    };

    // Then
    expect(getMessage(SESSION_VIEW, sessionView)!.lead).toBe("Handy Testperson A geht richtig.");
  });

  it("count the moved files by kind", () => {
    // Given: the phone holds one video and two photos
    const [first] = PHONE_FILES;
    const sources = [
      { ...first!, id: "p-video", sourceKind: "video" as const },
      { ...first!, id: "p-photo-1", sourceKind: "photo" as const },
      { ...first!, id: "p-photo-2", sourceKind: "photo" as const },
    ];
    const moved = sources.map((source) => ({ ...source, startPlainDateTimeMs: source.startPlainDateTimeMs! + 63_000 }));

    // When
    const message = getMessage({ ...SESSION_VIEW, sources }, { ...VIEW_WITH_SYNCED_PHONE, sources: moved })!;

    // Then
    expect(message.text).toBe("1 Video und 2 Fotos liegen jetzt 1:03 Min. später.");
  });

  it.each`
    placementChangeDurationMs | expectedText
    ${-3_612_000}             | ${"1 Video liegt jetzt 1:00:12 Std. früher."}
    ${86_400_000 + 12_000}    | ${"1 Video liegt jetzt 1 Tag 0:12 Min. später."}
    ${86_400_000 + 7_200_000} | ${"1 Video liegt jetzt 1 Tag 2:00:00 Std. später."}
    ${-400}                   | ${""}
  `("a shift of $placementChangeDurationMs ms reads “$expectedText”", ({ placementChangeDurationMs, expectedText }) => {
    // Given: the phone holds one video
    const sources = [{ ...PHONE_FILES[0]!, id: "p-video", sourceKind: "video" as const }];
    const moved = sources.map((source) => ({
      ...source,
      startPlainDateTimeMs: source.startPlainDateTimeMs! + placementChangeDurationMs,
    }));

    // When
    const message = getMessage({ ...SESSION_VIEW, sources }, { ...VIEW_WITH_SYNCED_PHONE, sources: moved })!;

    // Then
    expect(message.text).toBe(expectedText);
  });

  it("name diary scans and files of no known kind", () => {
    // Given: the phone holds one diary scan and two files of no known kind
    const [first] = PHONE_FILES;
    const sources = [
      { ...first!, id: "p-diary", sourceKind: "diary" as const },
      { ...first!, id: "p-other-1", sourceKind: "other" as const },
      { ...first!, id: "p-other-2", sourceKind: "other" as const },
    ];
    const moved = sources.map((source) => ({ ...source, startPlainDateTimeMs: source.startPlainDateTimeMs! - 12_000 }));

    // When
    const message = getMessage({ ...SESSION_VIEW, sources }, { ...VIEW_WITH_SYNCED_PHONE, sources: moved })!;

    // Then
    expect(message.text).toBe("1 Tagebuchscan und 2 weitere Dateien liegen jetzt 0:12 Min. früher.");
  });

  it("go by what the change answered, not by the view the room showed before", () => {
    // Given: an answer that moved no file, although the room still shows the files elsewhere
    const answeredView = { ...VIEW_WITH_SYNCED_PHONE, placementsBeforeChange: [] };

    // When
    const message = getSyncedClockUndoMessageText(NOTIFYING_STEP.proposalConfirmed, "phone", answeredView, i18n)!;

    // Then
    expect(message.text).toBe("");
  });

  it("say only how the clock goes when no file moved", () => {
    expect(getMessage(VIEW_WITH_SYNCED_PHONE, VIEW_WITH_SYNCED_PHONE)!.text).toBe("");
  });

  it("are none while the clock is not synced after all", () => {
    expect(getMessage(SESSION_VIEW, SESSION_VIEW)).toBeNull();
  });
});

describe("what a room leaves for the message after its step", () => {
  it("is taken once, and only for its own step", () => {
    // Given
    const undoMessageText = { stepName: NOTIFYING_STEP.anchorSet, lead: "A", text: "B" };

    // When, Then: another step takes nothing and clears what was left
    setPendingUndoMessageText(undoMessageText);
    expect(takePendingUndoMessageText(NOTIFYING_STEP.sourceRemoved)).toBeNull();
    expect(takePendingUndoMessageText(NOTIFYING_STEP.anchorSet)).toBeNull();

    // When, Then: its own step takes it, once
    setPendingUndoMessageText(undoMessageText);
    expect(takePendingUndoMessageText(NOTIFYING_STEP.anchorSet)).toEqual(undoMessageText);
    expect(takePendingUndoMessageText(NOTIFYING_STEP.anchorSet)).toBeNull();
  });
});

describe("the message after accepting a suggestion", () => {
  afterEach(() => {
    closeApps();
    resetRoomStores();
    takePendingUndoMessageText("");
    vi.restoreAllMocks();
  });

  const getPhoneRow = () =>
    [...document.querySelectorAll("main tbody tr")].find((row) => row.textContent.includes("Handy Testperson A"))!;
  const openWithHistory = async (
    confirmAnchor: () => Promise<SessionView>,
    stepLabel = `${NOTIFYING_STEP.proposalConfirmed}: Handy Testperson A`,
  ) => {
    let isAccepted = false;
    return openApp(ROOM, PROJECT, {
      getSession: async () => SESSION_VIEW,
      confirmAnchor: async () => {
        const sessionView = await confirmAnchor();
        isAccepted = true;
        return sessionView;
      },
      getHistoryState: async () =>
        isAccepted ? { undo: stepLabel, redo: null, serial: 1 } : { undo: null, redo: null, serial: 0 },
    });
  };

  it("says how the clock goes and what moved, with “Rückgängig”", async () => {
    // Given
    await openWithHistory(async () => VIEW_WITH_SYNCED_PHONE);

    // When
    await click([...getPhoneRow().querySelectorAll("button")].find((button) => button.textContent === "Übernehmen"));

    // Then
    const [toast] = getToasts();
    expect(getToasts()).toHaveLength(1);
    expect(toast).toContain("Handy Testperson A geht 0:12 vor.");
    expect(toast).toContain("jetzt 0:12 Min. früher.");
    expect(toast).toContain("Rückgängig");
    expect(document.querySelector("[data-toast] strong")!.textContent).toBe("Handy Testperson A geht 0:12 vor.");
  });

  it("falls back to the name of the step when the view does not show the clock as synced", async () => {
    // Given: the answer still shows the suggestion as waiting
    await openWithHistory(async () => SESSION_VIEW);

    // When
    await click([...getPhoneRow().querySelectorAll("button")].find((button) => button.textContent === "Übernehmen"));

    // Then
    expect(getToasts()[0]).toContain("Vorschlag übernommen: Handy Testperson A");
  });

  it("drops the sentences when another step shows up, which raises no message of its own", async () => {
    // Given: the history names another step, one that shows only what its room says about it
    await openWithHistory(async () => VIEW_WITH_SYNCED_PHONE, ROOM_ANNOUNCED_STEP.timeEntered);

    // When
    await click([...getPhoneRow().querySelectorAll("button")].find((button) => button.textContent === "Übernehmen"));

    // Then: no message, and nothing is left that a later step could show
    expect(getToasts()).toHaveLength(0);
    expect(takePendingUndoMessageText(NOTIFYING_STEP.proposalConfirmed)).toBeNull();
  });
});

describe("the message after the other ways that sync a clock", () => {
  afterEach(() => {
    closeApps();
    resetRoomStores();
    takePendingUndoMessageText("");
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const getClockRow = (deviceLabel: string) =>
    [...document.querySelectorAll("main tbody tr")].find((row) => row.textContent.includes(deviceLabel))!;
  const getTaskPanel = () => document.querySelector('main section[aria-label="Arbeitsbereich"]')!;
  const getButton = (within: Element, text: string) =>
    [...within.querySelectorAll("button")].find((button) => button.textContent === text);
  /** The calls of a session whose history shows `stepLabel` once `change` has answered. */
  const getCallsWithHistory = (stepLabel: string) => {
    let isChanged = false;
    return {
      changed: <T,>(answer: T) => {
        isChanged = true;
        return answer;
      },
      getHistoryState: async () =>
        isChanged ? { undo: stepLabel, redo: null, serial: 1 } : { undo: null, redo: null, serial: 0 },
    };
  };

  it("says how the clock goes and what moved after a suggestion is accepted while listening to it", async () => {
    // Given: the phone's suggestion is listened to
    standInForPlayersAndWebAudio();
    const history = getCallsWithHistory(`${NOTIFYING_STEP.proposalConfirmed}: Handy Testperson A`);
    await openApp(ROOM, PROJECT, {
      getSession: async () => SESSION_VIEW,
      confirmAnchor: async () => history.changed(VIEW_WITH_SYNCED_PHONE),
      getHistoryState: history.getHistoryState,
    });
    await click(getButton(getClockRow("Handy Testperson A"), "Anhören"));

    // When: it is accepted there
    await click(getButton(getTaskPanel(), "Übernehmen"));

    // Then
    expect(getToasts()).toHaveLength(1);
    expect(document.querySelector("[data-toast] strong")!.textContent).toBe("Handy Testperson A geht 0:12 vor.");
    expect(getToasts()[0]).toContain("jetzt 0:12 Min. früher.");
    expect(getToasts()[0]).toContain("Rückgängig");
  });

  it("says how the clock goes and what moved after an anchor is set by two points", async () => {
    // Given: the photos' clock is 1:03 behind once the anchor is set, so their files are 1:03 later
    const cameraFiles = SESSION_VIEW.sources.filter(
      (source) => source.deviceId === "camera" && source.startPlainDateTimeMs !== null,
    );
    const viewWithSyncedCamera: SessionView = {
      ...SESSION_VIEW,
      devices: SESSION_VIEW.devices.map((device) =>
        device.id === "camera" ? { ...device, offsetMs: -63_000, offsetBasis: "anchor" } : device,
      ),
      sources: SESSION_VIEW.sources.map((source) =>
        cameraFiles.includes(source)
          ? { ...source, startPlainDateTimeMs: source.startPlainDateTimeMs! + 63_000 }
          : source,
      ),
    };
    viewWithSyncedCamera.placementsBeforeChange = getPlacementsBeforeChange(
      SESSION_VIEW.sources,
      viewWithSyncedCamera.sources,
    );
    const history = getCallsWithHistory(NOTIFYING_STEP.anchorSet);
    await openApp(ROOM, PROJECT, {
      getSession: async () => SESSION_VIEW,
      addAnchor: async () => history.changed(viewWithSyncedCamera),
      getHistoryState: history.getHistoryState,
    });
    await click(getButton(getClockRow("Fotos Gehege"), "Anker setzen"));
    await type(getTaskPanel().querySelector("select")!, "v1");

    // When
    await click(getButton(getTaskPanel(), "Anker setzen"));

    // Then
    expect(getToasts()).toHaveLength(1);
    expect(document.querySelector("[data-toast] strong")!.textContent).toBe("Fotos Gehege geht 1:03 nach.");
    expect(getToasts()[0]).toContain(`${cameraFiles.length} Fotos liegen jetzt 1:03 Min. später.`);
    expect(getToasts()[0]).toContain("Rückgängig");
  });

  it("says how the clock goes and what moved after an anchor is set by a time read in a photo", async () => {
    // Given: the time read in the photo puts the photos' clock 1:03 behind, so their files are 1:03 later
    const cameraFiles = SESSION_VIEW.sources.filter(
      (source) => source.deviceId === "camera" && source.startPlainDateTimeMs !== null,
    );
    const viewWithSyncedCamera: SessionView = {
      ...SESSION_VIEW,
      devices: SESSION_VIEW.devices.map((device) =>
        device.id === "camera" ? { ...device, offsetMs: -63_000, offsetBasis: "manual" } : device,
      ),
      sources: SESSION_VIEW.sources.map((source) =>
        cameraFiles.includes(source)
          ? { ...source, startPlainDateTimeMs: source.startPlainDateTimeMs! + 63_000 }
          : source,
      ),
    };
    viewWithSyncedCamera.placementsBeforeChange = getPlacementsBeforeChange(
      SESSION_VIEW.sources,
      viewWithSyncedCamera.sources,
    );
    const history = getCallsWithHistory(ROOM_ANNOUNCED_STEP.timeEntered);
    await openApp(ROOM, PROJECT, {
      getSession: async () => SESSION_VIEW,
      addTimeEvidence: async () => history.changed(viewWithSyncedCamera),
      getHistoryState: history.getHistoryState,
    });
    await click(getButton(getClockRow("Fotos Gehege"), "Anker setzen"));
    await click(
      [...getTaskPanel().querySelectorAll("label")]
        .find((label) => label.textContent === "Uhrzeit ist zu sehen oder zu hören")!
        .querySelector("input"),
    );
    await type(getTaskPanel().querySelector('input[inputmode="numeric"]')!, "10:20:47");

    // When
    await click(getButton(getTaskPanel(), "Anker setzen"));

    // Then: the same message as after an anchor with two points
    expect(getToasts()).toHaveLength(1);
    expect(document.querySelector("[data-toast] strong")!.textContent).toBe("Fotos Gehege geht 1:03 nach.");
    expect(getToasts()[0]).toContain(`${cameraFiles.length} Fotos liegen jetzt 1:03 Min. später.`);
    expect(getToasts()[0]).toContain("Rückgängig");
  });
});

/** The message after the change from `previousView` to `sessionView`, which the change answered. */
function getMessage(previousView: SessionView, sessionView: SessionView) {
  return getSyncedClockUndoMessageText(
    NOTIFYING_STEP.proposalConfirmed,
    "phone",
    { ...sessionView, placementsBeforeChange: getPlacementsBeforeChange(previousView.sources, sessionView.sources) },
    i18n,
  );
}

/**
 * Where the files were before a change, as the main process returns it (`placementsBeforeChange`): each file of
 * `previousSources` that is at another time in `sources`.
 */
function getPlacementsBeforeChange(previousSources: readonly SourceView[], sources: readonly SourceView[]) {
  return previousSources.flatMap((previous) => {
    const current = sources.find((source) => source.id === previous.id);
    const hasMoved =
      previous.startPlainDateTimeMs !== null && current?.startPlainDateTimeMs !== previous.startPlainDateTimeMs;
    return hasMoved ? [{ sourceId: previous.id, startPlainDateTimeMs: previous.startPlainDateTimeMs! }] : [];
  });
}
