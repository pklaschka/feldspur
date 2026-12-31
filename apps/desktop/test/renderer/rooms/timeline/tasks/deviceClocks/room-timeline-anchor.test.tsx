// @vitest-environment happy-dom
/**
 * Room “Zeitachse”, setting an anchor by hand (`apps/desktop/src/renderer/rooms/timeline`): which files and
 * recordings the two panes offer, what follows from two points, and the flow in the task panel.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { SessionView } from "../../../../../../src/shared/api/index.ts";
import { PROJECT, SESSION_ID, SESSION_VIEW } from "../../../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { getSessionPlainDateTimeMs } from "../../../../../../src/renderer/gallery/fixtures/material-fixture.ts";
import { addDays } from "@feldspur/core/time";
import { toMediaPosition } from "../../../../../../src/shared/duration-digits.ts";
import { playback, resetRoomStores } from "../../../../../../src/renderer/platform/index.ts";
import {
  findDeviceClockFiles,
  findLikelyReferencePoint,
  findReferenceRecordings,
  getAnchorOffsetMs,
  getAnchorOffsetMsFromObservedTime,
  toAnchorInput,
  createObservedTimeEvidenceInput,
} from "../../../../../../src/renderer/rooms/timeline/tasks/deviceClocks/anchorPoints.ts";
import { click, closeApps, getToasts, openApp, press, settleAfter, type } from "../../../../shell/shell-app.tsx";
import { standInForPlayersAndWebAudio } from "../../../../../stand-in-players.ts";

const ROOM = `/session/${SESSION_ID}/timeline`;
const PHOTO = getSource("f9");
const TRIPOD_VIDEO = getSource("v1");
const RECORDER_AUDIO = getSource("a1");

/** The session after an anchor tied the camera's photo to the tripod's video. */
const AFTER_ANCHOR: SessionView = {
  ...SESSION_VIEW,
  devices: SESSION_VIEW.devices.map((device) =>
    device.id === "camera" ? { ...device, offsetMs: 694_000, offsetBasis: "anchor" } : device,
  ),
  allDevices: SESSION_VIEW.allDevices.map((device) =>
    device.id === "camera" ? { ...device, offsetMs: 694_000, offsetBasis: "anchor" } : device,
  ),
  anchors: [
    ...SESSION_VIEW.anchors,
    {
      ...SESSION_VIEW.anchors[0]!,
      id: "by-hand",
      kind: "manual",
      a: { sourceId: "v1", atMediaMs: 0 },
      b: { sourceId: "f9", atMediaMs: 0 },
    },
  ],
};

describe("points of an anchor set by hand", () => {
  it("offers the device's files that lie on the axis, in the order of the axis", () => {
    expect(findDeviceClockFiles(SESSION_VIEW, "camera").map((source) => source.label)).toEqual([
      "F-009",
      "F-010",
      "F-011",
      "F-012",
      "F-013",
      "F-015",
      "F-016",
      "F-017",
    ]);
  });

  it("offers only recordings of other devices whose clock is known", () => {
    // The phone's clock is not synced; the tripod's is, the recorder is the reference.
    expect(findReferenceRecordings(SESSION_VIEW, "camera").map((source) => source.label)).toEqual([
      "A-01",
      "V-01",
      "V-02",
      "V-04",
      "V-05",
      "A-02",
    ]);
    expect(findReferenceRecordings(SESSION_VIEW, "tripod").map((source) => source.label)).toEqual(["A-01", "A-02"]);
  });

  it("starts the search in the recording that ran when the device's clock says the photo was taken", () => {
    // When
    const referencePoint = findLikelyReferencePoint({ source: PHOTO, atMediaMs: 0 }, [TRIPOD_VIDEO, RECORDER_AUDIO]);

    // Then: 10:19:44 on the camera is 11:34 into the video that started at 10:08:10
    expect(referencePoint).toEqual({ source: TRIPOD_VIDEO, atMediaMs: 694_000 });
    expect(findLikelyReferencePoint({ source: PHOTO, atMediaMs: 0 }, [])).toBeNull();
  });

  it.each`
    atMediaMs  | anchorOffsetMs
    ${694_000} | ${0}
    ${0}       | ${694_000}
    ${757_000} | ${-63_000}
  `("reads an offset of $anchorOffsetMs ms from the moment $atMediaMs ms into the video", (example) => {
    const referencePoint = { source: TRIPOD_VIDEO, atMediaMs: example.atMediaMs };
    expect(getAnchorOffsetMs({ source: PHOTO, atMediaMs: 0 }, referencePoint)).toBe(example.anchorOffsetMs);
  });

  it("takes the correction of a clock that is already synced out of what the clock showed", () => {
    // Given: the tripod's video lies 2:47 earlier than its clock said
    const deviceClockPoint = { source: TRIPOD_VIDEO, atMediaMs: 0 };
    const referencePoint = {
      source: RECORDER_AUDIO,
      atMediaMs: TRIPOD_VIDEO.startPlainDateTimeMs! - RECORDER_AUDIO.startPlainDateTimeMs!,
    };

    // Then: the same moment gives the offset the clock already has
    expect(getAnchorOffsetMs(deviceClockPoint, referencePoint)).toBe(167_000);
  });

  it("hands points to the main process as seconds with a decimal point, the known recording first", () => {
    expect(toMediaPosition(320_000)).toBe("320.000");
    expect(toMediaPosition(40)).toBe("0.040");
    expect(
      toAnchorInput(
        { source: PHOTO, atMediaMs: 0 },
        { source: TRIPOD_VIDEO, atMediaMs: 757_040 },
        "fiveSeconds",
        " Kiste ",
      ),
    ).toEqual({
      aSourceId: "v1",
      aAtMediaPosition: "757.040",
      bSourceId: "f9",
      bAtMediaPosition: "0.000",
      precision: "exact",
      uncertaintyMs: 5000,
      note: " Kiste ",
    });
  });

  it("measures the device's clock against a time that is read at the point, on the closest day", () => {
    // Given: the camera's clock says 10:19:44 for the photo
    const deviceClockPoint = { source: PHOTO, atMediaMs: 0 };

    // Then: a clock in the picture that shows 10:20:47 means the camera runs 1:03 behind
    expect(getAnchorOffsetMsFromObservedTime(deviceClockPoint, SESSION_VIEW, "10:20:47")).toBe(-63_000);
    expect(getAnchorOffsetMsFromObservedTime(deviceClockPoint, SESSION_VIEW, "10:19")).toBe(44_000);
    // And: a time just before midnight is the evening before, not thirteen hours later
    expect(
      getAnchorOffsetMsFromObservedTime(
        {
          source: {
            ...PHOTO,
            correctionMs: 0,
            startPlainDateTimeMs: PHOTO.startPlainDateTimeMs! - 10 * 3_600_000 - 15 * 60_000,
            deviceClockStartPlainDateTimeMs: PHOTO.startPlainDateTimeMs! - 10 * 3_600_000 - 15 * 60_000,
          },
          atMediaMs: 0,
        },
        SESSION_VIEW,
        "23:59:44",
      ),
    ).toBe(5 * 60_000);
  });

  it("measures whole days too when the device's clock is days off, on the day where the photo lies", () => {
    // Given: the camera's clock showed 10:19:44 two days before the session, but the photo lies on the session's day
    const deviceClockPoint = {
      source: { ...PHOTO, deviceClockStartPlainDateTimeMs: addDays(PHOTO.deviceClockStartPlainDateTimeMs!, -2) },
      atMediaMs: 0,
    };

    // Then: a clock in the picture that shows 10:20:47 means the camera runs two days and 1:03 behind
    const observedPlainDateTimeMs = PHOTO.deviceClockStartPlainDateTimeMs! + 63_000;
    expect(getAnchorOffsetMsFromObservedTime(deviceClockPoint, SESSION_VIEW, "10:20:47")).toBe(
      addDays(PHOTO.deviceClockStartPlainDateTimeMs!, -2) - observedPlainDateTimeMs,
    );
  });

  it("measures a file without a place against the span of the session's recordings, as the main process does", () => {
    // Given: the session's video runs from 22:00 past midnight; the camera's clock showed 00:29:00 for a photo
    // without a place
    const nightVideo = {
      ...TRIPOD_VIDEO,
      startPlainDateTimeMs: getSessionPlainDateTimeMs(22, 0),
      endPlainDateTimeMs: addDays(getSessionPlainDateTimeMs(0, 40), 1),
    };
    const deviceClockPlainDateTimeMs = addDays(getSessionPlainDateTimeMs(0, 29), 1);
    const deviceClockPoint = {
      source: { ...PHOTO, startPlainDateTimeMs: null, deviceClockStartPlainDateTimeMs: deviceClockPlainDateTimeMs },
      atMediaMs: 0,
    };

    // When: the photo shows a clock at 00:30
    const anchorOffsetMs = getAnchorOffsetMsFromObservedTime(
      deviceClockPoint,
      { ...SESSION_VIEW, sources: [nightVideo, deviceClockPoint.source] },
      "00:30",
    );

    // Then: it is the night after the session's day, where the video runs, so the camera runs a minute behind
    expect(anchorOffsetMs).toBe(-60_000);
  });

  it.each`
    observedPlainTimeString | why
    ${""}                   | ${"nothing typed yet"}
    ${"10"}                 | ${"only the hours"}
    ${"10:"}                | ${"the minutes still to come"}
    ${"10:2"}               | ${"half the minutes"}
    ${"10:20:4"}            | ${"half the seconds"}
    ${"25:00"}              | ${"no hour of a day"}
    ${"10:60"}              | ${"no minute of an hour"}
  `("says nothing about the clock for “$observedPlainTimeString” ($why)", ({ observedPlainTimeString }) => {
    expect(
      getAnchorOffsetMsFromObservedTime({ source: PHOTO, atMediaMs: 0 }, SESSION_VIEW, observedPlainTimeString),
    ).toBeNull();
  });

  it.each`
    file       | chosenObservedTimeSense | expectedEvidenceKind | case
    ${"photo"} | ${"heard"}              | ${"manual"}          | ${"a photo shows the time, whatever was chosen"}
    ${"video"} | ${"seen"}               | ${"manual"}          | ${"a clock in the picture of a video"}
    ${"video"} | ${"heard"}              | ${"spoken"}          | ${"a time said in a video"}
    ${"audio"} | ${"seen"}               | ${"spoken"}          | ${"a sound recording says the time, whatever was chosen"}
  `(
    "hands the main process a time of kind $expectedEvidenceKind for $case",
    ({ file, chosenObservedTimeSense, expectedEvidenceKind }) => {
      // Given
      const source = { photo: PHOTO, video: TRIPOD_VIDEO, audio: RECORDER_AUDIO }[file as "photo" | "video" | "audio"];
      const atMediaMs = file === "photo" ? 0 : 12_500;

      // When
      const timeEvidenceInput = createObservedTimeEvidenceInput(
        { source, atMediaMs },
        chosenObservedTimeSense,
        "10:08",
        "approx",
        "Turmuhr",
      );

      // Then: a time seen is read off a clock and sets the device's clock; a time heard is said at the point
      const typedTime = {
        sourceId: source.id,
        plainTimeString: "10:08",
        atMediaPosition: file === "photo" ? "" : "12.500",
        precision: "approx",
        note: "Turmuhr",
      };
      expect(timeEvidenceInput).toEqual(
        expectedEvidenceKind === "manual"
          ? { ...typedTime, evidenceKind: "manual", origin: "read", syncDevice: true }
          : { ...typedTime, evidenceKind: "spoken" },
      );
    },
  );
});

describe("“Anker setzen” in the task panel", () => {
  afterEach(() => {
    closeApps();
    resetRoomStores();
  });

  const getRoom = () => document.querySelector("main")!;
  const getTaskPanel = () => getRoom().querySelector('section[aria-label="Arbeitsbereich"]')!;
  const getClockRow = (deviceLabel: string) =>
    [...getRoom().querySelectorAll("tbody tr")].find((row) => row.textContent.includes(deviceLabel))!;
  // The buttons in sight in a row, not the entries of its menu.
  const getButton = (within: Element, text: string) =>
    [...within.querySelectorAll('button:not([role^="menuitem"])')].find((button) => button.textContent === text);
  const getSourceChoice = (text: string) =>
    [...getTaskPanel().querySelectorAll("label")].find((label) => label.textContent === text)!.querySelector("input");
  const getObservedTimeField = () => getTaskPanel().querySelector<HTMLInputElement>('input[inputmode="numeric"]')!;
  const openAnchorFlow = async (calls: Parameters<typeof openApp>[2] = {}) => {
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW, ...calls });
    await click(getButton(getClockRow("Fotos Gehege"), "Anker setzen"));
  };

  it("says what the device's clock showed for a photo that lies by a time typed by hand, not that time", async () => {
    // Given: the photo lies at 10:30, typed by hand, while the camera's clock showed 10:19:44 for it
    const sessionView: SessionView = {
      ...SESSION_VIEW,
      sources: SESSION_VIEW.sources.map((source) =>
        source.id === PHOTO.id
          ? {
              ...source,
              placementBasisKind: "manual",
              placementClock: "reference",
              startPlainDateTimeMs: getSessionPlainDateTimeMs(10, 30),
              endPlainDateTimeMs: getSessionPlainDateTimeMs(10, 30),
            }
          : source,
      ),
    };

    // When
    await openAnchorFlow({ getSession: async () => sessionView });

    // Then
    expect(getTaskPanel().textContent).toContain("Das Foto sagt10:19:44");
  });

  it("offers the anchor next to “Uhr stimmt” for a clock without a sync", async () => {
    // When
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW });

    // Then
    const row = getClockRow("Fotos Gehege");
    expect(getButton(row, "Anker setzen")).toBeDefined();
    expect(getButton(row, "Uhr stimmt")).toBeDefined();
    expect(getButton(getClockRow("Handy Testperson A"), "Anker setzen")).toBeUndefined();
  });

  it("makes the anchor the way on once the search found nothing for a device", async () => {
    // Given: all audio tracks were compared, no suggestion for the phone
    const sessionView: SessionView = {
      ...SESSION_VIEW,
      sources: SESSION_VIEW.sources.map((source) => ({
        ...source,
        hasAudioAnalysis: source.sourceKind === "audio" || source.sourceKind === "video",
      })),
      proposals: [],
    };

    // When
    await openApp(ROOM, PROJECT, { getSession: async () => sessionView });

    // Then
    const row = getClockRow("Handy Testperson A");
    expect(row.getAttribute("aria-current")).toBe("true");
    expect(getButton(row, "Anker setzen")).toBeDefined();
    expect(getButton(row, "Uhr stimmt")).toBeUndefined();
  });

  it("shows the two points side by side in the place of the task, with the title in focus", async () => {
    // When
    await openAnchorFlow();

    // Then
    const taskPanel = getTaskPanel();
    const headings = [...taskPanel.querySelectorAll("h2, h3")].map((heading) => heading.textContent);
    expect(headings).toEqual([
      "Anker für Fotos Gehege",
      // the explanation behind “Wie funktioniert das?”
      "So gleichst du die Uhren ab",
      "1Eine Stelle in Fotos Gehege",
      "2Derselbe Moment mit bekannter Uhrzeit",
    ]);
    expect(document.activeElement?.textContent).toBe("Anker für Fotos Gehege");
    expect(taskPanel.querySelector("table")).toBeNull();
    expect(taskPanel.textContent).toContain(
      "Das Foto sagt10:19:44Wähl ein Foto, dessen Moment du in einer Aufnahme wiederfindest.",
    );
    // The recorder ran at that time: the search starts there, where the two clocks agree.
    expect(taskPanel.querySelector("select")!.value).toBe("a1");
    // And: nothing follows before the moment was shown there, and no anchor can be set
    expect(taskPanel.querySelector('[role="status"]')!.textContent).toBe(
      "Zeig erst denselben Moment in Schritt 2. Dann steht hier, wie weit die Uhr abweicht.",
    );
    expect(getButton(taskPanel, "Anker setzen")!.getAttribute("aria-disabled")).toBe("true");
    // And: how exactly the moment is hit is a group of choices named by its legend
    expect(taskPanel.querySelector("fieldset legend")!.textContent).toBe("Wie genau triffst du den Moment?");
  });

  it("says what follows from the two points as they change", async () => {
    // Given
    await openAnchorFlow();

    // When: the same moment is the start of the tripod's video, at 10:08:10
    await type(getTaskPanel().querySelector("select")!, "v1");

    // Then
    const taskPanel = getTaskPanel();
    expect(taskPanel.textContent).toContain("Der Moment war um10:08:10");
    expect(taskPanel.querySelector('[role="status"]')!.textContent).toBe(
      "Fotos Gehege geht 11:34 vor.8 Dateien rücken 11:34 Min. früher.",
    );
  });

  it("says in the same live region how far the clock runs behind as the slider moves the moment", async () => {
    // Given: the search starts in the recorder at the moment the camera's clock names for the photo
    await openAnchorFlow();
    const status = getTaskPanel().querySelector('[role="status"]')!;
    const slider = getTaskPanel().querySelector<HTMLInputElement>('input[type="range"][aria-label="Stelle in A-01"]')!;
    const photoAtMediaMs = PHOTO.deviceClockStartPlainDateTimeMs! - RECORDER_AUDIO.startPlainDateTimeMs!;

    // When: the same moment lies 1:03 later in the recorder
    await type(slider, String(photoAtMediaMs + 63_000));

    // Then
    expect(getTaskPanel().querySelector('[role="status"]')).toBe(status);
    expect(status.textContent).toBe("Fotos Gehege geht 1:03 nach.8 Dateien rücken 1:03 Min. später.");
  });

  it("names no offset below half a second", async () => {
    // Given
    await openAnchorFlow();

    // When: one small step on in the recorder
    await click(getTaskPanel().querySelector('button[aria-label="Ein Stück vor"]'));

    // Then
    expect(getTaskPanel().querySelector('[role="status"]')!.textContent).toBe("Fotos Gehege geht richtig.");
  });

  it("says why no anchor can be set for a device without a file on the axis", async () => {
    // Given: none of the camera's files carries a time of its clock
    const sessionView: SessionView = {
      ...SESSION_VIEW,
      sources: SESSION_VIEW.sources.map((source) =>
        source.deviceId === "camera" ? { ...source, deviceClockStartPlainDateTimeMs: null } : source,
      ),
    };

    // When
    await openAnchorFlow({ getSession: async () => sessionView });

    // Then
    expect(getTaskPanel().textContent).toContain("Ohne eine solche Datei lässt sich kein Anker setzen.");
    expect(getTaskPanel().querySelector('[role="status"]')).toBeNull();
    expect(getButton(getTaskPanel(), "Uhren")).toBeDefined();
  });

  it("lets the anchor rest while no recording has a known time", async () => {
    // Given: no clock is the reference or synced yet
    const addAnchor = vi.fn(async () => AFTER_ANCHOR);
    const sessionView: SessionView = {
      ...SESSION_VIEW,
      devices: SESSION_VIEW.devices.map((device) => ({ ...device, isReference: false, offsetMs: null })),
    };
    await openAnchorFlow({ getSession: async () => sessionView, addAnchor });

    // When
    const setButton = getButton(getTaskPanel(), "Anker setzen")!;
    await click(setButton);

    // Then
    expect(getTaskPanel().textContent).toContain("Noch hat keine Aufnahme eine abgeglichene Uhr.");
    expect(setButton.getAttribute("aria-disabled")).toBe("true");
    expect(getTaskPanel().querySelector('[role="status"]')!.textContent).not.toContain("geht");
    expect(addAnchor).not.toHaveBeenCalled();
  });

  it("chooses another file of the device from the strip", async () => {
    // Given
    await openAnchorFlow();
    const strip = getTaskPanel().querySelector('[role="group"][aria-label="Dateien von Fotos Gehege"]')!;

    // When
    await click(strip.querySelector('button[aria-label^="F-010"]'));

    // Then
    expect(strip.querySelector('button[aria-pressed="true"]')!.getAttribute("aria-label")).toContain("F-010");
    expect(getTaskPanel().textContent).toContain("Das Foto sagt10:40:30");
  });

  it("sets the anchor, goes back to the table and says so in the row", async () => {
    // Given
    const addAnchor = vi.fn(async () => AFTER_ANCHOR);
    await openAnchorFlow({ addAnchor });
    await type(getTaskPanel().querySelector("select")!, "v1");
    await type(getTaskPanel().querySelector<HTMLInputElement>('input[type="text"], input:not([type])')!, "Kiste");

    // When
    await click(getButton(getTaskPanel(), "Anker setzen"));

    // Then
    expect(addAnchor).toHaveBeenCalledExactlyOnceWith({
      aSourceId: "v1",
      aAtMediaPosition: "0.000",
      bSourceId: "f9",
      bAtMediaPosition: "0.000",
      precision: "exact",
      uncertaintyMs: 1000,
      note: "Kiste",
    });
    const row = getClockRow("Fotos Gehege");
    expect(row.textContent).toContain("geht 11:34 vor");
    expect(row.textContent).toContain("eben gesetzt");
    expect(row.getAttribute("aria-current")).toBe("true");
    expect(row.contains(document.activeElement)).toBe(true);
  });

  it("sets the clock by a time that is read in the photo, without a second recording", async () => {
    // Given
    const afterTime: SessionView = {
      ...SESSION_VIEW,
      devices: SESSION_VIEW.devices.map((device) =>
        device.id === "camera" ? { ...device, offsetMs: -63_000, offsetBasis: "manual" } : device,
      ),
    };
    const addTimeEvidence = vi.fn(async () => afterTime);
    await openAnchorFlow({ addTimeEvidence });
    const status = getTaskPanel().querySelector('[role="status"]')!;

    // When: the time comes from a clock in the picture
    await click(getSourceChoice("Uhrzeit ist zu sehen oder zu hören"));

    // Then: the recording gives way to a field, the first pane asks for a photo that shows a time, and nothing
    // follows yet; a photo can only show the time, so nothing asks whether it is seen or heard
    const taskPanel = getTaskPanel();
    expect(taskPanel.textContent).toContain(
      "Wähl ein Foto, auf dem eine Uhrzeit zu sehen ist, etwa eine Uhr oder ein Bildschirm.",
    );
    expect(taskPanel.textContent).not.toContain("in einer Aufnahme wiederfindest");
    expect(taskPanel.querySelector("select")).toBeNull();
    expect([...taskPanel.querySelectorAll("label")].map((label) => label.textContent)).not.toContain("Zu sehen");
    expect(getButton(taskPanel, "Anker setzen")!.getAttribute("aria-disabled")).toBe("true");
    expect([...taskPanel.querySelectorAll('[role="radiogroup"] label')].map((label) => label.textContent)).toEqual(
      expect.arrayContaining(["auf 1\u00a0s", "auf 1\u00a0Min.", "auf 5\u00a0Min."]),
    );
    expect(getObservedTimeField().labels![0]!.textContent).toBe("Uhrzeit an dieser Stelle");
    // And: the question asks how exactly the time is known, as where a time is typed in the sidebar
    expect(taskPanel.querySelector("fieldset legend")!.textContent).toBe("Wie genau?");

    // When: the seconds are still being typed
    await type(getObservedTimeField(), "10:20:4");

    // Then: half a time says nothing yet
    expect(status.textContent).not.toContain("geht");
    expect(getButton(taskPanel, "Anker setzen")!.getAttribute("aria-disabled")).toBe("true");

    // When
    await type(getObservedTimeField(), "10:20:47");

    // Then: in the same live region
    expect(taskPanel.querySelector('[role="status"]')).toBe(status);
    expect(status.textContent).toBe("Fotos Gehege geht 1:03 nach.8 Dateien rücken 1:03 Min. später.");

    // When
    await click(getButton(taskPanel, "Anker setzen"));

    // Then
    expect(addTimeEvidence).toHaveBeenCalledExactlyOnceWith({
      sourceId: "f9",
      evidenceKind: "manual",
      origin: "read",
      syncDevice: true,
      plainTimeString: "10:20:47",
      atMediaPosition: "",
      precision: "exact",
      note: "",
    });
    // And: the row says the clock was just set, as after an anchor with two points
    const row = getClockRow("Fotos Gehege");
    expect(row.textContent).toContain("geht 1:03 nach");
    expect(row.textContent).toContain("eben gesetzt");
  });

  it("goes back from a typed time to the recording, which keeps its point", async () => {
    // Given
    await openAnchorFlow();
    await type(getTaskPanel().querySelector("select")!, "v1");
    const status = getTaskPanel().querySelector('[role="status"]')!;
    await click(getSourceChoice("Uhrzeit ist zu sehen oder zu hören"));
    await type(getObservedTimeField(), "10:20:47");

    // When
    await click(getSourceChoice("In einer Aufnahme"));

    // Then: the recording is back where it was, and the result follows it again in the same live region
    const taskPanel = getTaskPanel();
    expect(taskPanel.querySelector('input[inputmode="numeric"]')).toBeNull();
    expect(taskPanel.querySelector("select")!.value).toBe("v1");
    expect(taskPanel.querySelector('[role="status"]')).toBe(status);
    expect(status.textContent).toBe("Fotos Gehege geht 11:34 vor.8 Dateien rücken 11:34 Min. früher.");
    expect([...taskPanel.querySelectorAll('[role="radiogroup"] label')].map((label) => label.textContent)).toEqual(
      expect.arrayContaining(["auf 1\u00a0s", "auf 5\u00a0s", "auf 30\u00a0s"]),
    );
  });

  it("hands a time heard in a recording of the device to the main process as said at that point", async () => {
    // Given: the phone's first file on the axis is a video, and no suggestion waits for the phone
    const sessionView: SessionView = {
      ...SESSION_VIEW,
      sources: SESSION_VIEW.sources.map((source) =>
        source.deviceId === "phone" && source.sourceKind === "photo"
          ? { ...source, deviceClockStartPlainDateTimeMs: null }
          : source,
      ),
      proposals: [],
    };
    const afterSpokenTime: SessionView = {
      ...sessionView,
      devices: sessionView.devices.map((device) =>
        device.id === "phone" ? { ...device, offsetMs: 12_000, offsetBasis: "spoken" } : device,
      ),
    };
    const addTimeEvidence = vi.fn(async () => afterSpokenTime);
    await openApp(ROOM, PROJECT, { getSession: async () => sessionView, addTimeEvidence });
    await click(getButton(getClockRow("Handy Testperson A"), "Anker setzen"));

    // When: someone says the time at the start of the video
    await click(getSourceChoice("Uhrzeit ist zu sehen oder zu hören"));
    await click(getSourceChoice("Zu hören"));
    await type(getObservedTimeField(), "10:24:00");

    // Then: the first pane asks for the point at which the time is said
    expect(getTaskPanel().textContent).toContain(
      "Such die Stelle, an der eine Uhrzeit zu sehen ist oder angesagt wird.",
    );
    expect(getTaskPanel().querySelector('[role="status"]')!.textContent).toBe(
      "Handy Testperson A geht 0:12 vor.Eine Datei rückt 0:12 Min. früher.",
    );

    // When
    await click(getButton(getTaskPanel(), "Anker setzen"));

    // Then
    expect(addTimeEvidence).toHaveBeenCalledExactlyOnceWith({
      sourceId: "v3",
      evidenceKind: "spoken",
      plainTimeString: "10:24:00",
      atMediaPosition: "0.000",
      precision: "exact",
      note: "",
    });
    const row = getClockRow("Handy Testperson A");
    expect(row.textContent).toContain("eben gesetzt");
    expect(row.textContent).toContain("aus einer angesagten Uhrzeit");
  });

  it("hands a clock seen in a video of the device to the main process as read off at that point", async () => {
    // Given: the phone's first file on the axis is a video
    const sessionView: SessionView = {
      ...SESSION_VIEW,
      sources: SESSION_VIEW.sources.map((source) =>
        source.deviceId === "phone" && source.sourceKind === "photo"
          ? { ...source, deviceClockStartPlainDateTimeMs: null }
          : source,
      ),
      proposals: [],
    };
    const addTimeEvidence = vi.fn(async () => sessionView);
    await openApp(ROOM, PROJECT, { getSession: async () => sessionView, addTimeEvidence });
    await click(getButton(getClockRow("Handy Testperson A"), "Anker setzen"));

    // When: the time comes from the video itself
    await click(getSourceChoice("Uhrzeit ist zu sehen oder zu hören"));

    // Then: it asks whether the time is seen or heard, the picture first
    expect(getSourceChoice("Zu sehen")!.checked).toBe(true);
    expect(getSourceChoice("Zu hören")!.checked).toBe(false);
    // And: as a question that can be read, below the field with the time, and the choice carries it as its name
    const question = getSourceChoice("Zu sehen")!.closest("fieldset")!;
    expect(question.querySelector("legend")!.textContent).toBe("Zu sehen oder zu hören?");
    expect(question.querySelector('[role="radiogroup"]')!.getAttribute("aria-label")).toBe("Zu sehen oder zu hören?");
    const precedingNodes = getObservedTimeField().compareDocumentPosition(question);
    expect(precedingNodes & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // When: a clock in the picture shows the time
    await type(getObservedTimeField(), "10:24:00");
    await click(getButton(getTaskPanel(), "Anker setzen"));

    // Then: it is recorded as read off a clock at that point, not as said
    expect(addTimeEvidence).toHaveBeenCalledExactlyOnceWith({
      sourceId: "v3",
      evidenceKind: "manual",
      origin: "read",
      syncDevice: true,
      plainTimeString: "10:24:00",
      atMediaPosition: "0.000",
      precision: "exact",
      note: "",
    });
  });

  it("leaves without an anchor by “Abbrechen” and by “Uhren”", async () => {
    // Given
    const addAnchor = vi.fn(async () => AFTER_ANCHOR);
    await openAnchorFlow({ addAnchor });

    // When
    await click(getButton(getTaskPanel(), "Abbrechen"));

    // Then
    expect(getTaskPanel().querySelector("table")).not.toBeNull();
    expect(getClockRow("Fotos Gehege").contains(document.activeElement)).toBe(true);

    // When
    await click(getButton(getClockRow("Fotos Gehege"), "Anker setzen"));
    await click(getButton(getTaskPanel(), "Uhren"));

    // Then
    expect(getTaskPanel().querySelector("table")).not.toBeNull();
    expect(getClockRow("Fotos Gehege").contains(document.activeElement)).toBe(true);
    expect(addAnchor).not.toHaveBeenCalled();
  });

  it("stays in the flow and says what went wrong when the anchor cannot be set", async () => {
    // Given
    await openAnchorFlow({ addAnchor: async () => Promise.reject(new Error("kaputt")) });
    await type(getTaskPanel().querySelector("select")!, "v1");

    // When
    await click(getButton(getTaskPanel(), "Anker setzen"));

    // Then
    expect(getTaskPanel().querySelector("table")).toBeNull();
    expect(getToasts()).toHaveLength(1);
  });

  it("forgets the flow as the room is left", async () => {
    // Given
    const { history } = await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW });
    await click(getButton(getClockRow("Fotos Gehege"), "Anker setzen"));

    // When
    await settleAfter(() => history.push(`/session/${SESSION_ID}/material`));
    await settleAfter(() => history.push(ROOM));

    // Then
    expect(getTaskPanel().querySelector("table")).not.toBeNull();
  });
});

describe("the space bar in “Anker setzen”", () => {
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

  /**
   * The phone's photos carry no reading of its clock, so the flow starts on its video and both panes show a recording.
   */
  const VIEW_WITH_PHONE_VIDEO: SessionView = {
    ...SESSION_VIEW,
    sources: SESSION_VIEW.sources.map((source) =>
      source.deviceId === "phone" && source.sourceKind === "photo"
        ? { ...source, deviceClockStartPlainDateTimeMs: null }
        : source,
    ),
    proposals: [],
  };
  const getTaskPanel = () => document.querySelector('main section[aria-label="Arbeitsbereich"]')!;
  const getPanes = () => [...getTaskPanel().querySelectorAll("section")];
  const getPanePlayer = (pane: Element) => pane.querySelector<HTMLMediaElement>("video, audio")!;
  const getPanePlayButton = (pane: Element) => pane.querySelector<HTMLButtonElement>('button[aria-label="Abspielen"]')!;
  const openAnchorFlow = async (deviceLabel: string) => {
    await openApp(ROOM, PROJECT, { getSession: async () => VIEW_WITH_PHONE_VIDEO });
    const row = [...document.querySelectorAll("main tbody tr")].find((candidate) =>
      candidate.textContent.includes(deviceLabel),
    )!;
    await click([...row.querySelectorAll("button")].find((button) => button.textContent === "Anker setzen"));
  };

  it("plays and stops the device's recording before either pane was used", async () => {
    // Given
    await openAnchorFlow("Handy Testperson A");
    const [devicePane, referencePane] = getPanes();
    expect(players.play).not.toHaveBeenCalled();

    // When
    await press({ key: " ", code: "Space" });

    // Then: the recording in the first pane plays, the other stays silent
    expect(players.isPlaying(getPanePlayer(devicePane!))).toBe(true);
    expect(players.isPlaying(getPanePlayer(referencePane!))).toBe(false);

    // When: the space bar again, then: it stops
    await press({ key: " ", code: "Space" });
    expect(players.isPlaying(getPanePlayer(devicePane!))).toBe(false);
    expect(playback.get().playing).toBe(false);
  });

  it("rests “Abspielen” with the reason while neither pane shows a recording, and plays nothing", async () => {
    // Given: the photos' flow with the time read in the photo, so the panes show a photo and a field
    await openAnchorFlow("Fotos Gehege");
    const getToolbarPlaybackButton = () =>
      document.querySelector<HTMLButtonElement>('main button[aria-keyshortcuts="Space"]')!;
    expect(getToolbarPlaybackButton().hasAttribute("aria-disabled")).toBe(false);

    // When
    await click(
      [...getTaskPanel().querySelectorAll("label")]
        .find((label) => label.textContent === "Uhrzeit ist zu sehen oder zu hören")!
        .querySelector("input"),
    );

    // Then: the button rests and says why
    const playbackButton = getToolbarPlaybackButton();
    expect(playbackButton.getAttribute("aria-disabled")).toBe("true");
    expect(document.getElementById(playbackButton.getAttribute("aria-describedby")!)!.textContent).toBe(
      "In „Anker setzen“ ist gerade keine Aufnahme zu sehen, die sich abspielen ließe.",
    );

    // When: it is clicked, and the space bar is pressed
    await click(playbackButton);
    await press({ key: " ", code: "Space" });

    // Then: nothing plays
    expect(playback.get().playing).toBe(false);
    expect(players.play).not.toHaveBeenCalled();

    // When: the recording comes back into the second pane, then: the button plays again
    await click(
      [...getTaskPanel().querySelectorAll("label")]
        .find((label) => label.textContent === "In einer Aufnahme")!
        .querySelector("input"),
    );
    expect(getToolbarPlaybackButton().hasAttribute("aria-disabled")).toBe(false);
  });

  it("plays and stops the pane that was used last", async () => {
    // Given: the recording in the second pane was played with its own button and stopped with the space bar
    await openAnchorFlow("Handy Testperson A");
    const [devicePane, referencePane] = getPanes();
    await click(getPanePlayButton(referencePane!));
    expect(players.isPlaying(getPanePlayer(referencePane!))).toBe(true);
    await press({ key: " ", code: "Space" });
    expect(players.isPlaying(getPanePlayer(referencePane!))).toBe(false);

    // When
    await press({ key: " ", code: "Space" });

    // Then: the second pane plays on, the first stays silent
    expect(players.isPlaying(getPanePlayer(referencePane!))).toBe(true);
    expect(players.isPlaying(getPanePlayer(devicePane!))).toBe(false);
  });
});

function getSource(id: string) {
  return SESSION_VIEW.sources.find((source) => source.id === id)!;
}
