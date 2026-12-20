// @vitest-environment happy-dom
/**
 * The list “Offen” in the header of a session (`shell/OpenPointsButton.tsx`, `OpenPointsSheet.tsx`): every room names
 * what is still to be done (`RoomEntry.getOpenPoints`), the header counts it, and each point leads to its place. Also
 * the end of the time axis, “Die Zeitachse steht.”, which needs all three of its tasks done.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { PROJECT, SESSION_ID } from "../src/renderer/gallery/fixtures.ts";
import {
  STALE_EXPORT,
  VIEW_WITH_NOTHING_OPEN,
  VIEW_WITH_OPEN_POINTS,
  VIEW_WITH_TIMELINE_DONE,
} from "../src/renderer/gallery/timeline-open-points.tsx";
import { resetRoomStores } from "../src/renderer/platform/index.ts";
import { isTimelineWorkDone } from "../src/renderer/rooms/timeline/index.ts";
import { click, closeApps, openApp, press, settle } from "./shell-app.tsx";
import { standInForPlayersAndWebAudio } from "./stand-in-players.ts";

// happy-dom cannot run pdf.js; the scan page a point leads to draws no page here.
vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: {},
  getDocument: () => ({ promise: Promise.reject(new TypeError("no pdf.js in tests")) }),
}));

const ROOM = `/session/${SESSION_ID}/timeline/clocks`;

const getHeader = () => document.querySelector("header")!;
const getOpenPointsButton = () => getHeader().querySelector<HTMLButtonElement>('button[aria-keyshortcuts="F6"]')!;
const getSheet = () => document.getElementById(getOpenPointsButton().getAttribute("commandfor")!)!;
const getGroups = () =>
  [...getSheet().querySelectorAll("section")].map((group) => ({
    heading: group.querySelector("h3")!.textContent,
    rows: [...group.querySelectorAll("li")].map((row) => [
      row.querySelector("span, label")!.textContent,
      row.querySelector("a")!.textContent,
    ]),
  }));

describe("the list “Offen”", () => {
  beforeEach(() => standInForPlayersAndWebAudio());
  afterEach(() => {
    closeApps();
    resetRoomStores();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("counts what every room names as open on the button, and lists it by room with a link to each place", async () => {
    // When
    await openApp(ROOM, PROJECT, {
      getSession: async () => VIEW_WITH_OPEN_POINTS,
      getExportStatus: async () => STALE_EXPORT,
    });
    await settle();

    // Then
    expect(getOpenPointsButton().textContent).toBe("10 offen");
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
    point                                        | address
    ${"3 Scanseiten von T-02 nicht eingeordnet"} | ${`/session/${SESSION_ID}/timeline/diary?scan=t2&page=2`}
    ${"1 Widerspruch, V-03"}                     | ${`/session/${SESSION_ID}/timeline/decisions?source=v3`}
    ${"2 Originaldateien fehlen, V-04 und V-05"} | ${`/session/${SESSION_ID}/material`}
  `("leads from “$point” to its place", async ({ point, address }) => {
    // Given
    const { history } = await openApp(ROOM, PROJECT, { getSession: async () => VIEW_WITH_OPEN_POINTS });
    await settle();
    const row = [...getSheet().querySelectorAll("li")].find((candidate) => candidate.textContent.startsWith(point))!;

    // When
    await click(row.querySelector("a"));

    // Then
    expect(`${history.location.pathname}${history.location.search}`).toBe(address);
  });

  it("opens and closes the list with F6, but not while a dialog is open", async () => {
    // Given: happy-dom has no popovers; the test counts the toggles of the list
    await openApp(ROOM, PROJECT, { getSession: async () => VIEW_WITH_OPEN_POINTS });
    await settle();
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

  it("marks a note done with its box, which does not change the count", async () => {
    // Given
    const updateSourceNote = vi.fn(async () => VIEW_WITH_OPEN_POINTS);
    await openApp(ROOM, PROJECT, { getSession: async () => VIEW_WITH_OPEN_POINTS, updateSourceNote });
    await settle();
    const noteBox = getSheet().querySelector<HTMLInputElement>('li input[type="checkbox"]')!;

    // When
    await click(noteBox);

    // Then
    expect(updateSourceNote).toHaveBeenCalledWith("note-a1", { done: true });
    expect(getOpenPointsButton().textContent).toBe("9 offen");
  });

  it("says “Nichts offen” when no room names anything, and leads on to the output", async () => {
    // Given
    const { history } = await openApp(ROOM, PROJECT, { getSession: async () => VIEW_WITH_NOTHING_OPEN });
    await settle();

    // Then
    expect(getOpenPointsButton().textContent).toBe("Nichts offen");
    expect(getSheet().querySelector("h2")!.textContent).toBe("Nichts offen.");

    // When
    await click([...getSheet().querySelectorAll("button")].find((button) => button.textContent === "Zur Ausgabe"));

    // Then
    expect(history.location.pathname).toBe(`/session/${SESSION_ID}/output`);
  });
});

describe("the end of the time axis", () => {
  it.each`
    case                            | sessionView                                                                   | isDone
    ${"all three tasks done"}       | ${VIEW_WITH_TIMELINE_DONE}                                                    | ${true}
    ${"a scan page still open"}     | ${{ ...VIEW_WITH_TIMELINE_DONE, scanPages: VIEW_WITH_OPEN_POINTS.scanPages }} | ${false}
    ${"a contradiction still open"} | ${{ ...VIEW_WITH_TIMELINE_DONE, sources: VIEW_WITH_OPEN_POINTS.sources }}     | ${false}
    ${"a clock still to sync"}      | ${{ ...VIEW_WITH_TIMELINE_DONE, devices: VIEW_WITH_OPEN_POINTS.devices }}     | ${false}
  `("is reached with $case: $isDone", ({ sessionView, isDone }) => {
    expect(isTimelineWorkDone(sessionView)).toBe(isDone);
  });
});
