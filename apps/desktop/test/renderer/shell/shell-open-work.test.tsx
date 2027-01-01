// @vitest-environment happy-dom
/**
 * The list “Offen” in the header of a session (`shell/openWork/OpenWorkButton.tsx`, `OpenWorkSheet.tsx`): every room names what
 * is still to be done (`RoomEntry.getOpenWorkGroups`), the header counts it, and each open work item leads to its
 * place. Also the end of the time axis, “Die Zeitachse steht.”, which needs all three of its tasks done.
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { PROJECT, SESSION_ID } from "../../../src/renderer/gallery/fixtures/session-fixture.ts";
import {
  STALE_EXPORT,
  VIEW_WITH_NOTHING_OPEN,
  VIEW_WITH_OPEN_WORK,
  VIEW_WITH_TIMELINE_DONE,
} from "../../../src/renderer/gallery/timeline/timeline-open-work.tsx";
import { VIEW_WITH_GROUP } from "../../../src/renderer/gallery/timeline/timeline-decisions-fixture.ts";
import { createExportStandIns } from "../../../src/renderer/platform/mocks/mockExport.ts";
import { resetRoomStores } from "../../../src/renderer/platform/roomStore.ts";
import { isTimelineWorkDone } from "../../../src/renderer/rooms/timeline/model/timelineProgress.ts";
import { click, closeApps, getToasts, openApp, press, settle } from "./shell-app.tsx";
import { standInForPlayersAndWebAudio } from "../../stand-in-players.ts";

const ROOM = `/session/${SESSION_ID}/timeline/clocks`;

// happy-dom cannot run pdf.js; the scan page an open work item leads to draws no page here.
vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: {},
  getDocument: () => ({ promise: Promise.reject(new TypeError("no pdf.js in tests")) }),
}));

describe("the list “Offen”", () => {
  beforeEach(() => standInForPlayersAndWebAudio());
  afterEach(() => {
    closeApps();
    resetRoomStores();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("writes a single missing original as a sentence, not with a digit", async () => {
    // Given: of the two missing originals, one is there again
    const sources = VIEW_WITH_OPEN_WORK.sources.map((source) =>
      source.label === "V-05" ? { ...source, file: "ok" as const } : source,
    );
    // When
    await openApp(ROOM, PROJECT, { getSession: async () => ({ ...VIEW_WITH_OPEN_WORK, sources }) });
    await act(settle);
    // Then
    expect(getGroups()[0]).toEqual({
      heading: "Material",
      rows: [["Eine Originaldatei fehlt, V-04", "Originale suchen…"]],
    });
  });

  it("counts what every room names as open on the button, and lists it by room with a link to each place", async () => {
    // When
    await openApp(ROOM, PROJECT, {
      getSession: async () => VIEW_WITH_OPEN_WORK,
      getExportStatus: async () => STALE_EXPORT,
    });
    await act(settle);

    // Then
    expect(getOpenWorkButton().textContent).toBe("10 offen");
    expect(getSheet().querySelector("h2")!.textContent).toBe("10 Punkte offen");
    expect(getGroups()).toEqual([
      { heading: "Material", rows: [["2 Originaldateien fehlen, V-04 und V-05", "Originale suchen…"]] },
      {
        heading: "Zeitachse · Uhren",
        rows: [
          ["Uhr von Fotos Gehege nicht abgeglichen", "Anker setzen"],
          ["Handy Testperson A: Vorschlag 0:12 vor", "Vorschlag prüfen"],
        ],
      },
      { heading: "Zeitachse · Tagebuch", rows: [["3 Scanseiten von T-02 nicht eingeordnet", "Einordnen"]] },
      {
        heading: "Zeitachse · Zu entscheiden",
        rows: [
          ["1 Widerspruch, V-03", "Entscheiden"],
          ["1 Quelle ohne Uhrzeit, F-014", "Uhrzeit eintragen"],
        ],
      },
      { heading: "Ausgabe", rows: [["Ausgabe vom 16.09. ist veraltet", "Erneut ausgeben"]] },
      {
        heading: "Deine Notizen · zählen nicht mit",
        rows: [
          ["A-01 ab 12:30 noch mitschreiben, Gespräch am Brunnen", "Öffnen"],
          ["T-02 S. 3: Name unleserlich, nachfragen", "Öffnen"],
        ],
      },
    ]);
    // And: what a sentence stresses is bold
    expect([...getSheet().querySelectorAll("li strong")].map((stressed) => stressed.textContent)).toContain(
      "1 Widerspruch",
    );
  });

  it.each`
    difference                          | comparison
    ${"the project's defaults changed"} | ${{ staleReasons: [{ staleReasonKind: "settingChanged", setting: "readme", before: true, now: false }] }}
    ${"the last export did not finish"} | ${{ staleReasons: [{ staleReasonKind: "incomplete" }] }}
    ${"an original changed"}            | ${{ staleReasons: [{ staleReasonKind: "originalsChanged", sourceLabels: ["V-01"] }] }}
    ${"files are gone from the folder"} | ${{ staleReasons: [], missingFileNames: ["LIESMICH.html"] }}
  `("names a stale export like the room “Ausgabe” when $difference", async ({ comparison }) => {
    // When
    await openApp(ROOM, PROJECT, {
      getSession: async () => VIEW_WITH_NOTHING_OPEN,
      getExportStatus: async () => ({ ...STALE_EXPORT, ...comparison }),
    });
    await act(settle);
    // Then
    expect(getOpenWorkButton().textContent).toBe("1 offen");
    expect(getGroups()).toContainEqual({
      heading: "Ausgabe",
      rows: [["Ausgabe vom 16.09. ist veraltet", "Erneut ausgeben"]],
    });
  });

  it("names a group of similar contradictions like its row in “Zu entscheiden”, with the count of its files", async () => {
    // Given
    const { history } = await openApp(ROOM, PROJECT, { getSession: async () => VIEW_WITH_GROUP });
    await act(settle);

    // Then
    expect(getGroups().find((group) => group.heading === "Zeitachse · Zu entscheiden")?.rows).toEqual([
      ["1 Widerspruch, 40 Videos von Handy Testperson A", "Für alle 40 entscheiden"],
      ["1 Widerspruch, V-03", "Entscheiden"],
      ["1 Quelle ohne Uhrzeit, F-014", "Uhrzeit eintragen"],
    ]);

    // When
    const groupRow = [...getSheet().querySelectorAll("li")].find((row) => row.textContent.includes("40 Videos"))!;
    await click(groupRow.querySelector("a"));

    // Then: it leads to the group's row, whose first file opens the group
    expect(`${history.location.pathname}${history.location.search}`).toBe(
      `/session/${SESSION_ID}/timeline/decisions?source=${VIEW_WITH_GROUP.conflictGroups[0]!.sourceIds[0]}`,
    );
  });

  it.each`
    openWorkItem                                 | address
    ${"3 Scanseiten von T-02 nicht eingeordnet"} | ${`/session/${SESSION_ID}/timeline/diary?scan=t2&scanPageIndex=2`}
    ${"1 Widerspruch, V-03"}                     | ${`/session/${SESSION_ID}/timeline/decisions?source=v3`}
    ${"2 Originaldateien fehlen, V-04 und V-05"} | ${`/session/${SESSION_ID}/material`}
  `("leads from “$openWorkItem” to its place", async ({ openWorkItem, address }) => {
    // Given
    const { history } = await openApp(ROOM, PROJECT, { getSession: async () => VIEW_WITH_OPEN_WORK });
    await act(settle);
    const row = [...getSheet().querySelectorAll("li")].find((candidate) =>
      candidate.textContent.startsWith(openWorkItem),
    )!;

    // When
    await click(row.querySelector("a"));

    // Then
    expect(`${history.location.pathname}${history.location.search}`).toBe(address);
  });

  it("opens and closes the list with F6, but not while a dialog is open", async () => {
    // Given: happy-dom has no popovers; the test counts the toggles of the list
    await openApp(ROOM, PROJECT, { getSession: async () => VIEW_WITH_OPEN_WORK });
    await act(settle);
    const togglePopover = vi.spyOn(getSheet(), "togglePopover").mockReturnValue(true);

    // When
    await press({ key: "F6", code: "F6" });
    // Then
    expect(togglePopover).toHaveBeenCalledTimes(1);

    // When: a dialog is open, F6 waits
    const dialog = document.body.appendChild(document.createElement("dialog"));
    dialog.showModal();
    await press({ key: "F6", code: "F6" });
    // Then
    expect(togglePopover).toHaveBeenCalledTimes(1);
    dialog.remove();
  });

  it("tells the room “Ausgabe” what is open on the time axis, and opens from there", async () => {
    // Given
    await openApp(`/session/${SESSION_ID}/export`, PROJECT, {
      ...createExportStandIns(),
      getSession: async () => VIEW_WITH_OPEN_WORK,
    });
    await act(settle);
    const main = document.querySelector("main")!;
    const togglePopover = vi.spyOn(getSheet(), "togglePopover").mockReturnValue(true);

    // Then: only the work items of the time axis count, not the missing originals
    expect(main.textContent).toContain("7 Punkte auf der Zeitachse sind noch offen.");

    // When
    await click([...main.querySelectorAll("button")].find((button) => button.textContent === "Offene Punkte zeigen"));

    // Then
    expect(togglePopover).toHaveBeenCalledTimes(1);
  });

  it("marks a note done with its box, which does not change the count", async () => {
    // Given
    const updateSourceNote = vi.fn(async () => VIEW_WITH_OPEN_WORK);
    await openApp(ROOM, PROJECT, { getSession: async () => VIEW_WITH_OPEN_WORK, updateSourceNote });
    await act(settle);
    const noteBox = getSheet().querySelector<HTMLInputElement>('li input[type="checkbox"]')!;

    // When
    await click(noteBox);

    // Then
    expect(updateSourceNote).toHaveBeenCalledWith("note-a1", { done: true });
    expect(getOpenWorkButton().textContent).toBe("9 offen");
  });

  it("leads with “Öffnen” to a note in “Transkription” and puts the focus on its box there", async () => {
    // Given
    const { history } = await openApp(ROOM, PROJECT, { getSession: async () => VIEW_WITH_OPEN_WORK });
    await act(settle);
    const noteRow = [...getSheet().querySelectorAll("li")].find((row) => row.textContent.startsWith("A-01 ab 12:30"))!;

    // When
    await click(noteRow.querySelector("a"));

    // Then
    expect(`${history.location.pathname}${history.location.search}`).toBe(
      `/session/${SESSION_ID}/transcription?source=a1&at=750000`,
    );
    expect(document.activeElement?.closest("[data-highlighted]")?.textContent).toContain("noch mitschreiben");
  });

  it("says so at the upper edge when a ticked note is not stored, and leaves the note open", async () => {
    // Given: the project file does not take the change
    const updateSourceNote = vi.fn().mockRejectedValue(new Error("not stored"));
    await openApp(ROOM, PROJECT, { getSession: async () => VIEW_WITH_OPEN_WORK, updateSourceNote });
    await act(settle);
    const getNoteBox = () => getSheet().querySelector<HTMLInputElement>('li input[type="checkbox"]')!;

    // When
    await click(getNoteBox());

    // Then: a message says the change failed; the note stays in the list, not ticked
    expect(updateSourceNote).toHaveBeenCalledWith("note-a1", { done: true });
    expect(getToasts().length).toBeGreaterThan(0);
    expect(getNoteBox().checked).toBe(false);
  });

  it("says “Nichts offen” when no room names anything, and leads on to the export", async () => {
    // Given
    const { history } = await openApp(ROOM, PROJECT, { getSession: async () => VIEW_WITH_NOTHING_OPEN });
    await act(settle);

    // Then
    expect(getOpenWorkButton().textContent).toBe("Nichts offen");
    expect(getSheet().querySelector("h2")!.textContent).toBe("Nichts offen.");

    // When
    await click([...getSheet().querySelectorAll("button")].find((button) => button.textContent === "Zur Ausgabe"));

    // Then
    expect(history.location.pathname).toBe(`/session/${SESSION_ID}/export`);
  });
});

describe("the end of the time axis", () => {
  it.each`
    case                            | sessionView                                                                 | isDone
    ${"all three tasks done"}       | ${VIEW_WITH_TIMELINE_DONE}                                                  | ${true}
    ${"a scan page still open"}     | ${{ ...VIEW_WITH_TIMELINE_DONE, scanPages: VIEW_WITH_OPEN_WORK.scanPages }} | ${false}
    ${"a contradiction still open"} | ${{ ...VIEW_WITH_TIMELINE_DONE, sources: VIEW_WITH_OPEN_WORK.sources }}     | ${false}
    ${"a clock still to sync"}      | ${{ ...VIEW_WITH_TIMELINE_DONE, devices: VIEW_WITH_OPEN_WORK.devices }}     | ${false}
  `("is reached with $case: $isDone", ({ sessionView, isDone }) => {
    expect(isTimelineWorkDone(sessionView)).toBe(isDone);
  });
});

function getGroups() {
  return [...getSheet().querySelectorAll("section")].map((group) => ({
    heading: group.querySelector("h3")!.textContent,
    rows: [...group.querySelectorAll("li")].map((row) => [
      row.querySelector("span, label")!.textContent,
      row.querySelector("a")!.textContent,
    ]),
  }));
}

function getSheet() {
  return document.getElementById(getOpenWorkButton().getAttribute("commandfor")!)!;
}

function getOpenWorkButton() {
  return getHeader().querySelector<HTMLButtonElement>('button[aria-keyshortcuts="F6"]')!;
}

function getHeader() {
  return document.querySelector("header")!;
}
