// @vitest-environment happy-dom
/**
 * Room “Transkription”, its frame and the list on the left: what the address opens, the address that names nothing,
 * a recording that is gone, the rows with their states, the filter, the search, and the order of the context items by
 * keyboard.
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { PROJECT, SESSION_ID } from "../src/renderer/gallery/fixtures.ts";
import { TRANSCRIPTION_VIEW } from "../src/renderer/gallery/transcription-fixture.ts";
import { resetRoomStores, type Platform } from "../src/renderer/platform/index.ts";
import { transcription } from "../src/renderer/rooms/transcription/store.ts";
import type { SessionView } from "../src/shared/api.ts";
import { click, closeApps, createSessionView, openApp, settle, type } from "./shell-app.tsx";

const ROOM = `/session/${SESSION_ID}/transcription`;

// happy-dom cannot run pdf.js: the diary transcription sheet says so in the place of a PDF scan page.
vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: {},
  getDocument: () => ({ promise: Promise.reject(new TypeError("no pdf.js in tests")) }),
}));

describe("room “Transkription”: address and list", () => {
  afterEach(() => {
    closeApps();
    resetRoomStores();
    vi.restoreAllMocks();
  });

  it("opens the recording the address names at the point it names", async () => {
    // Given an address with a recording and a point in it
    // When the room opens there
    await openRoom(`${ROOM}?source=v2&at=502000`);
    // Then the recording is marked as open and the room stands at that point
    expect(getOpenRow()!.textContent).toContain("V-02");
    expect(transcription.get().positionMediaMsBySourceId).toEqual({ v2: 502_000 });
    expect(transcription.get().lastSubjectSearch).toEqual({ source: "v2" });
  });

  it("replaces an address that names nothing by the first recording without lines", async () => {
    // Given the bare address of the room
    // When the room opens
    const { history } = await openRoom(ROOM);
    // Then the address names V-03 (the first without lines), in place of the bare one: nothing to go back to
    expect(history.location.search).toBe("?source=v3");
    expect(history.length).toBe(1);
    expect(getOpenRow()!.textContent).toContain("V-03");
  });

  it("says so when the address names something that is gone, and keeps the list", async () => {
    await openRoom(`${ROOM}?source=gone`);
    expect(document.querySelector("main")!.textContent).toContain("Das gibt es nicht mehr.");
    expect(getOpenRow()).toBeNull();
    expect(getRows().length).toBeGreaterThan(0);
  });

  it("shows where to get material in a session without anything to transcribe", async () => {
    await openRoom(ROOM, {}, createSessionView(SESSION_ID));
    expect(document.querySelector("main")!.textContent).toContain(
      "Hier gibt es noch nichts zum Mitschreiben oder Abtippen.",
    );
    expect(getRows()).toHaveLength(0);
  });

  it("lists recordings, diary, context and photos with their states", async () => {
    await openRoom(`${ROOM}?source=v2`);
    expect(getRowTexts()).toEqual([
      "A-01ZOOM0001360 Zeilen",
      "V-01C000114",
      "V-03PXL_20260914_102412noch nichts",
      "V-02C000238",
      "V-04C0003Original fehlt",
      "V-05C0004Original fehlt",
      "A-02ZOOM0002noch nichts",
      "T-01S. 1abgetippt",
      "T-02S. 2–A12 von 3 abgetippt",
      "K 1Zwischenstand",
      "K 2Lageplan",
    ]);
    expect(getList().querySelector("button[aria-expanded]")!.textContent).toBe("14 Motive");
  });

  it("narrows the recordings to those without lines and back, keeping the open one", async () => {
    // Given the list with V-02 (38 lines) open
    await openRoom(`${ROOM}?source=v2`);
    expect(getWithoutTranscriptLinesSwitch().textContent).toBe("2 noch ohne Zeilen");
    // When the switch in the heading is pressed
    await click(getWithoutTranscriptLinesSwitch());
    // Then only recordings without lines and the open one remain, and the switch offers the way back
    expect(getRowTexts().filter((text) => /^[AV]-/.test(text))).toEqual([
      "V-03PXL_20260914_102412noch nichts",
      "V-02C000238",
      "A-02ZOOM0002noch nichts",
    ]);
    expect(getWithoutTranscriptLinesSwitch().getAttribute("aria-pressed")).toBe("true");
    expect(getWithoutTranscriptLinesSwitch().textContent).toBe("Alle zeigen");
    await click(getWithoutTranscriptLinesSwitch());
    expect(getRows()).toHaveLength(11);
  });

  it("opens the diary entry a row stands for", async () => {
    const { history } = await openRoom(`${ROOM}?source=v2`);
    // When the row of T-02 is clicked: its first entry not typed up opens
    await click(findRow("T-02"));
    expect(history.location.search).toBe("?diaryEntry=e2");
    expect(getOpenRow()!.textContent).toContain("T-02");
  });

  it("shows the hits of a search in place of the sections and jumps to a hit", async () => {
    // Given the list
    const { history } = await openRoom(`${ROOM}?source=v2`);
    // When words are typed into the search field
    await type(getSearchField(), "morgens sechs");
    // Then hits take the place of the sections, the found words marked
    expect(getList().textContent).toMatch(/\d+ Treffer/);
    expect(getList().querySelectorAll("h3")).toHaveLength(0);
    expect([...getRows()[0]!.querySelectorAll("mark")].map((mark) => mark.textContent)).toEqual(["morgens", "sechs"]);
    // When the first hit is clicked
    await click(getRows()[0]);
    // Then the room stands at that line and points it out
    expect(history.location.search).toMatch(/^\?source=a1&at=\d+$/);
    expect(transcription.get().highlight).toMatchObject({ kind: "transcriptLine" });
  });

  it("says when a search finds nothing, and Esc in the field brings the sections back", async () => {
    await openRoom(`${ROOM}?source=v2`);
    await type(getSearchField(), "Riesenrad");
    expect(getList().textContent).toContain("Nichts gefunden für „Riesenrad“.");
    await act(async () => {
      getSearchField().dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      await settle();
    });
    expect(getSearchField().value).toBe("");
    expect(getRows()).toHaveLength(11);
  });

  it("steps through the rows with the arrow keys", async () => {
    await openRoom(`${ROOM}?source=v2`);
    getRows()[0]!.focus();
    await act(async () => {
      getRows()[0]!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    });
    expect(document.activeElement).toBe(getRows()[1]);
  });

  it.each`
    key            | rowStart | contextPosition
    ${"ArrowUp"}   | ${"K 2"} | ${1}
    ${"ArrowDown"} | ${"K 1"} | ${2}
  `(
    "moves the focused context item $rowStart with Alt + $key to position $contextPosition",
    async ({ key, rowStart, contextPosition }) => {
      // Given the keyboard focus on a context row
      const moveContext = vi.fn(async (..._args: unknown[]) => TRANSCRIPTION_VIEW);
      await openRoom(`${ROOM}?source=v2`, { moveContext });
      findRow(rowStart).focus();
      // When Alt + arrow is pressed
      await pressAltArrow(key);
      // Then the item is moved to the contextPosition before or after
      const contextKey = TRANSCRIPTION_VIEW.context.find((context) => context.contextPosition !== contextPosition)!.key;
      expect(moveContext).toHaveBeenCalledExactlyOnceWith(contextKey, contextPosition);
    },
  );

  it("does not move a context item at the end of the list, nor from a row that is none", async () => {
    const moveContext = vi.fn(async (..._args: unknown[]) => TRANSCRIPTION_VIEW);
    await openRoom(`${ROOM}?source=v2`, { moveContext });
    findRow("K 1").focus();
    await pressAltArrow("ArrowUp");
    findRow("V-01").focus();
    await pressAltArrow("ArrowDown");
    expect(moveContext).not.toHaveBeenCalled();
  });

  it("sorts the context items by page", async () => {
    const sortContextByPage = vi.fn(async (..._args: unknown[]) => TRANSCRIPTION_VIEW);
    await openRoom(`${ROOM}?source=v2`, { sortContextByPage });
    await click([...getList().querySelectorAll("button")].find((button) => button.textContent === "Nach Seite ordnen"));
    expect(sortContextByPage).toHaveBeenCalledExactlyOnceWith(SESSION_ID);
  });
});

function getRowTexts() {
  return getRows().map(getSeenText);
}

function getRows() {
  return [...getList().querySelectorAll<HTMLAnchorElement>("a[data-list-row]")];
}

function getList() {
  return document.querySelector("main nav")!;
}

function findRow(start: string) {
  return getRows().find((row) => row.textContent.startsWith(start))!;
}
function getOpenRow() {
  return getList().querySelector('a[aria-current="true"]');
}
function getSearchField() {
  return getList().querySelector<HTMLInputElement>('input[type="search"]')!;
}
function getWithoutTranscriptLinesSwitch() {
  return getList().querySelector<HTMLButtonElement>("button[aria-pressed]")!;
}

/** The text of a row as it is seen: without what only screen readers get. */
function getSeenText(row: Element) {
  const copy = row.cloneNode(true) as Element;
  for (const hidden of copy.querySelectorAll("[data-visually-hidden]")) hidden.remove();
  // `MiddleTruncatedText` draws its two parts with the stylesheet.
  for (const drawn of copy.querySelectorAll<HTMLElement>("[data-text]")) drawn.textContent = drawn.dataset.text!;
  return copy.textContent;
}

/**
 * Presses Alt + an arrow key on the document. happy-dom answers `getModifierState("AltGraph")` with yes whenever Alt
 * is held, and the key binding then takes the press for a typed character; the event says what a browser would.
 */
async function pressAltArrow(key: "ArrowUp" | "ArrowDown"): Promise<void> {
  const event = new KeyboardEvent("keydown", { key, code: key, altKey: true, bubbles: true });
  Object.defineProperty(event, "getModifierState", { value: (modifier: string) => modifier === "Alt" });
  await act(async () => {
    document.dispatchEvent(event);
    await settle();
  });
}

function openRoom(at: string, calls: Partial<Platform> = {}, sessionView: SessionView = TRANSCRIPTION_VIEW) {
  return openApp(at, PROJECT, { getSession: async () => sessionView, ...calls });
}
