// @vitest-environment happy-dom
/**
 * Room “Vorschau” (preview): the lead, the states that stand in the embedded viewer's place, and the connection to the
 * frame. The page inside the frame is not loaded here; a stand-in takes its place: the test says what the frame would
 * say (`sayFromFrame`) and reads what the room sent it (`getSentMessages`).
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { createFailure } from "../../../../src/renderer/gallery/errors.tsx";
import { PROJECT, SESSION_ID } from "../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { createSourceView } from "../../../../src/renderer/gallery/fixtures/material-fixture.ts";
import {
  SESSION_PREVIEW,
  SESSION_PREVIEW_BY_EPISODES,
  SESSION_PREVIEW_STAND_INS,
  UNDATED_SESSION_PREVIEW,
} from "../../../../src/renderer/gallery/preview/preview-fixture.ts";
import {
  PREVIEW_VIEW,
  PREVIEW_VIEW_ALL_CERTAIN,
  PREVIEW_VIEW_WITH_MISSING_ORIGINALS,
  PREVIEW_VIEW_WITHOUT_EPISODES,
} from "../../../../src/renderer/gallery/preview/preview-view-fixture.ts";
import { toMilliseconds } from "@feldspur/core/time";
import { VIEWER_ACTION_NAMES, type ViewerViewState } from "@feldspur/media/viewer-runtime";
import { playback } from "../../../../src/renderer/platform/playback.ts";
import { resetRoomStores } from "../../../../src/renderer/platform/roomStore.ts";
import type { Platform } from "../../../../src/renderer/platform/platform.ts";
import {
  EMBEDDED_VIEWER_PAGE_ACTION_NAMES,
  type EmbeddedViewerToRoomMessage,
  type LoadEmbeddedViewerMessage,
  type RoomToEmbeddedViewerMessage,
} from "../../../../src/renderer/rooms/preview/embeddedViewer/messages.ts";
import { getPlainDateTimeMsAtMontageMs } from "../../../../src/renderer/rooms/preview/model/montagePosition.ts";
import { preview } from "../../../../src/renderer/rooms/preview/store.ts";
import type { SessionPreview, SessionView } from "../../../../src/shared/api/index.ts";
import { click, closeApps, createSessionView, fire, openApp, press, settle } from "../../shell/shell-app.tsx";
import { VIEWER_ACTION_BY_COMMAND } from "../../../../src/renderer/rooms/preview/embeddedViewer/viewerActionByCommand.ts";

/** What the room finds where the frame's window would be: it notes the messages and how often it was reloaded. */
interface FrameStandIn {
  postMessage: ReturnType<typeof vi.fn<(message: RoomToEmbeddedViewerMessage) => void>>;
  location: { reload: ReturnType<typeof vi.fn<() => void>> };
}

const ROOM = `/session/${SESSION_ID}/preview`;

afterEach(() => {
  closeApps();
  resetRoomStores();
  preview.send({ type: "switchMontageMode", montageMode: "realtime" });
  preview.send({ type: "hideContext" });
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("room “Vorschau”: the lead", () => {
  it("says what the room is and that others get the same view", async () => {
    await openRoomWithFrame();
    expect(getHeadings()).toEqual(["Hier kommt alles zusammen."]);
    expect(getLead().textContent).toContain("Dieselbe Ansicht bekommen andere später als Viewer.");
    expect(getFrame().title).toBe("Montage und Einsatztranskript");
  });

  it("puts the focus on the heading when the room opens", async () => {
    await openRoomWithFrame();
    expect(document.activeElement?.textContent).toBe("Hier kommt alles zusammen.");
  });

  it.each<{ files: string; sources: Parameters<typeof createSourceView>[0][]; badge: string }>([
    {
      files: "one photo",
      sources: [{ id: "f1", label: "F-01", sourceKind: "photo", fileName: "1.jpg" }],
      badge: "Ein Foto liegt noch unsicher",
    },
    {
      files: "two recordings",
      sources: [
        { id: "v1", label: "V-01", sourceKind: "video", fileName: "1.mp4" },
        { id: "a1", label: "A-01", sourceKind: "audio", fileName: "1.wav" },
      ],
      badge: "2 Aufnahmen liegen noch unsicher",
    },
    {
      files: "a photo and a recording",
      sources: [
        { id: "f1", label: "F-01", sourceKind: "photo", fileName: "1.jpg" },
        { id: "v1", label: "V-01", sourceKind: "video", fileName: "1.mp4" },
      ],
      badge: "2 Dateien liegen noch unsicher",
    },
  ])("notes $files that lie uncertain", async ({ sources, badge }) => {
    // Given: files whose place follows the unsynced clock of “Fotos Marktstand”
    const uncertainSources = sources.map((source) =>
      createSourceView({ ...source, deviceId: "camera", startPlainDateTimeMs: 1000, placementStatus: "check" }),
    );
    await openRoomWithFrame(ROOM, {}, { ...PREVIEW_VIEW_ALL_CERTAIN, sources: uncertainSources });
    // Then: the badge counts them, and the link leads to the clock
    expect(getLead().textContent).toContain(badge);
    expect(getLeadLinks()).toEqual(["Uhr abgleichen"]);
  });

  it("counts the nine photos of the design and says whose clock is the reason", async () => {
    await openRoomWithFrame();
    expect(getLead().textContent).toContain("9 Fotos liegen noch unsicher");
    expect(getLead().querySelector('[role="tooltip"]')!.textContent).toBe(
      "Die Fotos liegen unsicher, weil die Uhr von Fotos Marktstand nicht abgeglichen ist",
    );
  });

  it("shows no note when every file lies certain", async () => {
    await openRoomWithFrame(ROOM, {}, PREVIEW_VIEW_ALL_CERTAIN);
    expect(getLead().textContent).not.toContain("unsicher");
    expect(getLeadLinks()).toEqual([]);
  });

  it("offers “Auf der Zeitachse prüfen” when no device's clock is the reason", async () => {
    // Given: an uncertain recording whose place rests on a time that is reference time already
    const uncertainRecording = createSourceView({
      id: "a9",
      label: "A-09",
      sourceKind: "audio",
      fileName: "9.wav",
      deviceId: "recorder",
      startPlainDateTimeMs: Date.UTC(2026, 8, 14, 10, 30),
      placementClock: "reference",
      placementStatus: "check",
    });
    const { history } = await openRoomWithFrame(
      ROOM,
      {},
      { ...PREVIEW_VIEW_ALL_CERTAIN, sources: [uncertainRecording] },
    );
    expect(getLeadLinks()).toEqual(["Auf der Zeitachse prüfen"]);
    // When: the link is followed
    await click(getLead().querySelector("a"));
    // Then: the task “Zu entscheiden” of the time axis opens
    expect(history.location.pathname).toBe(`/session/${SESSION_ID}/timeline/decisions`);
  });

  const PARTLY_MEASURED_VIEW: SessionView = {
    ...PREVIEW_VIEW,
    analyzedCount: PREVIEW_VIEW.recordingWithSoundCount - 1,
  };

  it("offers “Zwischenzeiten überspringen” before the audio analysis, when the time axis draws no episodes yet", async () => {
    await openRoomWithFrame(ROOM, {}, { ...PREVIEW_VIEW, episodes: null });
    expect(getGapSwitch().disabled).toBe(false);
  });

  it.each`
    sessionView                            | isShown  | what
    ${{ ...PREVIEW_VIEW, episodes: null }} | ${true}  | ${"before the audio analysis"}
    ${PARTLY_MEASURED_VIEW}                | ${true}  | ${"while a recording is not measured"}
    ${PREVIEW_VIEW}                        | ${false} | ${"after it"}
    ${PREVIEW_VIEW_WITHOUT_EPISODES}       | ${false} | ${"in a session without episodes"}
  `("says $what whether the episodes are provisional: $isShown", async ({ sessionView, isShown }) => {
    await openRoomWithFrame(ROOM, {}, sessionView as SessionView);
    expect(getLead().textContent!.includes("Episoden vorläufig, bis die Tonspuren gemessen sind")).toBe(isShown);
  });

  it("locks “Zwischenzeiten überspringen” in a session without episodes and says why", async () => {
    await openRoomWithFrame(ROOM, {}, PREVIEW_VIEW_WITHOUT_EPISODES);
    expect(getGapSwitch().disabled).toBe(true);
    expect(getLead().textContent).toContain("Dieser Einsatz bildet keine Episoden.");
    const reasonId = getGapSwitch().getAttribute("aria-describedby")!;
    expect(document.getElementById(reasonId)!.textContent).toBe("Dieser Einsatz bildet keine Episoden.");
    const wayToEpisodes = [...getLead().querySelectorAll("a")].find(
      (link) => link.textContent === "Auf der Zeitachse einschalten",
    )!;
    expect(wayToEpisodes.getAttribute("href")).toContain("/timeline");
  });
});

describe("room “Vorschau”: what stands in the viewer's place", () => {
  it("shows a placeholder while the preview is being built, and no frame", async () => {
    await openApp(ROOM, PROJECT, {
      getSession: async () => PREVIEW_VIEW,
      getSessionPreview: () => new Promise(() => {}),
    });
    expect(document.querySelector('main [role="status"]')!.textContent).toBe("Die Vorschau wird aufgebaut.");
    expect(getFrame().hidden).toBe(true);
    expect(getHeadings()).toEqual(["Hier kommt alles zusammen."]);
  });

  it("shows the error with “Erneut versuchen”, which asks again", async () => {
    // Given: the preview cannot be built at first
    const getSessionPreview = vi
      .fn<Platform["getSessionPreview"]>()
      .mockRejectedValueOnce(createFailure("main/project-lifecycle.cannotOpen", "outside"))
      .mockResolvedValue(SESSION_PREVIEW);
    vi.spyOn(console, "error").mockImplementation(() => {});
    await openApp(ROOM, PROJECT, { getSession: async () => PREVIEW_VIEW, getSessionPreview });
    // Then: the lead stays, and the message says so
    expect(getHeadings()).toEqual(["Hier kommt alles zusammen.", "Die Vorschau lässt sich nicht aufbauen."]);
    expect(document.querySelector("main [data-error-code]")!.getAttribute("data-error-code")).toBe(
      "main/project-lifecycle.cannotOpen",
    );
    // When: “Erneut versuchen” is pressed
    const retryButton = [...document.querySelectorAll("main button")].find(
      (button) => button.textContent === "Erneut versuchen",
    );
    await click(retryButton);
    // Then: the frame takes the place of the message
    expect(getHeadings()).toEqual(["Hier kommt alles zusammen."]);
    expect(getFrame().hidden).toBe(false);
  });

  it("keeps the previous state when it cannot be built anew, and says so until it can", async () => {
    // Given: the frame shows the preview; the next two answers fail
    const getSessionPreview = vi.fn<Platform["getSessionPreview"]>().mockResolvedValue(SESSION_PREVIEW);
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { frameStandIn } = await openRoomWithFrame(ROOM, { getSessionPreview });
    await click(getGapSwitch());
    getSessionPreview.mockRejectedValue(createFailure("main/project-lifecycle.cannotOpen", "outside"));
    // When: the cut in real time is asked for again
    await click(getGapSwitch());
    // Then: the viewer stays, with the note above it
    expect(document.querySelector("main")!.textContent).toContain("Die Vorschau zeigt noch den vorigen Stand");
    expect(document.querySelector("main [data-error-code]")!.getAttribute("data-error-code")).toBe(
      "main/project-lifecycle.cannotOpen",
    );
    expect(getFrame().hidden).toBe(false);
    expect(frameStandIn.location.reload).not.toHaveBeenCalled();
    // When: “Erneut versuchen” succeeds
    getSessionPreview.mockResolvedValue(SESSION_PREVIEW);
    await click(
      [...document.querySelectorAll("main button")].find((button) => button.textContent === "Erneut versuchen"),
    );
    // Then: the note is gone
    expect(document.querySelector("main")!.textContent).not.toContain("vorigen Stand");
  });

  it("says that there is nothing to see in a session without files", async () => {
    await openApp(ROOM, PROJECT, {
      getSession: async (sessionId) => createSessionView(sessionId),
      getSessionPreview: async () => UNDATED_SESSION_PREVIEW,
    });
    expect(getHeadings()).toContain("Noch nichts zu sehen.");
    expect(document.querySelector("main p a")!.textContent).toBe("Zum Material");
    expect(getFrame().hidden).toBe(true);
  });

  it("says that nothing lies on the time axis when no file has a time, and loads nothing into the frame", async () => {
    const { frameStandIn } = await openRoomWithFrame(ROOM, { getSessionPreview: async () => UNDATED_SESSION_PREVIEW });
    expect(getHeadings()).toContain("Noch liegt nichts auf der Zeitachse.");
    expect(document.querySelector("main p a")!.textContent).toBe("Zur Zeitachse");
    expect(getFrame().hidden).toBe(true);
    expect(getSentMessageTypes(frameStandIn)).toEqual([]);
  });
});

describe("room “Vorschau”: the embedded viewer", () => {
  it("gets the preview once it is ready, at the start, with the originals and the volume of each", async () => {
    const { frameStandIn } = await openRoomWithFrame();
    // Then: one `load` with the preview, no remembered view, and whether the context is open
    expect(getSentMessageTypes(frameStandIn)).toEqual(["load", "showContext"]);
    const loadMessage = getLoadMessages(frameStandIn)[0]!;
    expect(loadMessage.sessionPreview).toBe(SESSION_PREVIEW);
    expect(loadMessage.viewerViewState).toBeNull();
    expect(loadMessage.takesFocusAtCurrentLine).toBe(false);
    // And: an address for every recording of the montage
    expect(Object.keys(loadMessage.mediaAddressBySourceId).toSorted()).toEqual([
      "a1",
      "a2",
      "v1",
      "v2",
      "v3",
      "v4",
      "v5",
    ]);
    expect(loadMessage.missingOriginalSourceIds).toEqual([]);
    // And: the tooltips of the controls that are commands, with their keys
    expect(loadMessage.tooltipByViewerAction.showPreviousLine).toEqual({
      text: "Zur vorigen Zeile (↑)",
      tooltipParts: ["Zur vorigen Zeile ", ["↑"]],
    });
    expect(loadMessage.tooltipByViewerAction.soloTrack?.text).toBe("Solo: nur diese Spur hören (S)");
  });

  it("names the recordings whose original is not at its place", async () => {
    const { frameStandIn } = await openRoomWithFrame(ROOM, {}, PREVIEW_VIEW_WITH_MISSING_ORIGINALS);
    expect(getLoadMessages(frameStandIn)[0]!.missingOriginalSourceIds).toEqual(["v4", "v5"]);
  });

  it("opens at the session time the address names, following along", async () => {
    // Given: an address that names 10:41:07 of the session, which is 0:44:07 of the montage
    const plainDateTimeMs = getSessionTimeAt(SESSION_PREVIEW, 44 * 60 + 7);
    const { frameStandIn } = await openRoomWithFrame(`${ROOM}?plainDateTimeMs=${plainDateTimeMs}`);
    // Then: the frame opens there
    expect(getLoadMessages(frameStandIn)[0]!.viewerViewState).toEqual(createViewerViewState(44 * 60 + 7));
  });

  it("keeps the search and shows the whole time line again when the montage is switched", async () => {
    const { frameStandIn } = await openRoomWithFrame();
    // Given: something is searched for, and the time line is zoomed in
    await sayFromFrame(frameStandIn, {
      type: "viewChanged",
      viewerViewState: {
        ...createViewerViewState(600),
        searchText: "tomaten",
        visibleTimelineRange: { fromSeconds: 300, toSeconds: 1200 },
      },
    });
    // When: the montage is the one by episodes
    act(() => preview.send({ type: "switchMontageMode", montageMode: "episodes" }));
    // Then: the section, which would be another one there, is gone
    expect(preview.get().rememberedPreviewView).toMatchObject({ searchText: "tomaten", visibleTimelineRange: null });
  });

  it("remembers what the frame reports and marks the frame as loaded", async () => {
    const { frameStandIn } = await openRoomWithFrame();
    expect(getFrame().hasAttribute("data-loaded")).toBe(false);
    // When: the frame reports its view
    await sayFromFrame(frameStandIn, {
      type: "viewChanged",
      viewerViewState: createViewerViewState(600),
    });
    // Then: the room remembers it as session time, and the shared playback stands there without playing
    const positionPlainDateTimeMs = getSessionTimeAt(SESSION_PREVIEW, 600);
    expect(preview.get().rememberedPreviewView).toEqual({
      positionPlainDateTimeMs,
      isFollowing: true,
      topLine: null,
      currentSessionTranscriptEntryOrigin: null,
      searchText: "",
      visibleTimelineRange: null,
    });
    expect(playback.get()).toEqual({ positionPlainDateTimeMs, playing: false, isWarmingUp: false });
    expect(getFrame().hasAttribute("data-loaded")).toBe(true);
  });

  it("ignores messages that do not come from its frame", async () => {
    const { frameStandIn } = await openRoomWithFrame();
    // When: another window says `viewChanged`
    await act(async () => {
      window.dispatchEvent(
        new MessageEvent("message", {
          data: { type: "viewChanged", viewerViewState: createViewerViewState(600) },
          origin: location.origin,
          source: window,
        }),
      );
      await settle();
    });
    // And: the frame's window says it from another origin
    await act(async () => {
      window.dispatchEvent(
        new MessageEvent("message", {
          data: { type: "viewChanged", viewerViewState: createViewerViewState(600) },
          origin: "https://example.org",
          source: frameStandIn as unknown as MessageEventSource,
        }),
      );
      await settle();
    });
    // Then: nothing is remembered
    expect(preview.get().rememberedPreviewView).toBeNull();
  });

  it("switches to the montage that skips the gaps and keeps the session time", async () => {
    const { frameStandIn } = await openRoomWithFrame();
    // Given: the frame stands at 0:44:07 of the montage in real time
    await sayFromFrame(frameStandIn, {
      type: "viewChanged",
      viewerViewState: createViewerViewState(44 * 60 + 7),
    });
    const positionPlainDateTimeMs = getSessionTimeAt(SESSION_PREVIEW, 44 * 60 + 7);
    // When: “Zwischenzeiten überspringen” is turned on
    await click(getGapSwitch());
    // Then: the frame is started anew, since the other montage has another content
    expect(frameStandIn.location.reload).toHaveBeenCalledTimes(1);
    // When: the new frame is ready
    await sayFromFrame(frameStandIn, { type: "ready" });
    // Then: it gets the montage that skips the gaps, at the same session time
    const loadMessage = getLoadMessages(frameStandIn).at(-1)!;
    expect(loadMessage.sessionPreview).toBe(SESSION_PREVIEW_BY_EPISODES);
    expect(getSessionTimeAt(SESSION_PREVIEW_BY_EPISODES, loadMessage.viewerViewState!.positionSeconds)).toBe(
      positionPlainDateTimeMs,
    );
  });

  it.each([
    { holder: "the frame", takesFocusAtCurrentLine: true },
    { holder: "the switch in the lead", takesFocusAtCurrentLine: false },
  ])("lets the new frame take the focus only if $holder held it", async ({ takesFocusAtCurrentLine }) => {
    const { frameStandIn } = await openRoomWithFrame();
    // Given: where the focus is while the content changes (the click below does not move it)
    const holder = takesFocusAtCurrentLine ? getFrame() : getGapSwitch();
    holder.tabIndex = 0;
    act(() => holder.focus());
    expect(document.activeElement).toBe(holder);
    // When: another content comes, and the new frame is ready
    await click(getGapSwitch());
    await sayFromFrame(frameStandIn, { type: "ready" });
    // Then: `load` says whether the current line takes the focus
    expect(getLoadMessages(frameStandIn).at(-1)!.takesFocusAtCurrentLine).toBe(takesFocusAtCurrentLine);
  });

  it("leaves the frame alone when the preview is asked for again and its content is the same", async () => {
    // Given: both cuts answer with the same content
    const { frameStandIn } = await openRoomWithFrame(ROOM, { getSessionPreview: async () => ({ ...SESSION_PREVIEW }) });
    // When: the other cut is asked for
    await click(getGapSwitch());
    // Then: the frame is neither reloaded nor loaded again
    expect(frameStandIn.location.reload).not.toHaveBeenCalled();
    expect(getLoadMessages(frameStandIn)).toHaveLength(1);
  });

  it("starts the frame anew when the volume of a recording changes while the preview's content stays", async () => {
    // Given: a session whose first recording is raised by hand, open in the room
    const createViewWithGain = (volumeManualGainDb: number): SessionView => ({
      ...PREVIEW_VIEW,
      sources: PREVIEW_VIEW.sources.map((source) =>
        source.id === "a1"
          ? {
              ...source,
              volume: {
                volumeSetting: { volumeMode: "manual", volumeManualGainDb, isVolumeCompressed: false },
                volumeLevelDb: null,
                isVolumeLevelMeasured: false,
                appliedGainDb: volumeManualGainDb,
              },
            }
          : source,
      ),
    });
    const { frameStandIn } = await openRoomWithFrame(
      ROOM,
      {
        getHistoryState: async () => ({ undo: "Lautstärke geändert", redo: null, serial: 1 }),
        undo: async () => ({
          label: "Lautstärke geändert",
          project: PROJECT,
          sessionView: createViewWithGain(6),
          historyTarget: null,
        }),
      },
      createViewWithGain(12),
    );
    expect(getLoadMessages(frameStandIn)[0]!.appliedVolumeBySourceId.a1).toEqual({
      gainDb: 12,
      isVolumeCompressed: false,
    });
    // When: undo brings another gain back
    await press({ key: "z", code: "KeyZ", ctrlKey: true });
    await sayFromFrame(frameStandIn, { type: "ready" });
    // Then: the frame is loaded again with it
    expect(frameStandIn.location.reload).toHaveBeenCalledTimes(1);
    expect(getLoadMessages(frameStandIn).at(-1)!.appliedVolumeBySourceId.a1!.gainDb).toBe(6);
  });

  it("follows the column “Kontext” as the frame opens and closes it, and closes it on Esc", async () => {
    const { frameStandIn } = await openRoomWithFrame();
    await sayFromFrame(frameStandIn, {
      type: "viewChanged",
      viewerViewState: createViewerViewState(0),
    });
    // When: the frame says that the context is open
    await sayFromFrame(frameStandIn, { type: "contextShown", isShowing: true });
    expect(preview.get().isShowingContext).toBe(true);
    // When: Esc is pressed in the app
    await press({ key: "Escape", code: "Escape" });
    // Then: the room asks the frame to close the column
    expect(getSentMessages(frameStandIn).at(-1)).toEqual({ type: "showContext", isShowing: false });
    // When: the frame says that it is closed
    await sayFromFrame(frameStandIn, { type: "contextShown", isShowing: false });
    expect(preview.get().isShowingContext).toBe(false);
  });

  it("passes the keys of its commands on to the frame as actions", async () => {
    const { frameStandIn } = await openRoomWithFrame();
    await sayFromFrame(frameStandIn, {
      type: "viewChanged",
      viewerViewState: createViewerViewState(0),
    });
    // When: E, the down arrow and the digit 2 are pressed in the app
    await press({ key: "e", code: "KeyE" });
    await press({ key: "ArrowDown", code: "ArrowDown" });
    await press({ key: "2", code: "Digit2" });
    // Then: the frame is asked for the pencil at the current line, the next line and the second track alone
    expect(getSentMessages(frameStandIn).slice(-3)).toEqual([
      { type: "runAction", action: "editCurrentLine" },
      { type: "runAction", action: "showNextLine" },
      { type: "runAction", action: "soloTrack", deviceTrackIndex: 1 },
    ]);
  });

  it.each`
    keyName | keyboardEvent                           | action
    ${"G"}  | ${{ key: "g", code: "KeyG" }}           | ${"focusPlainTime"}
    ${"J"}  | ${{ key: "j", code: "KeyJ" }}           | ${"skipFarBack"}
    ${"L"}  | ${{ key: "l", code: "KeyL" }}           | ${"skipFarForward"}
    ${"+"}  | ${{ key: "+", code: "BracketRight" }}   | ${"zoomIn"}
    ${"-"}  | ${{ key: "-", code: "Slash" }}          | ${"zoomOut"}
    ${"-"}  | ${{ key: "-", code: "NumpadSubtract" }} | ${"zoomOut"}
  `(
    "$keyName ($keyboardEvent.code) asks the frame for $action, as the key does in the exported HTML file",
    async ({ keyboardEvent, action }) => {
      const { frameStandIn } = await openRoomWithFrame();
      await sayFromFrame(frameStandIn, { type: "viewChanged", viewerViewState: createViewerViewState(0) });
      await press(keyboardEvent);
      expect(getSentMessages(frameStandIn).at(-1)).toEqual({ type: "runAction", action });
    },
  );

  it("opens the sheet “Alle Tasten” on the key “?”, wherever the keyboard types it", async () => {
    const { frameStandIn } = await openRoomWithFrame();
    await sayFromFrame(frameStandIn, { type: "viewChanged", viewerViewState: createViewerViewState(0) });
    const sentMessageCount = getSentMessages(frameStandIn).length;
    // When: “?” is typed on a German keyboard (Shift and ß)
    await press({ key: "?", code: "Minus", shiftKey: true });
    // Then: the app's sheet is open and lists the keys shared with the exported HTML file; the frame was asked for
    // nothing
    const keySheet = document.querySelector("dialog[open]")!;
    expect(keySheet.querySelector("h1, h2")!.textContent).toBe("Alle Tasten: Vorschau");
    expect(keySheet.textContent).toContain("30 Sekunden zurück");
    expect(keySheet.textContent).toContain("Zu einer Uhrzeit springen");
    expect(getSentMessages(frameStandIn)).toHaveLength(sentMessageCount);
  });

  it.each`
    montageMode   | plainTimeString | where                       | positionSeconds
    ${"realtime"} | ${"10:41:07"}   | ${"in an episode"}          | ${44 * 60 + 7}
    ${"episodes"} | ${"11:20:00"}   | ${"at the card of its gap"} | ${null}
  `(
    "takes an open frame to $plainTimeString when the address names it ($montageMode): $where",
    async ({ montageMode, plainTimeString, positionSeconds }) => {
      preview.send({ type: "switchMontageMode", montageMode });
      const { frameStandIn, history } = await openRoomWithFrame();
      const plainDateTimeMs = Date.parse(`2026-09-14T${plainTimeString}Z`);
      await act(async () => {
        history.push(`${ROOM}?plainDateTimeMs=${plainDateTimeMs}`);
        await settle();
      });
      // Then: the frame is told in its own scale, seconds of the montage; a skipped time is where its card begins
      const gapCard = SESSION_PREVIEW_BY_EPISODES.montagePreview.shots.findLast(
        (shot) => shot.kind === "card" && shot.startPlainDateTimeMs <= plainDateTimeMs,
      )!;
      expect(getSentMessages(frameStandIn).at(-1)).toEqual({
        type: "seek",
        positionSeconds: positionSeconds ?? gapCard.fromMontageMs / 1000,
        sessionTranscriptEntryIndex: null,
      });
    },
  );

  it("goes to the session time of the address again when it is opened a second time", async () => {
    const { frameStandIn, history } = await openRoomWithFrame();
    const arrivalAddress = `${ROOM}?plainDateTimeMs=${Date.parse("2026-09-14T10:41:07Z")}`;
    const openAddress = () =>
      act(async () => {
        history.push(arrivalAddress);
        await settle();
      });
    // Given: someone was led to 10:41:07 (a search hit) and has gone elsewhere since
    await openAddress();
    await sayFromFrame(frameStandIn, {
      type: "viewChanged",
      viewerViewState: createViewerViewState(600),
    });
    // When: the same hit is chosen again
    await openAddress();
    // Then: the frame goes there again
    expect(getSentMessages(frameStandIn).filter(({ type }) => type === "seek")).toEqual([
      { type: "seek", positionSeconds: 44 * 60 + 7, sessionTranscriptEntryIndex: null },
      { type: "seek", positionSeconds: 44 * 60 + 7, sessionTranscriptEntryIndex: null },
    ]);
  });

  it.each`
    key     | action
    ${"F4"} | ${"togglePlayback"}
    ${"F8"} | ${"skipBack"}
    ${"F3"} | ${"skipBack"}
    ${"F9"} | ${"skipForward"}
    ${"F5"} | ${"skipForward"}
  `("asks the frame for $action on $key, also while the focus is in a field of the app", async ({ key, action }) => {
    // Given
    const { frameStandIn } = await openRoomWithFrame();
    await sayFromFrame(frameStandIn, { type: "viewChanged", viewerViewState: createViewerViewState(0) });
    const sentMessageCount = getSentMessages(frameStandIn).length;
    const field = document.body.appendChild(document.createElement("input"));
    field.focus();
    // When
    await fire(field, new KeyboardEvent("keydown", { key, code: key, bubbles: true, cancelable: true }));
    // And Space is typed there
    await fire(field, new KeyboardEvent("keydown", { key: " ", code: "Space", bubbles: true, cancelable: true }));
    // Then
    expect(getSentMessages(frameStandIn).slice(sentMessageCount)).toEqual([{ type: "runAction", action }]);
    field.remove();
  });

  it("lets a held key play or pause only once", async () => {
    const { frameStandIn } = await openRoomWithFrame();
    await sayFromFrame(frameStandIn, {
      type: "viewChanged",
      viewerViewState: createViewerViewState(0),
    });
    const sentMessageCount = getSentMessages(frameStandIn).length;
    // When: space is held down, the keyboard repeats it
    await press({ key: " ", code: "Space" });
    await press({ key: " ", code: "Space", repeat: true });
    await press({ key: " ", code: "Space", repeat: true });
    // Then: the frame is asked once
    expect(getSentMessages(frameStandIn).slice(sentMessageCount)).toEqual([
      { type: "runAction", action: "togglePlayback" },
    ]);
  });

  it("hands speed, volume, solo and mute back to a frame that starts anew; another session gets no tracks", async () => {
    const { frameStandIn } = await openRoomWithFrame();
    const playbackSettings = {
      playbackRate: 1.5,
      volume: 0.4,
      isMuted: false,
      soloTrackTitles: ["Kamera Stativ"],
      mutedTrackTitles: [],
    };
    await sayFromFrame(frameStandIn, { type: "playbackSettingsChanged", playbackSettings });
    // When: the frame is loaded again, as after every change of the session
    await sayFromFrame(frameStandIn, { type: "ready" });
    expect(getLoadMessages(frameStandIn).at(-1)!.playbackSettings).toEqual(playbackSettings);
    // When: the stores of the rooms are emptied, as when the session changes
    resetRoomStores();
    expect(preview.get().viewerPlaybackSettings).toEqual({ ...playbackSettings, soloTrackTitles: [] });
  });

  it("never shows the preview of the session before under the next one, nor remembers its place there", async () => {
    // Given: the first session is shown at 10 minutes; the preview of the second one is still being built
    const { frameStandIn, history } = await openRoomWithFrame(ROOM, {
      getSession: async (sessionId) => ({ ...PREVIEW_VIEW, session: { ...PREVIEW_VIEW.session, id: sessionId } }),
      getSessionPreview: (sessionId) =>
        sessionId === SESSION_ID ? Promise.resolve(SESSION_PREVIEW) : new Promise(() => {}),
    });
    const view = { type: "viewChanged", viewerViewState: createViewerViewState(600) } as const;
    await sayFromFrame(frameStandIn, view);
    // When: the other session opens in the same room, and the old frame still reports its place
    await act(async () => {
      history.push("/session/session-2/preview");
      await settle();
    });
    await sayFromFrame(frameStandIn, view);
    // Then: the frame is started anew and gets nothing yet; nothing is remembered for the second session
    expect(frameStandIn.location.reload).toHaveBeenCalledTimes(1);
    await sayFromFrame(frameStandIn, { type: "ready" });
    expect(getLoadMessages(frameStandIn)).toHaveLength(1);
    expect(preview.get().rememberedPreviewView).toBeNull();
  });

  it("sends a picture that comes too late neither to the next document nor as missing", async () => {
    // Given: the frame asks for a picture whose original takes a while
    let answerOriginal: (response: Response) => void = () => {};
    vi.spyOn(globalThis, "fetch").mockReturnValue(new Promise((resolve) => (answerOriginal = resolve)));
    const { frameStandIn, history } = await openRoomWithFrame(ROOM, {
      getSession: async (sessionId) => ({ ...PREVIEW_VIEW, session: { ...PREVIEW_VIEW.session, id: sessionId } }),
      getSessionPreview: (sessionId) =>
        sessionId === SESSION_ID ? Promise.resolve(SESSION_PREVIEW) : new Promise(() => {}),
    });
    await sayFromFrame(frameStandIn, { type: "imageRefJPEGNeeded", imageRefIndex: 0, isOverdue: false });
    // When: another session opens in the same room, and only then the original answers
    await act(async () => {
      history.push("/session/session-2/preview");
      await settle();
    });
    expect(frameStandIn.location.reload).toHaveBeenCalledTimes(1);
    await act(async () => {
      answerOriginal(new Response(null, { status: 404 }));
      await settle();
    });
    // Then
    expect(getSentMessageTypes(frameStandIn)).not.toContain("imageRefJPEG");
  });
});

/** Takes the place of the canvas the pictures are drawn on: happy-dom draws nothing. */
class StandInOffscreenCanvas {
  getContext = () => ({ fillRect: () => {}, drawImage: () => {} });
  convertToBlob = async () => new Blob(["jpeg"], { type: "image/jpeg" });
}

describe("room “Vorschau”: the pictures for the frame", () => {
  it.each`
    isInStrictMode | windowKind
    ${false}       | ${"the built app"}
    ${true}        | ${"the app started with `vp run dev`"}
  `("answers the first frame of the room with the pictures it asks for, in $windowKind", async ({ isInStrictMode }) => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("photo"));
    putDrawingStandIns();
    const { frameStandIn } = await openRoomWithFrame(ROOM, {}, PREVIEW_VIEW, { isInStrictMode });
    await sayFromFrame(frameStandIn, { type: "imageRefJPEGNeeded", imageRefIndex: 0, isOverdue: false });
    expect(getSentImageRefJPEGs(frameStandIn)).toEqual([
      { type: "imageRefJPEG", imageRefIndex: 0, jpegBytes: expect.any(ArrayBuffer) },
    ]);
  });

  it("draws a picture anew when the frame asks for it again: the bytes of the first one were handed over", async () => {
    // Given: a frame that takes what it is handed, as `postMessage` does with a transfer
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response("photo"));
    putDrawingStandIns();
    const { frameStandIn } = await openRoomWithFrame();
    const receivedByteCounts: number[] = [];
    frameStandIn.postMessage.mockImplementation(((message, _targetOrigin, transfer) => {
      const receivedMessage = structuredClone(message, { transfer });
      if (receivedMessage.type === "imageRefJPEG") receivedByteCounts.push(receivedMessage.jpegBytes!.byteLength);
    }) as (message: RoomToEmbeddedViewerMessage, targetOrigin?: string, transfer?: Transferable[]) => void);
    // When: the frame asks twice for the same picture
    await sayFromFrame(frameStandIn, { type: "imageRefJPEGNeeded", imageRefIndex: 0, isOverdue: false });
    await sayFromFrame(frameStandIn, { type: "imageRefJPEGNeeded", imageRefIndex: 0, isOverdue: false });
    // Then: both arrive whole
    expect(receivedByteCounts).toHaveLength(2);
    expect(receivedByteCounts[0]).toBeGreaterThan(0);
    expect(receivedByteCounts[1]).toBe(receivedByteCounts[0]);
  });
});

describe("room “Vorschau”: a picture that fails", () => {
  /** Lets the waits between two attempts (1 s and 2 s) pass at once; everything shorter takes its time. */
  function skipRetryDelays(): void {
    const startTimer = globalThis.setTimeout;
    vi.spyOn(globalThis, "setTimeout").mockImplementation(((handler: () => void, delayMs = 0) =>
      startTimer(handler, delayMs === 1000 || delayMs === 2000 ? 0 : delayMs)) as typeof setTimeout);
  }
  /** Says that the frame needs picture 0. */
  const askForPicture = (frameStandIn: FrameStandIn, isOverdue = false) =>
    sayFromFrame(frameStandIn, { type: "imageRefJPEGNeeded", imageRefIndex: 0, isOverdue });

  it("is drawn anew after a while, and the failure is in the work log", async () => {
    const fetchOriginal = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(null, { status: 404 }));
    fetchOriginal.mockResolvedValue(new Response("photo"));
    putDrawingStandIns();
    const logImageRefJPEGFailure = vi.fn(async () => {});
    const { frameStandIn } = await openRoomWithFrame(ROOM, { logImageRefJPEGFailure });
    skipRetryDelays();
    await askForPicture(frameStandIn);
    expect(logImageRefJPEGFailure).toHaveBeenCalledExactlyOnceWith({
      sourceId: SESSION_PREVIEW.imageRefs[0]!.sourceId,
      attemptNumber: 1,
      attemptLimitCount: 3,
      causeText: expect.stringContaining("404"),
    });
    expect(getSentImageRefJPEGs(frameStandIn)).toMatchObject([{ jpegBytes: expect.any(ArrayBuffer) }]);
  });

  it("is given up after three attempts, and the frame is told", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response(null, { status: 404 }));
    const logImageRefJPEGFailure = vi.fn(async () => {});
    const { frameStandIn } = await openRoomWithFrame(ROOM, { logImageRefJPEGFailure });
    skipRetryDelays();
    await askForPicture(frameStandIn);
    expect(logImageRefJPEGFailure).toHaveBeenCalledTimes(3);
    expect(getSentImageRefJPEGs(frameStandIn)).toMatchObject([{ jpegBytes: null }]);
  });

  it("is not tried again once the frame no longer needs it, and is drawn when it is needed again", async () => {
    const fetchOriginal = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 404 }));
    putDrawingStandIns();
    const { frameStandIn } = await openRoomWithFrame(ROOM, { logImageRefJPEGFailure: async () => {} });
    await askForPicture(frameStandIn);
    await sayFromFrame(frameStandIn, { type: "imageRefJPEGNoLongerNeeded", imageRefIndex: 0 });
    await new Promise((resolve) => setTimeout(resolve, toMilliseconds({ milliseconds: 1200 })));
    expect(fetchOriginal).toHaveBeenCalledTimes(1);
    expect(getSentImageRefJPEGs(frameStandIn)).toEqual([]);
    // When: its line is back in sight
    fetchOriginal.mockResolvedValue(new Response("photo"));
    await askForPicture(frameStandIn);
    expect(getSentImageRefJPEGs(frameStandIn)).toMatchObject([{ jpegBytes: expect.any(ArrayBuffer) }]);
  });

  it("is not tried again once the frame shows another document", async () => {
    // Given: the first attempt has failed, and the next one waits for its time
    const fetchOriginal = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 404 }));
    const { frameStandIn, history } = await openRoomWithFrame(ROOM, {
      logImageRefJPEGFailure: async () => {},
      getSession: async (sessionId) => ({ ...PREVIEW_VIEW, session: { ...PREVIEW_VIEW.session, id: sessionId } }),
      getSessionPreview: (sessionId) =>
        sessionId === SESSION_ID ? Promise.resolve(SESSION_PREVIEW) : new Promise(() => {}),
    });
    await askForPicture(frameStandIn);
    // When: another session opens in the same room, and the frame is started anew
    await act(async () => {
      history.push("/session/session-2/preview");
      await settle();
    });
    expect(frameStandIn.location.reload).toHaveBeenCalledTimes(1);
    await new Promise((resolve) => setTimeout(resolve, toMilliseconds({ milliseconds: 1200 })));
    // Then
    expect(fetchOriginal).toHaveBeenCalledTimes(1);
    expect(getSentImageRefJPEGs(frameStandIn)).toEqual([]);
  });

  it("waits for its next attempt while the window is hidden, and is drawn once it can be seen", async () => {
    // Given: a hidden window, in which the first attempt fails
    const visibilityState = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    const fetchOriginal = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(null, { status: 404 }));
    fetchOriginal.mockResolvedValue(new Response("photo"));
    putDrawingStandIns();
    const { frameStandIn } = await openRoomWithFrame(ROOM, { logImageRefJPEGFailure: async () => {} });
    skipRetryDelays();
    await askForPicture(frameStandIn);
    expect(fetchOriginal).toHaveBeenCalledTimes(1);
    expect(getSentImageRefJPEGs(frameStandIn)).toEqual([]);
    // When
    visibilityState.mockReturnValue("visible");
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange", { bubbles: true }));
      await settle();
    });
    // Then
    expect(getSentImageRefJPEGs(frameStandIn)).toMatchObject([{ jpegBytes: expect.any(ArrayBuffer) }]);
  });

  it("is started over when the frame has waited too long for it, and that is in the work log", async () => {
    // Given: an original that never answers
    const fetchOriginal = vi.spyOn(globalThis, "fetch").mockReturnValue(new Promise(() => {}));
    putDrawingStandIns();
    const logImageRefJPEGFailure = vi.fn<Platform["logImageRefJPEGFailure"]>(async () => {});
    const { frameStandIn } = await openRoomWithFrame(ROOM, { logImageRefJPEGFailure });
    await askForPicture(frameStandIn);
    // When: the frame asks again, and now the original answers
    fetchOriginal.mockResolvedValue(new Response("photo"));
    await askForPicture(frameStandIn, true);
    expect(logImageRefJPEGFailure.mock.lastCall![0].causeText).toContain("never delivered");
    expect(getSentImageRefJPEGs(frameStandIn)).toMatchObject([{ jpegBytes: expect.any(ArrayBuffer) }]);
  });
});

describe("room “Vorschau”: the pencil and the way back", () => {
  /** The index of the first line of the session transcript with an origin of this kind. */
  const findLineIndex = (kind: string, isPhoto?: boolean) =>
    SESSION_PREVIEW.sessionTranscriptEntryOrigins.findIndex(
      (origin) =>
        origin?.kind === kind && (isPhoto === undefined || (origin.kind === "source" && origin.isPhoto === isPhoto)),
    );

  it.each`
    line                          | kind         | isPhoto      | pathname
    ${"a transcript line"}        | ${"line"}    | ${undefined} | ${"transcription"}
    ${"a diary entry"}            | ${"diary"}   | ${undefined} | ${"transcription"}
    ${"a photo"}                  | ${"source"}  | ${true}      | ${"transcription"}
    ${"the start of a recording"} | ${"source"}  | ${false}     | ${"timeline/clocks"}
    ${"the head of an episode"}   | ${"episode"} | ${undefined} | ${"timeline/clocks"}
  `("at $line leads to $pathname", async ({ kind, isPhoto, pathname }) => {
    const { frameStandIn, history } = await openRoomWithFrame(ROOM, {
      getSession: async () => PREVIEW_VIEW,
      getEnvelopes: async () => ({}),
    });
    await sayFromFrame(frameStandIn, {
      type: "viewChanged",
      viewerViewState: createViewerViewState(600),
    });
    // When: the pencil at such a line is pressed in the frame
    await sayFromFrame(frameStandIn, {
      type: "editRequested",
      sessionTranscriptEntryIndex: findLineIndex(kind, isPhoto),
    });
    // Then: the place where the line is edited opens
    expect(history.location.pathname).toBe(`/session/${SESSION_ID}/${pathname}`);
  });

  it("writes the place into the room's address before leaving, so going back finds it", async () => {
    const { frameStandIn, history } = await openRoomWithFrame();
    // Given: the frame stands at 0:10:00 and has reported it
    await sayFromFrame(frameStandIn, {
      type: "viewChanged",
      viewerViewState: createViewerViewState(600),
    });
    const positionPlainDateTimeMs = getSessionTimeAt(SESSION_PREVIEW, 600);
    // When: the pencil at a transcript line is pressed
    const sessionTranscriptEntryIndex = findLineIndex("line");
    await sayFromFrame(frameStandIn, { type: "editRequested", sessionTranscriptEntryIndex });
    // Then: the transcription is open at that line
    const origin = SESSION_PREVIEW.sessionTranscriptEntryOrigins[sessionTranscriptEntryIndex]!;
    expect(history.location.pathname).toBe(`/session/${SESSION_ID}/transcription`);
    expect(history.location.search).toContain(`source=${origin.kind === "line" ? origin.id : ""}`);
    // When: going back in the history
    await act(async () => {
      history.back();
      await settle();
    });
    // Then: the room's address names the place that was seen
    expect(history.location.pathname).toBe(ROOM);
    expect(history.location.search).toBe(`?plainDateTimeMs=${positionPlainDateTimeMs}`);
    // When: the new frame is ready
    const frameStandInAfterReturn = putFrameStandIn();
    await sayFromFrame(frameStandInAfterReturn, { type: "ready" });
    // Then: it opens there, and the focus goes to the current line
    const loadMessage = getLoadMessages(frameStandInAfterReturn)[0]!;
    expect(loadMessage.viewerViewState).toEqual(createViewerViewState(600));
    expect(loadMessage.takesFocusAtCurrentLine).toBe(true);
  });

  it("comes back to the very line that was left, with what was searched for and the section of the time line", async () => {
    const { frameStandIn, history } = await openRoomWithFrame();
    // Given: the frame stands at a photo's line, which is the current one
    const sessionTranscriptEntryIndex = findLineIndex("source", true);
    const viewerViewState = {
      ...createViewerViewState(600),
      currentSessionTranscriptEntryIndex: sessionTranscriptEntryIndex,
      searchText: "tomaten",
      visibleTimelineRange: { fromSeconds: 300, toSeconds: 1200 },
    };
    await sayFromFrame(frameStandIn, { type: "viewChanged", viewerViewState });
    // When: its pencil is pressed, and one goes back
    await sayFromFrame(frameStandIn, { type: "editRequested", sessionTranscriptEntryIndex });
    expect(getSentMessageTypes(frameStandIn)).not.toContain("seek");
    await act(async () => {
      history.back();
      await settle();
    });
    const frameStandInAfterReturn = putFrameStandIn();
    await sayFromFrame(frameStandInAfterReturn, { type: "ready" });
    // Then: the new frame gets the same line
    expect(getLoadMessages(frameStandInAfterReturn)[0]!.viewerViewState).toEqual(viewerViewState);
  });

  it("leads from “Uhr abgleichen” at a line to the file in the task “Uhren”", async () => {
    const { frameStandIn, history } = await openRoomWithFrame(ROOM, { getEnvelopes: async () => ({}) });
    const sessionTranscriptEntryIndex = findLineIndex("source", true);
    const origin = SESSION_PREVIEW.sessionTranscriptEntryOrigins[sessionTranscriptEntryIndex]!;
    // When: “Uhr abgleichen” at a photo's line is pressed in the frame
    await sayFromFrame(frameStandIn, { type: "deviceClockSyncRequested", sessionTranscriptEntryIndex });
    // Then: the time axis shows that photo in its task “Uhren”
    expect(history.location.pathname).toBe(`/session/${SESSION_ID}/timeline/clocks`);
    expect(history.location.search).toBe(`?source=${origin.kind === "source" ? origin.id : ""}`);
  });

  it("leads from “Im Material zeigen” to the room “Material”", async () => {
    const { frameStandIn, history } = await openRoomWithFrame();
    await sayFromFrame(frameStandIn, { type: "missingOriginalsRequested" });
    expect(history.location.pathname).toBe(`/session/${SESSION_ID}/material`);
  });

  it("opens the sheet “Alle Tasten: Vorschau” from the frame's button, with one row for the digits", async () => {
    const { frameStandIn } = await openRoomWithFrame();
    await sayFromFrame(frameStandIn, { type: "keySheetRequested" });
    const keySheet = document.querySelector("dialog[open]")!;
    expect(keySheet.querySelector("h1, h2")!.textContent).toBe("Alle Tasten: Vorschau");
    expect(keySheet.textContent).toContain("Nur diese Spur hören; 0: alle hören");
    expect(keySheet.textContent).not.toContain("Nur Spur 1 hören");
  });
});

describe("room “Vorschau”: the names of the actions", () => {
  it("gives every name to either the viewer's script or the page, never both", () => {
    const pageActionNames = Object.keys(EMBEDDED_VIEWER_PAGE_ACTION_NAMES);
    expect(pageActionNames.filter((name) => name in VIEWER_ACTION_NAMES)).toEqual([]);
  });

  it("passes every action on from exactly one command, but those only a control of the viewer triggers", () => {
    const actionNames = [...Object.keys(VIEWER_ACTION_NAMES), ...Object.keys(EMBEDDED_VIEWER_PAGE_ACTION_NAMES)];
    const passedOnActionNames: string[] = VIEWER_ACTION_BY_COMMAND.map(([, actionName]) => actionName);
    // Then: no action hangs on two commands
    expect(new Set(passedOnActionNames).size).toBe(passedOnActionNames.length);
    // And: without a command are only the loudspeaker button and the viewer's own list of keys (“?” opens the app's
    // sheet instead)
    expect(actionNames.filter((name) => !passedOnActionNames.includes(name))).toEqual([
      "toggleMute",
      "showKeyboardShortcuts",
    ]);
  });
});

function getSentMessageTypes(frameStandIn: FrameStandIn) {
  return getSentMessages(frameStandIn).map(({ type }) => type);
}

function getSentMessages(frameStandIn: FrameStandIn) {
  return frameStandIn.postMessage.mock.calls.map(([message]) => message);
}

function getLoadMessages(frameStandIn: FrameStandIn) {
  return getSentMessages(frameStandIn).filter(
    (message): message is LoadEmbeddedViewerMessage => message.type === "load",
  );
}

function getSentImageRefJPEGs(frameStandIn: FrameStandIn) {
  return getSentMessages(frameStandIn).filter(({ type }) => type === "imageRefJPEG");
}

/** The view the frame reports at a position of the montage, following along. */
function createViewerViewState(positionSeconds: number): ViewerViewState {
  return {
    positionSeconds,
    isFollowing: true,
    topLine: null,
    currentSessionTranscriptEntryIndex: null,
    searchText: "",
    visibleTimelineRange: null,
  };
}

function getSessionTimeAt(sessionPreview: SessionPreview, positionSeconds: number) {
  return getPlainDateTimeMsAtMontageMs(sessionPreview.montagePreview, positionSeconds * 1000)!;
}

/** Opens the room with the session of the designs and a frame that has said `ready`. */
async function openRoomWithFrame(
  at = ROOM,
  calls: Partial<Platform> = {},
  sessionView: SessionView = PREVIEW_VIEW,
  options: Parameters<typeof openApp>[3] = {},
) {
  const app = await openApp(
    at,
    PROJECT,
    { getSession: async () => sessionView, ...SESSION_PREVIEW_STAND_INS, ...calls },
    options,
  );
  const frameStandIn = putFrameStandIn();
  await sayFromFrame(frameStandIn, { type: "ready" });
  return { ...app, frameStandIn };
}

/** Puts a stand-in in the place of the frame's window, as happy-dom loads no page into it. */
function putFrameStandIn(): FrameStandIn {
  const frameStandIn: FrameStandIn = { postMessage: vi.fn(), location: { reload: vi.fn() } };
  Object.defineProperty(getFrame(), "contentWindow", { value: frameStandIn, configurable: true });
  return frameStandIn;
}

function getFrame() {
  return document.querySelector<HTMLIFrameElement>("main iframe")!;
}

/** Lets the frame say something to the room, as its page would with `postMessage`. */
async function sayFromFrame(frameStandIn: FrameStandIn, message: EmbeddedViewerToRoomMessage): Promise<void> {
  await act(async () => {
    window.dispatchEvent(
      new MessageEvent("message", {
        data: message,
        origin: location.origin,
        source: frameStandIn as unknown as MessageEventSource,
      }),
    );
    await settle();
  });
}

function getGapSwitch() {
  return getLead().querySelector<HTMLInputElement>('input[role="switch"]')!;
}

function getLead() {
  return document.querySelector("main header")!;
}

function getLeadLinks() {
  return [...getLead().querySelectorAll("a")].map((link) => link.textContent);
}
function getHeadings() {
  return [...document.querySelectorAll("main h2")].map((heading) => heading.textContent);
}

/** Lets the pictures be drawn without a canvas; what `fetch` answers is up to the test. */
function putDrawingStandIns(): void {
  vi.stubGlobal("createImageBitmap", async () => ({ width: 400, height: 300, close: () => {} }));
  vi.stubGlobal("OffscreenCanvas", StandInOffscreenCanvas);
}
