// @vitest-environment happy-dom
/**
 * Room “Zeitachse”, the tasks of the task panel (`apps/desktop/src/renderer/rooms/timeline`): each task has its own
 * address (`/session/<session>/timeline/clocks|diary|decisions`), the tabs are links to them, and the keys 1, 2 and 3
 * switch between them.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { PROJECT, SESSION_ID, SESSION_VIEW } from "../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { resetRoomStores } from "../../../../src/renderer/platform/roomStore.ts";
import { parseDecisionsTaskSearch } from "../../../../src/renderer/rooms/timeline/model/decisions/decisionsTaskSearch.ts";
import { parseDiaryTaskSearch } from "../../../../src/renderer/rooms/timeline/model/diary/diaryTaskSearch.ts";
import { timeline } from "../../../../src/renderer/rooms/timeline/store.ts";
import { click, closeApps, openApp, press } from "../../shell/shell-app.tsx";
import { standInForPlayersAndWebAudio } from "../../../stand-in-players.ts";

const ROOM = `/session/${SESSION_ID}/timeline`;
const ANCHOR = SESSION_VIEW.anchors[0]!;

describe("tasks of the time axis", () => {
  beforeEach(() => standInForPlayersAndWebAudio());
  afterEach(() => {
    closeApps();
    resetRoomStores();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("leads from the room without a task to “Uhren”, keeping what the address marks", async () => {
    // When
    const { history } = await openRoom(`${ROOM}?source=${SESSION_VIEW.sources[0]!.id}`);

    // Then
    expect(history.location.pathname).toBe(`${ROOM}/clocks`);
    expect(history.location.search).toBe(`?source=${SESSION_VIEW.sources[0]!.id}`);
    expect(getTab("Uhren").getAttribute("aria-current")).toBe("page");
  });

  it("leads from the tab “Zeitachse” in the head back to the task open last", async () => {
    // Given: the diary was open, then the room “Material”
    const { history } = await openRoom(`${ROOM}/diary`);
    await click(document.querySelector('a[data-label="Material"]'));
    expect(history.location.pathname).toBe(`/session/${SESSION_ID}/material`);

    // When
    await click(document.querySelector('a[data-label="Zeitachse"]'));

    // Then
    expect(history.location.pathname).toBe(`${ROOM}/diary`);
    expect(getTab("Tagebuch").getAttribute("aria-current")).toBe("page");
  });

  it("shows its tasks as links with what is open in each, a tooltip that says so and the task's key", async () => {
    // When
    await openRoom(`${ROOM}/clocks`);

    // Then
    expect(getTabs().map((tab) => [tab.textContent, tab.getAttribute("href")])).toEqual([
      ["Uhren2", `${ROOM}/clocks`],
      ["Tagebuch", `${ROOM}/diary`],
      ["Zu entscheiden2", `${ROOM}/decisions`],
    ]);
    expect(getRoom().querySelector('[role="tablist"]')).toBeNull();
    expect(getTooltipOf(getTab("Uhren")).textContent).toBe("Zuerst: 2 Uhren noch nicht abgeglichen1");
    expect(getTab("Uhren").getAttribute("aria-keyshortcuts")).toBe("1");
    expect(getTooltipOf(getTab("Tagebuch")).textContent).toBe("Dann: Jede Scanseite ist eingeordnet2");
    expect(getTooltipOf(getTab("Zu entscheiden")).textContent).toBe(
      "Zuletzt: 2 Punkte, die nur du entscheiden kannst3",
    );
  });

  it("opens a task by its tab, with its own address and lead", async () => {
    // Given
    const { history } = await openRoom(`${ROOM}/clocks`);

    // When
    await click(getTab("Tagebuch"));

    // Then
    expect(history.location.pathname).toBe(`${ROOM}/diary`);
    expect(getTab("Tagebuch").getAttribute("aria-current")).toBe("page");
    expect(getTab("Uhren").hasAttribute("aria-current")).toBe(false);
    expect(getTaskPanel().textContent).toContain("Dann das Tagebuch.");
    expect(getTaskPanel().querySelector("table")).toBeNull();
  });

  it.each`
    code        | task           | lead
    ${"Digit2"} | ${"diary"}     | ${"Dann das Tagebuch."}
    ${"Digit3"} | ${"decisions"} | ${"Zuletzt, was nur du entscheiden kannst."}
  `("switches to the task “$task” with the key $code", async ({ code, task, lead }) => {
    // Given
    const { history } = await openRoom(`${ROOM}/clocks`);

    // When
    await press({ key: code.slice(-1), code });

    // Then
    expect(history.location.pathname).toBe(`${ROOM}/${task}`);
    expect(getTaskPanel().textContent).toContain(lead);

    // When: back with 1
    await press({ key: "1", code: "Digit1" });

    // Then
    expect(history.location.pathname).toBe(`${ROOM}/clocks`);
    expect(getTaskPanel().querySelector("table")).not.toBeNull();
  });

  it("ends a flow of “Uhren” when the task is left", async () => {
    // Given: listening to an anchor in the place of the table
    await openRoom(`${ROOM}/clocks`);
    const menuItem = [...getRoom().querySelectorAll('[role="menuitem"]')].find((item) =>
      item.textContent.includes("Mit A-01 anhören"),
    );
    await click(menuItem);
    expect(timeline.get().taskPanelFlow).not.toBeNull();
    expect(getTab("Uhren").hasAttribute("aria-current")).toBe(false);

    // When
    await press({ key: "2", code: "Digit2" });

    // Then
    expect(timeline.get().taskPanelFlow).toBeNull();
  });

  it.each`
    isInStrictMode | windowKind
    ${false}       | ${"the built app"}
    ${true}        | ${"`vp run dev`"}
  `(
    "leads to “Uhren” when listening to an anchor starts from another task, in $windowKind",
    async ({ isInStrictMode }) => {
      // Given
      const { history } = await openRoom(`${ROOM}/diary?anchor=${ANCHOR.id}`, { isInStrictMode });
      const card = [...getRoom().querySelectorAll("dialog")].find((dialog) =>
        dialog.textContent.includes("Anker: A-01"),
      )!;

      // When
      await click([...card.querySelectorAll("button")].find((button) => button.textContent === "Anhören"));

      // Then
      expect(history.location.pathname).toBe(`${ROOM}/clocks`);
      expect(timeline.get().taskPanelFlow).toEqual({ kind: "anchorCheck", anchorId: ANCHOR.id });
      expect(getTaskPanel().textContent).toContain("Zur Kontrolle anhören");
    },
  );
});

describe("values after the ? of a task", () => {
  it.each`
    search                                                         | expected
    ${{}}                                                          | ${{}}
    ${{ scan: "s1", scanPageIndex: 2, returnTo: "transcription" }} | ${{ scan: "s1", scanPageIndex: 2, returnTo: "transcription" }}
    ${{ scanPageIndex: 2 }}                                        | ${{}}
    ${{ scan: "s1", scanPageIndex: -1 }}                           | ${{ scan: "s1" }}
    ${{ scan: "s1", scanPageIndex: 1.5, returnTo: "material" }}    | ${{ scan: "s1" }}
  `("reads $search for “Tagebuch” as $expected", ({ search, expected }) => {
    expect(parseDiaryTaskSearch(search)).toEqual(expected);
  });

  it.each`
    search                      | expected
    ${{}}                       | ${{}}
    ${{ filter: "conflict" }}   | ${{ filter: "conflict" }}
    ${{ filter: "everything" }} | ${{}}
  `("reads $search for “Zu entscheiden” as $expected", ({ search, expected }) => {
    expect(parseDecisionsTaskSearch(search)).toEqual(expected);
  });
});

function getTaskPanel() {
  return getRoom().querySelector('section[aria-label="Arbeitsbereich"]')!;
}

function getRoom() {
  return document.querySelector("main")!;
}

function getTab(name: string) {
  return getTabs().find((tab) => tab.textContent.startsWith(name))!;
}

function getTabs() {
  return [...getRoom().querySelectorAll<HTMLAnchorElement>('nav[aria-label="Aufgabe"] a')];
}

function getTooltipOf(tab: Element) {
  return document.getElementById(tab.getAttribute("aria-describedby")!)!;
}
function openRoom(at: string, options?: { isInStrictMode: boolean }) {
  return openApp(at, PROJECT, { getSession: async () => SESSION_VIEW }, options);
}
