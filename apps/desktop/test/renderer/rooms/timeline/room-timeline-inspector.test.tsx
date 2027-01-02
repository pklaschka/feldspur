// @vitest-environment happy-dom
/**
 * Room “Zeitachse”, the sidebar of the selected file (`apps/desktop/src/renderer/rooms/timeline/fileInspector/FileInspector.tsx`):
 * where the file is placed and why, its time evidence with a switch per line, and the original file.
 */
import { i18n } from "@lingui/core";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { SessionView, SourceView } from "../../../../src/shared/api/index.ts";
import { PROJECT, SESSION_ID, SESSION_VIEW } from "../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import {
  VIEW_WITH_EVIDENCE,
  VIEW_WITH_LONG_RECORDING,
} from "../../../../src/renderer/gallery/timeline/timeline-inspector.tsx";
import { formatDurationWithUnit } from "../../../../src/renderer/i18n/format.ts";
import { playback } from "../../../../src/renderer/platform/playback.ts";
import { resetRoomStores } from "../../../../src/renderer/platform/roomStore.ts";
import { acceptsTimeEvidence } from "../../../../src/renderer/model/fileTasks.ts";
import { createTimeEvidenceInput } from "../../../../src/renderer/rooms/timeline/model/createTimeEvidenceInput.ts";
import {
  formatGainDb,
  getVolumeSettingWith,
} from "../../../../src/renderer/rooms/timeline/playback/volume/volumeSetting.ts";
import { getTranscriptionOpenTarget } from "../../../../src/renderer/rooms/timeline/model/open.ts";
import { click, closeApps, fire, getToasts, openApp, press, settleAfter, type } from "../../shell/shell-app.tsx";
import { standInForPlayersAndWebAudio } from "../../../stand-in-players.ts";
import { findBasisFile, getEvidenceInListOrder } from "../../../../src/renderer/model/placementEvidence.ts";
import { findMediaMsAtPlayhead } from "../../../../src/renderer/model/placement.ts";

const ROOM = `/session/${SESSION_ID}/timeline`;

// happy-dom cannot run pdf.js: the first scan page of a PDF scan in the sidebar fails to draw and says so in its place.
vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: {},
  getDocument: () => ({ promise: Promise.reject(new TypeError("no pdf.js in tests")) }),
}));

const VIDEO = VIEW_WITH_EVIDENCE.sources.find((source) => source.id === "v2")!;
const [METADATA, SPOKEN] = VIDEO.evidence as [SourceView["evidence"][number], SourceView["evidence"][number]];

describe("what the sidebar says about a file", () => {
  it("lists the evidence the place rests on first and leaves the others where they are, switched off or not", () => {
    // Given: switched-off evidence before switched-on evidence, the chosen one last
    const enabled = { ...SPOKEN, id: "enabled", enabled: true };

    // When: they are put in the order of the list
    const evidence = getEvidenceInListOrder([SPOKEN, enabled, METADATA]);

    // Then: only the chosen one moved, so a line does not jump away when its switch is pressed
    expect(evidence.map((item) => item.id)).toEqual([METADATA.id, SPOKEN.id, "enabled"]);
  });

  it("finds the recording a follow-up recording hangs on", () => {
    // Given: a recording that continues the first video
    const followUp: SourceView = { ...VIDEO, placementBasisKind: "follows", continuesSourceId: "v1" };

    // Then: it hangs on that video; a recording with its own time hangs on none
    expect(findBasisFile(followUp, SESSION_VIEW.sources)?.id).toBe("v1");
    expect(findBasisFile(VIDEO, SESSION_VIEW.sources)).toBeNull();
  });
});

describe("lengths in the sidebar", () => {
  afterEach(() => {
    closeApps();
    resetRoomStores();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each`
    durationMs   | text
    ${782_000}   | ${"13:02 Min."}
    ${3_599_400} | ${"59:59 Min."}
    ${4_744_000} | ${"1:19:04 Std."}
  `("writes $durationMs ms as $text", ({ durationMs, text }) => {
    expect(formatDurationWithUnit(durationMs, i18n)).toBe(text);
  });

  it("names a recording over an hour long in hours", async () => {
    // When: the sidebar opens for a video that runs 1:19:04
    await openApp(`${ROOM}?source=v2`, PROJECT, { getSession: async () => VIEW_WITH_LONG_RECORDING });

    // Then: the length under its name is in hours
    expect(document.querySelector("aside p")!.textContent).toBe("Kamera Stativ · 1:19:04 Std.");
  });
});

describe("what the sidebar hands on", () => {
  it("opens a recording for transcribing under the playhead, or at its start when the playhead lies elsewhere", () => {
    // Given: the playhead 12 s into the video, then before it
    const start = VIDEO.startPlainDateTimeMs!;

    // Then: the point is 12 s in; outside the recording it is the start
    expect(findMediaMsAtPlayhead(VIDEO, start + 12_000)).toBe(12_000);
    expect(findMediaMsAtPlayhead(VIDEO, start - 1)).toBeNull();
    expect(findMediaMsAtPlayhead(VIDEO, null)).toBeNull();
    expect(getTranscriptionOpenTarget(VIDEO, start + 12_000)).toEqual({
      room: "transcription",
      search: { source: "v2", at: 12_000 },
    });
  });

  it("enters a time said in a recording at its point, and a time read off a photo for the photo alone", () => {
    // Given: a recording and a photo
    const photo: SourceView = { ...VIDEO, id: "p1", sourceKind: "photo", durationMs: null };

    // When: a time is entered for each
    const spoken = createTimeEvidenceInput(VIDEO, 12_000, " 10:35:20 ", "exact");
    const read = createTimeEvidenceInput(photo, 0, "10:35", "approx");

    // Then: the recording gets an announced time at the point; the photo a time by hand that moves no device clock
    expect(spoken).toMatchObject({
      sourceId: "v2",
      evidenceKind: "spoken",
      plainTimeString: "10:35:20",
      precision: "exact",
    });
    expect(spoken.atMediaPosition).not.toBe("");
    expect(read).toMatchObject({ evidenceKind: "manual", atMediaPosition: "", origin: "read", syncDevice: false });
  });

  it("takes no time for a diary page or a further image of a page", () => {
    expect(acceptsTimeEvidence(VIDEO)).toBe(true);
    expect(acceptsTimeEvidence({ sourceKind: "diary", mainImageId: null })).toBe(false);
    expect(acceptsTimeEvidence({ sourceKind: "photo", mainImageId: "t1" })).toBe(false);
  });

  it("changes one part of the volume volumeSetting and writes a gain with its sign", () => {
    // Given: the automatic volumeSetting
    const volumeSetting = { volumeMode: "auto", volumeManualGainDb: 0, isVolumeCompressed: false } as const;

    // Then: a change keeps the other parts; gains carry their sign
    expect(getVolumeSettingWith(volumeSetting, { isVolumeCompressed: true })).toEqual({
      volumeMode: "auto",
      volumeManualGainDb: 0,
      isVolumeCompressed: true,
    });
    expect(formatGainDb(4.5, "de")).toBe("+4,5 dB");
    expect(formatGainDb(0, "de")).toBe("0 dB");
  });
});

describe("the sidebar of the selected file", () => {
  afterEach(() => {
    closeApps();
    resetRoomStores();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const getInspector = () => document.querySelector('aside[aria-label="Ausgewählte Datei"]');
  const getSwitches = () => [...getInspector()!.querySelectorAll<HTMLInputElement>('li input[role="switch"]')];
  const getSession = async () => VIEW_WITH_EVIDENCE;
  const getButton = (text: string) =>
    [...getInspector()!.querySelectorAll("button")].find((button) => button.textContent === text);
  const getMenuItem = (text: string) =>
    [...document.querySelectorAll('[role="menuitem"]')].find((item) => item.textContent === text);

  it("stays away while no file is selected", async () => {
    // When: the room opens without a selected file
    await openApp(ROOM, PROJECT, { getSession });

    // Then: there is no sidebar
    expect(getInspector()).toBeNull();
  });

  it("names the file, where it lies, why, and what its evidence states", async () => {
    // When: the address selects the second video
    await openApp(`${ROOM}?source=v2`, PROJECT, { getSession });

    // Then: the sidebar names it and says where it is placed, why, and what each piece of evidence states
    const inspector = getInspector()!;
    expect(inspector.querySelector("h2")!.textContent).toBe(VIDEO.fileName);
    expect(inspector.textContent).toContain("Kamera Stativ ·");
    expect(inspector.textContent).toContain("sicher · ± 1\u00a0s");
    expect(inspector.textContent).toContain("Die Uhrzeit steht in den Metadaten der Datei.");
    const lines = [...inspector.querySelectorAll("li")].map((line) => line.textContent);
    expect(lines[0]).toContain("Metadaten");
    expect(lines[0]).toContain("es geht 2:47 vor");
    expect(lines[0]).toContain("gilt");
    expect(lines[1]).toContain("Angesagte Uhrzeit");
    expect(lines[1]).toContain("aus");
    expect(getSwitches().map((input) => input.checked)).toEqual([true, false]);
  });

  it("says what the evidence states for a recording whose place rests on the one it continues", async () => {
    // Given: the second video continues the first, so its evidence is not compared with its place
    const sessionView: SessionView = {
      ...VIEW_WITH_EVIDENCE,
      sources: VIEW_WITH_EVIDENCE.sources.map((source) =>
        source.id === VIDEO.id
          ? {
              ...source,
              continuesSourceId: "v1",
              placementBasisKind: "follows",
              evidence: source.evidence.map((evidence) => ({ ...evidence, chosen: false, compare: null })),
            }
          : source,
      ),
    };

    // When
    await openApp(`${ROOM}?source=v2`, PROJECT, { getSession: async () => sessionView });

    // Then: its metadata still name the time the camera showed and how far its clock is off
    expect(getInspector()!.querySelector("li")!.textContent).toMatch(/Gerät sagt \d\d:\d\d:\d\d, es geht 2:47 vor/);
  });

  it("switches a piece of evidence on, and says so when that fails", async () => {
    // Given: the first change is stored, the second fails
    const setEvidenceEnabled = vi
      .fn()
      .mockResolvedValueOnce(VIEW_WITH_EVIDENCE)
      .mockRejectedValueOnce(new Error("not stored"));
    await openApp(`${ROOM}?source=v2`, PROJECT, { getSession, setEvidenceEnabled });

    // When: the announced time is switched on
    await click(getSwitches()[1]);

    // Then: the room asks to store that
    expect(setEvidenceEnabled).toHaveBeenCalledExactlyOnceWith(SPOKEN.id, true);

    // When: the next change fails
    await click(getSwitches()[0]);

    // Then: it asked, and a message says the change failed
    expect(setEvidenceEnabled).toHaveBeenLastCalledWith(METADATA.id, false);
    expect(getToasts().length).toBeGreaterThan(0);
  });

  it("says how the original stands and closes with its button, which unselects the file", async () => {
    // Given: the sidebar of the second video, with a further parameter in the address
    const { history } = await openApp(`${ROOM}?source=v2&episode=1`, PROJECT, { getSession });
    expect(getInspector()!.querySelector("details:last-of-type summary")!.textContent).toContain(
      "Original unverändert",
    );

    // When: its closing button is pressed
    await click(getInspector()!.querySelector('button[aria-label="Seitenleiste schließen"]'));

    // Then: the sidebar is gone, the file unselected, the rest of the address kept
    expect(getInspector()).toBeNull();
    expect(history.location.search).not.toContain("source");
    expect(history.location.search).toContain("episode=1");
    // And: the focus is back on the video's item on the axis, not lost with the button
    expect(document.activeElement?.getAttribute("data-item-id")).toBe("v2");
  });

  it.each`
    placementStatus | badge
    ${"ok"}         | ${"sicher · ± 1\u00a0s"}
    ${"check"}      | ${"Lage unsicher · ± 1\u00a0s"}
  `(
    "rates a place with status $placementStatus as “$badge”, as the main process does",
    async ({ placementStatus, badge }) => {
      // Given: the main process rates the second video's place
      const sessionView: SessionView = {
        ...VIEW_WITH_EVIDENCE,
        sources: VIEW_WITH_EVIDENCE.sources.map((source) =>
          source.id === VIDEO.id ? { ...source, placementStatus } : source,
        ),
      };

      // When
      await openApp(`${ROOM}?source=v2`, PROJECT, { getSession: async () => sessionView });

      // Then
      expect(getInspector()!.textContent).toContain(badge);
    },
  );

  it("says that a context file belongs to the whole day, and rates no place for it", async () => {
    // When: the address selects the diary kept as context
    await openApp(`${ROOM}?source=t2`, PROJECT, { getSession });

    // Then
    const inspector = getInspector()!;
    expect(inspector.textContent).toContain(
      "Kontext: Die Datei gilt für den ganzen Tag und steht ohne Uhrzeit vor der Zeitachse.",
    );
    expect(inspector.textContent).not.toContain("sicher");
    expect(inspector.textContent).not.toContain("Noch ohne Uhrzeit");
  });

  it("closes with Esc and puts the focus back on the file's item on the axis, but leaves Esc to a dialog on top", async () => {
    // Given: the sidebar of the second video, a dialog on top (the test's DOM knows no popovers)
    const { history } = await openApp(`${ROOM}?source=v2`, PROJECT, { getSession });
    const dialog = document.body.appendChild(document.createElement("dialog"));
    await settleAfter(() => dialog.show());

    // When: Esc is pressed
    await press({ key: "Escape", code: "Escape" });
    // Then: the sidebar stays, the dialog had the key
    expect(getInspector()).not.toBeNull();

    // When: the dialog is gone and Esc is pressed again
    await settleAfter(() => dialog.remove());
    await press({ key: "Escape", code: "Escape" });
    // Then: the sidebar is gone, the file unselected, and the focus is on the video's item on the axis
    expect(getInspector()).toBeNull();
    expect(history.location.search).not.toContain("source");
    expect(document.activeElement?.getAttribute("data-item-id")).toBe("v2");
  });

  it("says that a file without evidence has none", async () => {
    // When: the first video of the fixture carries no evidence
    await openApp(`${ROOM}?source=v1`, PROJECT, { getSession });

    // Then: the list says so
    expect(getInspector()!.textContent).toContain("Für diese Datei nennt nichts eine Uhrzeit.");
  });

  it("says that a diary page lies by its diary entries, not that nothing names a time", async () => {
    // When: the address selects a diary page, which has no evidence of its own
    await openApp(`${ROOM}?source=t1`, PROJECT, { getSession });

    // Then: the list says where its place comes from
    expect(getInspector()!.textContent).toContain("Eine Tagebuchseite liegt nach den Uhrzeiten ihrer Einträge.");
  });

  it("opens a recording in “Transkription” with “Mitschreiben” and leads to the file in “Material”", async () => {
    // Given: the sidebar of the second video, the playhead 12 s into it; “Transkription” will play it and route its
    // sound
    standInForPlayersAndWebAudio();
    const { history } = await openApp(`${ROOM}?source=v2`, PROJECT, { getSession });
    await settleAfter(() => playback.tick(VIDEO.startPlainDateTimeMs! + 12_000));

    // When: “Mitschreiben” is pressed
    await click(getButton("Mitschreiben"));

    // Then: the recording opens in “Transkription” at that point
    expect(history.location.pathname).toBe(`/session/${SESSION_ID}/transcription`);
    expect(history.location.search).toContain("source=v2");
    expect(history.location.search).toContain("at=12000");
  });

  it("opens a new work note in “Transkription” at the playhead with “Notiz”", async () => {
    // Given: the sidebar of the second video, the playhead 12 s into it; “Transkription” will load it and route its
    // sound
    standInForPlayersAndWebAudio();
    const { history } = await openApp(`${ROOM}?source=v2`, PROJECT, { getSession });
    await settleAfter(() => playback.tick(VIDEO.startPlainDateTimeMs! + 12_000));

    // When: “Notiz” is pressed
    await click(getButton("Notiz"));

    // Then: the recording opens in “Transkription” at that point, with the fields of a new note that starts there
    expect(history.location.pathname).toBe(`/session/${SESSION_ID}/transcription`);
    expect(history.location.search).toContain("source=v2");
    expect(history.location.search).toContain("at=12000");
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Text der Notiz");
    expect(document.querySelector('button[aria-label="Zeitspanne entfernen"]')).not.toBeNull();
  });

  it("takes the file out of the session from “⋯”, after which the sidebar is gone", async () => {
    // Given: taking out answers with the session without the video
    const without = {
      ...VIEW_WITH_EVIDENCE,
      sources: VIEW_WITH_EVIDENCE.sources.filter((source) => source.id !== "v2"),
    };
    const removeSource = vi.fn().mockResolvedValue(without);
    const { history } = await openApp(`${ROOM}?source=v2`, PROJECT, { getSession, removeSource });

    // When: “Aus dem Einsatz nehmen” is chosen in the menu
    await click(getInspector()!.querySelector(`button[aria-label="Mehr zu ${VIDEO.label}"]`));
    await click(getMenuItem("Aus dem Einsatz nehmen"));

    // Then: the room asks to take it out, and no sidebar stays for a file that is gone
    expect(removeSource).toHaveBeenCalledExactlyOnceWith("v2");
    expect(getInspector()).toBeNull();

    // And: the address no longer selects it, and the focus is on another item on the axis, not at the page's start
    expect(history.location.search).not.toContain("source=");
    expect(document.activeElement!.getAttribute("data-item-id")).toMatch(/.+/);
    expect(document.activeElement!.getAttribute("data-item-id")).not.toBe("v2");
  });

  it("offers no “Mitschreiben” for a photo", async () => {
    // Given: a photo of the session
    const photo = SESSION_VIEW.sources.find((source) => source.sourceKind === "photo")!;

    // When: the address selects it
    await openApp(`${ROOM}?source=${photo.id}`, PROJECT, { getSession: async () => SESSION_VIEW });

    // Then: there is no “Mitschreiben”, and no line for the volume
    expect(getButton("Mitschreiben")).toBeUndefined();
    expect(getInspector()!.textContent).not.toContain("Lautstärke im Montagevideo");
  });

  it("enters a time said at the point under the playhead, typed without a colon", async () => {
    // Given: the form is open, the playhead 12 s into the video
    const addTimeEvidence = vi.fn().mockResolvedValue(VIEW_WITH_EVIDENCE);
    await openApp(`${ROOM}?source=v2`, PROJECT, { getSession, addTimeEvidence });
    await settleAfter(() => playback.tick(VIDEO.startPlainDateTimeMs! + 12_000));
    await click(getButton("Uhrzeit eintragen oder Stelle mit Uhrzeit markieren"));
    expect(getInspector()!.textContent).toContain("0:12 Min. nach Beginn der Aufnahme");

    // When: half a time is typed and “Eintragen” pressed
    const input = getInspector()!.querySelector<HTMLInputElement>('form input[inputmode="numeric"]')!;
    await type(input, "1035");
    await type(input, "");
    await click(getButton("Eintragen"));

    // Then: nothing is asked for
    expect(addTimeEvidence).not.toHaveBeenCalled();

    // When: the whole time is typed without a colon and entered
    await type(input, "103520");
    await click(getButton("Eintragen"));

    // Then: the room asks to add the announced time at that point, and the form is closed again
    expect(addTimeEvidence).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        sourceId: "v2",
        evidenceKind: "spoken",
        plainTimeString: "10:35:20",
        precision: "exact",
      }),
    );
    expect(getInspector()!.querySelector("form")).toBeNull();
  });

  it("sets the volume by hand and says what the automatic setting does", async () => {
    // Given: the volume of the video is set to automatic
    const setVolumeSetting = vi.fn().mockResolvedValue(VIEW_WITH_EVIDENCE);
    await openApp(`${ROOM}?source=v2`, PROJECT, { getSession, setVolumeSetting });
    const line = [...getInspector()!.querySelectorAll("summary")].find((summary) =>
      summary.textContent.includes("Lautstärke im Montagevideo"),
    )!;
    expect(line.textContent).toContain("automatisch");
    expect(getInspector()!.textContent).toContain("+4,5 dB");

    // When: “von Hand” is chosen
    await click([...getInspector()!.querySelectorAll("label")].find((label) => label.textContent === "von Hand"));

    // Then: the room asks to store that, with the other parts as they were
    expect(setVolumeSetting).toHaveBeenCalledExactlyOnceWith("v2", {
      volumeMode: "manual",
      volumeManualGainDb: 0,
      isVolumeCompressed: false,
    });
  });

  it("puts the focus into the time field when the form opens, and back on the link when it closes", async () => {
    // Given: the sidebar of the second video
    const addTimeEvidence = vi.fn().mockResolvedValue(VIEW_WITH_EVIDENCE);
    await openApp(`${ROOM}?source=v2`, PROJECT, { getSession, addTimeEvidence });
    const getOpener = () => getButton("Uhrzeit eintragen oder Stelle mit Uhrzeit markieren");

    // When: the link is followed
    await click(getOpener());

    // Then: the focus is in the time field, and how exactly the time is known is a group named by its legend
    const input = getInspector()!.querySelector<HTMLInputElement>('form input[inputmode="numeric"]')!;
    expect(document.activeElement).toBe(input);
    expect(getInspector()!.querySelector("form fieldset legend")!.textContent).toBe("Wie genau?");

    // When: “Abbrechen” is pressed, then: the focus is on the link again
    await click(getButton("Abbrechen"));
    expect(document.activeElement).toBe(getOpener());

    // When: a time is entered, then: the form closes and the focus is on the link again
    await click(getOpener());
    await type(getInspector()!.querySelector<HTMLInputElement>('form input[inputmode="numeric"]')!, "103520");
    await click(getButton("Eintragen"));
    expect(addTimeEvidence).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(getOpener());
  });

  it("gives the time up with Esc in the form, which leaves the sidebar open", async () => {
    // Given: the form for a time is open in the sidebar of the second video
    await openApp(`${ROOM}?source=v2`, PROJECT, { getSession });
    const getOpener = () => getButton("Uhrzeit eintragen oder Stelle mit Uhrzeit markieren");
    await click(getOpener());
    const input = getInspector()!.querySelector<HTMLInputElement>('form input[inputmode="numeric"]')!;

    // When: Esc is pressed in the time field
    await fire(input, new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true }));
    // Then: the form is closed, the focus is on the link, and the sidebar stays
    expect(getInspector()!.querySelector("form")).toBeNull();
    expect(document.activeElement).toBe(getOpener());

    // When: the form opens again and Esc is pressed on “Abbrechen”
    await click(getOpener());
    await fire(getButton("Abbrechen")!, new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true }));
    // Then: again only the form is gone
    expect(getInspector()!.querySelector("form")).toBeNull();
  });

  it("enters the time at the point under the playhead when “Eintragen” is pressed", async () => {
    // Given: the form is open while the playhead is 12 s into the video
    const addTimeEvidence = vi.fn().mockResolvedValue(VIEW_WITH_EVIDENCE);
    await openApp(`${ROOM}?source=v2`, PROJECT, { getSession, addTimeEvidence });
    await settleAfter(() => playback.tick(VIDEO.startPlainDateTimeMs! + 12_000));
    await click(getButton("Uhrzeit eintragen oder Stelle mit Uhrzeit markieren"));

    // When: the playhead moves on to 30.4 s
    await settleAfter(() => playback.tick(VIDEO.startPlainDateTimeMs! + 30_400));

    // Then: the sentence names the whole second
    expect(getInspector()!.textContent).toContain("0:30 Min. nach Beginn der Aufnahme");

    // When: the time is entered
    await type(getInspector()!.querySelector<HTMLInputElement>('form input[inputmode="numeric"]')!, "103520");
    await click(getButton("Eintragen"));

    // Then: the time belongs to the exact point under the playhead at that moment
    expect(addTimeEvidence).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ atMediaPosition: "30.400" }));
  });

  it("saves the gain by hand when the key that changed it is released", async () => {
    // Given: the volume of the video is set by hand, at 0 dB
    const manualView = {
      ...VIEW_WITH_EVIDENCE,
      sources: VIEW_WITH_EVIDENCE.sources.map((source) =>
        source.id === "v2"
          ? {
              ...source,
              volume: {
                ...source.volume!,
                volumeSetting: { ...source.volume!.volumeSetting, volumeMode: "manual" as const },
              },
            }
          : source,
      ),
    };
    const setVolumeSetting = vi.fn().mockResolvedValue(manualView);
    await openApp(`${ROOM}?source=v2`, PROJECT, { getSession: async () => manualView, setVolumeSetting });
    const slider = getInspector()!.querySelector<HTMLInputElement>('input[type="range"]')!;

    // When: an arrow key moves the slider to +0.5 dB
    await type(slider, "0.5");

    // Then: nothing is saved while the key is held
    expect(setVolumeSetting).not.toHaveBeenCalled();

    // When: the key is released
    await fire(slider, new KeyboardEvent("keyup", { key: "ArrowRight", bubbles: true }));

    // Then: the room asks to store the new gain, with the other parts as they were
    expect(setVolumeSetting).toHaveBeenCalledExactlyOnceWith("v2", {
      volumeMode: "manual",
      volumeManualGainDb: 0.5,
      isVolumeCompressed: false,
    });
  });

  it("leaves the focus on the axis when an item there opens the sidebar", async () => {
    // Given: the room without a selected file, the focus on the second video's item
    await openApp(ROOM, PROJECT, { getSession });
    const item = document.querySelector<HTMLElement>('[data-item-id="v2"]')!;
    await settleAfter(() => item.focus());

    // When: the item is selected
    await click(item);

    // Then: the sidebar is there, and the focus stays on the item
    expect(getInspector()).not.toBeNull();
    expect(document.activeElement).toBe(item);
  });

  it.each`
    control
    ${"button"}
    ${"switch"}
    ${"text field"}
  `("leaves the space bar to a focused $control in the sidebar and plays nothing", async ({ control }) => {
    // Given: the sidebar of the second video, with the form for a time open so it has a text field
    await openApp(`${ROOM}?source=v2`, PROJECT, { getSession });
    await click(getButton("Uhrzeit eintragen oder Stelle mit Uhrzeit markieren"));
    const element = {
      button: getButton("Mitschreiben"),
      switch: getSwitches()[0],
      "text field": getInspector()!.querySelector<HTMLInputElement>('input[inputmode="numeric"]'),
    }[control as string]!;
    element.focus();

    // When: the space bar goes down on it, as the browser sends it, bubbling up to the window
    await settleAfter(() =>
      element.dispatchEvent(new KeyboardEvent("keydown", { key: " ", code: "Space", bubbles: true })),
    );

    // Then: nothing plays
    expect(playback.get().playing).toBe(false);
  });
});
