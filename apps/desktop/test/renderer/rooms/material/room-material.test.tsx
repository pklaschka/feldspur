// @vitest-environment happy-dom
/**
 * Room “Material” (`apps/desktop/src/renderer/rooms/material`): how a session's files are grouped, filtered and
 * folded, what a device's head says about its clock, and the room as the user meets it.
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import type { SessionView } from "../../../../src/shared/api/index.ts";
import { PROJECT, SESSION_ID, SESSION_VIEW } from "../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { formatDurationDigits } from "../../../../src/renderer/i18n/format.ts";
import { setLocale } from "../../../../src/renderer/i18n/locale.ts";
import { resetRoomStores } from "../../../../src/renderer/platform/roomStore.ts";
import { getDeviceGroups, getDeviceTally } from "../../../../src/renderer/rooms/material/model/devices.ts";
import { countFilterMatches, getOfferedFilters } from "../../../../src/renderer/rooms/material/model/filter.ts";
import { getOtherPlacementBasisKinds } from "../../../../src/renderer/rooms/material/fileRows/placementBasisText.ts";
import { applyMaterialEvent, type MaterialState } from "../../../../src/renderer/rooms/material/store.ts";
import { click, closeApps, openApp } from "../../shell/shell-app.tsx";
import { getDeviceClockState } from "../../../../src/renderer/model/deviceClock.ts";

const sessionView = SESSION_VIEW;
const ROOM = `/session/${SESSION_ID}/material`;

describe("filters of the list", () => {
  it("count the files each filter lets through", () => {
    // When
    const counts = countFilterMatches(sessionView.sources);

    // Then
    expect(counts).toMatchObject({ all: 24, video: 5, audio: 2, photo: 14, diary: 3, untimed: 1, originalMissing: 2 });
  });

  it("offer only filters that have a file, and the chosen one even when it ran empty", () => {
    // Given
    const counts = countFilterMatches(sessionView.sources);

    // Then
    expect(getOfferedFilters(counts, "all")).not.toContain("originalChanged");
    expect(getOfferedFilters(counts, "originalChanged")).toContain("originalChanged");
  });
});

describe("devices of the list", () => {
  it("lists every device in order, with a further image directly below its page", () => {
    // When
    const groups = getDeviceGroups(sessionView, "all", []);

    // Then
    expect(groups.map((group) => group.device?.label)).toEqual(sessionView.allDevices.map((device) => device.label));
    expect(groups.at(-1)!.shownFiles.map((file) => [file.source.label, file.isNested])).toEqual([
      ["T-01", false],
      ["T-01b", true],
      ["T-02", false],
    ]);
  });

  it("folds a long row of photos down to what needs a look", () => {
    // When
    const groups = getDeviceGroups(sessionView, "all", []);
    const phone = groups.find((group) => group.device?.label === "Handy Testperson A")!;
    const camera = groups.find((group) => group.device?.label === "Fotos Gehege")!;

    // Then: the phone keeps its video, the camera its photo without a time of day
    expect([getLabels(phone), phone.foldedCount]).toEqual([["V-03"], 5]);
    expect([getLabels(camera), camera.foldedCount, camera.isUnfolded]).toEqual([["F-014"], 8, false]);
  });

  it("shows all files of a device that was unfolded, and can fold it again", () => {
    // When
    const camera = getDeviceGroups(sessionView, "all", [getDevice("Fotos Gehege").id]).find(
      (group) => group.device?.label === "Fotos Gehege",
    )!;

    // Then
    expect([camera.shownFiles.length, camera.foldedCount, camera.isUnfolded]).toEqual([9, 0, true]);
  });

  it("shows every match of a filter unfolded and leaves out devices without a match", () => {
    // When
    const groups = getDeviceGroups(sessionView, "photo", []);

    // Then
    expect(groups.map((group) => [group.device?.label, group.shownFiles.length])).toEqual([
      ["Handy Testperson A", 5],
      ["Fotos Gehege", 9],
    ]);
  });

  it("gathers files that belong to no device in a last group", () => {
    // Given
    const loose = {
      ...sessionView,
      sources: sessionView.sources.map((source) => (source.label === "A-02" ? { ...source, deviceId: null } : source)),
    };

    // When
    const last = getDeviceGroups(loose, "all", []).at(-1)!;

    // Then
    expect([last.device, getLabels(last)]).toEqual([null, ["A-02"]]);
  });
});

describe("a device's head", () => {
  it.each`
    label                   | kind           | aheadOfReferenceMs | anchorCount
    ${"Rekorder"}           | ${"reference"} | ${null}            | ${0}
    ${"Kamera Stativ"}      | ${"synced"}    | ${167_000}         | ${1}
    ${"Handy Testperson A"} | ${"proposed"}  | ${12_000}          | ${0}
    ${"Fotos Gehege"}       | ${"unsynced"}  | ${null}            | ${0}
    ${"Tagebuch"}           | ${"none"}      | ${null}            | ${0}
  `("says how the clock of $label stands: $kind", ({ label, kind, aheadOfReferenceMs, anchorCount }) => {
    expect(getDeviceClockState(getDevice(label), sessionView)).toEqual({ kind, aheadOfReferenceMs, anchorCount });
  });

  it("counts the device's files per kind and sums the length of its recordings", () => {
    // Given
    const phone = sessionView.sources.filter((source) => source.deviceId === getDevice("Handy Testperson A").id);

    // When
    const tally = getDeviceTally(phone);

    // Then
    expect(tally.sourceKindCounts).toEqual([
      { sourceKind: "video", count: 1 },
      { sourceKind: "photo", count: 5 },
    ]);
    expect(tally.durationMs).toBe(448_000);
  });
});

describe("the further time evidence of a file", () => {
  const source = SESSION_VIEW.sources.find((candidate) => candidate.id === "v5")!;
  const getEvidence = (evidenceKind: string, chosen = false, enabled = true) => ({
    ...source.evidence[0]!,
    evidenceKind,
    chosen,
    enabled,
  });

  it.each`
    case                                              | placementBasisKind | continues | evidence                                                                                           | others
    ${"follows, was announced and has metadata"}      | ${"follows"}       | ${true}   | ${[getEvidence("spoken"), getEvidence("metadata")]}                                                | ${["spoken", "metadata"]}
    ${"rests on the announcement, continues one"}     | ${"spoken"}        | ${true}   | ${[getEvidence("spoken", true), getEvidence("metadata")]}                                          | ${["follows", "metadata"]}
    ${"has the same kind twice and one switched off"} | ${"metadata"}      | ${false}  | ${[getEvidence("metadata", true), getEvidence("metadata"), getEvidence("filename", false, false)]} | ${[]}
    ${"is confirmed"}                                 | ${"checked"}       | ${false}  | ${[getEvidence("checked", true), getEvidence("metadata")]}                                         | ${["metadata"]}
  `("a file that $case has $others besides", ({ placementBasisKind, continues, evidence, others }) => {
    const given = { ...source, placementBasisKind, continuesSourceId: continues ? "v4" : null, evidence };
    expect(getOtherPlacementBasisKinds(given)).toEqual(others);
  });
});

describe("the room's own state", () => {
  const START: MaterialState = {
    filter: "all",
    unfoldedDeviceIds: [],
    shownFileDialog: null,
    chosenIds: [],
    rangeAnchorId: null,
    isDraggingChosen: false,
  };

  it("remembers the filter and which devices are unfolded", () => {
    // Given
    const state = structuredClone(START);

    // When
    applyMaterialEvent(state, { type: "setFilter", filter: "photo" });
    applyMaterialEvent(state, { type: "setUnfolded", deviceId: "d1", isUnfolded: true });
    applyMaterialEvent(state, { type: "setUnfolded", deviceId: "d1", isUnfolded: true });
    applyMaterialEvent(state, { type: "setUnfolded", deviceId: "d2", isUnfolded: true });
    applyMaterialEvent(state, { type: "setUnfolded", deviceId: "d1", isUnfolded: false });

    // Then
    expect(state).toMatchObject({ filter: "photo", unfoldedDeviceIds: ["d2"], shownFileDialog: null });
  });

  it("chooses single files, a range from the file chosen last, and all files of a list", () => {
    // Given: five files shown in this order
    const state = structuredClone(START);
    const order = ["a", "b", "c", "d", "e"];

    // When: one is chosen and a later one with Shift
    applyMaterialEvent(state, { type: "toggleChosen", id: "b" });
    applyMaterialEvent(state, { type: "chooseRangeTo", id: "d", order });
    // Then: everything between them is chosen
    expect(state.chosenIds).toEqual(["b", "c", "d"]);

    // When: one of them is clicked again by itself, it is let go
    applyMaterialEvent(state, { type: "toggleChosen", id: "c" });
    expect(state.chosenIds).toEqual(["b", "d"]);

    // When: a range is asked for without a file to start from, only the clicked file is chosen
    applyMaterialEvent(state, { type: "chooseRangeTo", id: "e", order });
    expect(state.chosenIds).toEqual(["b", "d", "e"]);

    // When: a whole list is chosen and let go again
    applyMaterialEvent(state, { type: "chooseAll", ids: ["a", "b"], isChosen: true });
    expect(state.chosenIds).toEqual(["d", "e", "a", "b"]);
    applyMaterialEvent(state, { type: "chooseAll", ids: ["a", "b"], isChosen: false });
    applyMaterialEvent(state, { type: "chooseNone" });
    expect(state.chosenIds).toEqual([]);
  });

  it("chooses only the file a drag starts on, and forgets the drag when everything is let go", () => {
    // Given: two files are chosen
    const state = structuredClone(START);
    applyMaterialEvent(state, { type: "chooseAll", ids: ["a", "b"], isChosen: true });

    // When: a drag starts on a third one
    applyMaterialEvent(state, { type: "chooseOnly", id: "c" });
    applyMaterialEvent(state, { type: "setDraggingChosen", isDragging: true });
    // Then: only that one goes along, and a range starts from it
    expect(state).toMatchObject({ chosenIds: ["c"], rangeAnchorId: "c", isDraggingChosen: true });

    // When: the files are let go after a drop
    applyMaterialEvent(state, { type: "chooseNone" });
    expect(state.isDraggingChosen).toBe(false);
  });

  it("remembers which dialog about a file is open", () => {
    const state = structuredClone(START);
    applyMaterialEvent(state, { type: "openFileDialog", dialog: { kind: "deviceMoveDialog", sourceIds: ["v2"] } });
    expect(state.shownFileDialog).toEqual({ kind: "deviceMoveDialog", sourceIds: ["v2"] });
    applyMaterialEvent(state, { type: "closeFileDialog" });
    expect(state.shownFileDialog).toBeNull();
  });
});

describe("durations of recordings", () => {
  it.each`
    ms           | text
    ${0}         | ${"0:00"}
    ${782_000}   | ${"13:02"}
    ${8_940_000} | ${"2:29:00"}
    ${59_600}    | ${"1:00"}
  `("writes $ms ms as $text", ({ ms, text }) => {
    expect(formatDurationDigits(ms)).toBe(text);
  });
});

describe("the room in the app", () => {
  beforeEach(() => setLocale("de"));
  afterEach(() => {
    closeApps();
    resetRoomStores();
  });

  it("counts the further time evidence of a file after the one it rests on, and names them in a tooltip", async () => {
    await openApp(`/session/${SESSION_ID}/material`, PROJECT, { getSession: async () => SESSION_VIEW });
    const cell = document.querySelector("main #file-v5 td:nth-of-type(5)")!;
    expect(cell.querySelector("button")?.textContent).toBe("+22 weitere Zeitbelege");
    expect(cell.querySelector('[role="tooltip"]')?.textContent).toBe("Angesagte UhrzeitMetadaten der Datei");
    expect(document.querySelector("main #file-v4 td:nth-of-type(5) button")).toBeNull();
  });
  it.each`
    case                                               | placementBasisKind | placementClock | saysCorrected
    ${"lies by its device's clock"}                    | ${"metadata"}      | ${"device"}    | ${true}
    ${"was confirmed where its device's clock put it"} | ${"checked"}       | ${"device"}    | ${true}
    ${"follows a recording that lies by the clock"}    | ${"follows"}       | ${"device"}    | ${true}
    ${"lies by a time typed by hand"}                  | ${"manual"}        | ${"true"}      | ${false}
    ${"lies by a time said in it"}                     | ${"spoken"}        | ${"true"}      | ${false}
  `(
    "a file of a corrected clock that $case says the clock was corrected: $saysCorrected",
    async ({ placementBasisKind, placementClock, saysCorrected }) => {
      // Given: V-01 belongs to a camera whose clock is corrected
      const session: SessionView = {
        ...sessionView,
        sources: sessionView.sources.map((source) =>
          source.id === "v1" ? { ...source, placementBasisKind, placementClock } : source,
        ),
      };

      // When
      await openApp(ROOM, PROJECT, { getSession: async () => session });

      // Then
      const basisCell = document.querySelector("main #file-v1 td:nth-of-type(5)")!;
      expect(basisCell.textContent.includes("Uhr korrigiert")).toBe(saysCorrected);
    },
  );

  const openRoom = (at = ROOM, session: SessionView = sessionView) =>
    openApp(at, PROJECT, { getSession: async () => session });
  const getDevices = (host: Element) =>
    [...host.querySelectorAll("main section h2")].map((heading) => heading.textContent);
  const getFiles = (host: Element) => [...host.querySelectorAll("main tbody th")].map((th) => th.textContent);
  const filter = (host: Element, name: string) =>
    [...host.querySelectorAll<HTMLInputElement>("main fieldset label")]
      .find((label) => label.textContent.startsWith(name))!
      .querySelector("input");

  it("lists the session's devices, each with its files in a table", async () => {
    // When
    const { host } = await openRoom();

    // Then
    expect(getDevices(host)).toEqual(["Rekorder", "Kamera Stativ", "Handy Testperson A", "Fotos Gehege", "Tagebuch"]);
    expect(host.querySelector("main table caption")?.textContent).toBe("Dateien von Rekorder");
    expect(getFiles(host).slice(0, 2)).toEqual(["A-01", "A-02"]);
  });

  it("narrows the list to the chosen filter and marks the choice", async () => {
    // Given
    const { host } = await openRoom();

    // When
    await click(filter(host, "ohne Uhrzeit"));

    // Then
    expect(filter(host, "ohne Uhrzeit")?.checked).toBe(true);
    expect([getDevices(host), getFiles(host)]).toEqual([["Fotos Gehege"], ["F-014"]]);
  });

  it("offers the filters as chips, each with the count of its files", async () => {
    const { host } = await openRoom();
    const chipLabels = [...host.querySelectorAll("main fieldset label")].map((label) => label.textContent);
    expect(chipLabels.slice(0, 3)).toEqual(["Alle 24", "Video 5", "Ton 2"]);
    expect(chipLabels).toContain("Original fehlt 2");
  });

  it("shows a photo's name as a button that takes a larger preview and chooses the file, a recording's as text", async () => {
    // Given: the camera's photos are folded but for F-014, the videos have plain names
    const { host } = await openRoom();

    // Then: only the image offers a preview, and it is a hint, not loaded before it opens; Tab passes the name by
    expect(getNameButton(host, "v1")).toBeNull();
    const photoNameButton = getNameButton(host, "f14")!;
    expect(photoNameButton.textContent).toBe("IMG_0234.jpg");
    expect(photoNameButton.tabIndex).toBe(-1);
    const picturePreview = getPicturePreview(photoNameButton);
    expect(picturePreview.getAttribute("popover")).toBe("hint");
    expect(picturePreview.querySelector("img")).toBeNull();

    // When: the name is pressed, then the file is chosen like by a click in its row
    await click(photoNameButton);
    expect(host.querySelector("#file-f14")?.hasAttribute("data-chosen")).toBe(true);
  });

  it("offers no larger preview of a photo whose original is missing, and says so when the picture fails to load", async () => {
    // Given: F-014 can be shown, the original of F-002 is not at its place
    const { host } = await openRoom(ROOM, {
      ...sessionView,
      sources: sessionView.sources
        .filter(({ sourceKind, id }) => sourceKind !== "photo" || ["f14", "f2"].includes(id))
        .map((source) => (source.id === "f2" ? { ...source, file: "missing" as const } : source)),
    });
    expect(getNameButton(host, "f2")).toBeNull();

    // When: the preview opens and its picture cannot be read
    const picturePreview = getPicturePreview(getNameButton(host, "f14")!);
    await act(async () => {
      picturePreview.dispatchEvent(Object.assign(new Event("toggle"), { newState: "open" }));
    });
    await act(async () => {
      picturePreview.querySelector("img")!.dispatchEvent(new Event("error"));
    });

    // Then
    expect(picturePreview.querySelector("img")).toBeNull();
    expect(picturePreview.textContent).toContain("Das Bild lässt sich gerade nicht anzeigen.");
  });

  it("unfolds a device's photos on request and folds them again", async () => {
    // Given
    const { host } = await openRoom();
    // The link below the table, not the menu in the head, which is a button that expands as well.
    const fold = () => host.querySelector<HTMLElement>("main section:nth-of-type(4) p button[aria-expanded]");
    expect(fold()?.textContent).toBe("8 weitere zeigen");

    // When
    await click(fold());

    // Then
    expect(host.querySelectorAll("main section:nth-of-type(4) tbody tr")).toHaveLength(9);
    expect([fold()?.textContent, fold()?.getAttribute("aria-expanded")]).toEqual(["Weniger zeigen", "true"]);
  });

  it("marks the file the address points at, even when it would be folded away", async () => {
    // When
    const { host } = await openRoom(`${ROOM}?source=f12`);

    // Then
    expect(host.querySelector('main tr[aria-current="true"] th')?.textContent).toBe("F-012");
  });
});

/** The button a photo's name is while a larger preview can be shown; `null` for a name that is plain text. */
function getNameButton(host: HTMLElement, sourceId: string) {
  return host.querySelector<HTMLButtonElement>(`#file-${sourceId} button[interestfor^="picture-preview-"]`);
}

function getPicturePreview(nameButton: HTMLElement) {
  return document.getElementById(nameButton.getAttribute("interestfor")!)!;
}

function getDevice(label: string) {
  return sessionView.allDevices.find((device) => device.label === label)!;
}
function getLabels(group: { shownFiles: { source: { label: string } }[] }) {
  return group.shownFiles.map((file) => file.source.label);
}
