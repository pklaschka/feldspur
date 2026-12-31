// @vitest-environment happy-dom
/**
 * Diary lines in the viewer (`packages/media/src/viewer/html.ts`, `runtime.ts`): the buttons to the context stand
 * right after the entry's own text, before its margin notes, and the search still finds the margin notes. In the
 * app's DOM stand-in, because the viewer's script runs in a browser.
 */
import { ProjectStore } from "@feldspur/core";
import { contextKey } from "@feldspur/core/resolve";
import { createSessionTranscript, getViewerParts } from "@feldspur/media";
import { readMp4Audio } from "../../../../packages/media/src/viewer/mp4-audio.ts";
import { runViewer } from "@feldspur/media/viewer-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { getHighlightedTexts, stubHighlights } from "../stand-in-highlights.ts";

beforeEach(stubHighlights);
afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("Diary line in the viewer", () => {
  it("shows the context buttons after the diary entry's own text, before its margin notes", () => {
    const diaryEntryLine = showViewer();
    const parts = [...diaryEntryLine.querySelectorAll(".line-content > .body, .line-content > .context-refs")];
    expect(parts.map((part) => [part.className, part.textContent!.trim()])).toEqual([
      ["body", "Kurzform: Ankunft am Markt"],
      ["context-refs", "→ K 1Lageplan"],
      ["body", "Randnotiz: Kurzform: Regen am Nachmittag"],
    ]);
  });

  it("finds a margin note when searching", () => {
    // Given: the viewer with the diary line
    showViewer();
    // When: searching for a word of the margin note
    const searchField = document.getElementById("search-query") as HTMLInputElement;
    searchField.value = "Regen";
    searchField.dispatchEvent(new Event("input", { bubbles: true }));
    // Then: the word is marked in the line
    expect(getHighlightedTexts("search-match")).toEqual(["Regen"]);
  });
});

/** The viewer's page in the document, with its script started as in the app. */
function showViewer(): HTMLElement {
  const sessionTranscript = createDiarySessionTranscript();
  const parts = getViewerParts(sessionTranscript, { mediaFileName: "montage.mp4", stills: new Map(), app: true });
  document.body.innerHTML = parts.body;
  runViewer(readMp4Audio, { video: document.createElement("video"), mix: () => {} });
  return document.querySelector<HTMLElement>(".transcript-line.kind-diary")!;
}

/** A session with a diary entry that mentions a context item and has a margin note “Regen am Nachmittag”. */
function createDiarySessionTranscript() {
  const store = ProjectStore.open(":memory:");
  const sessionId = store.addSession({ title: "Test", date: "2026-09-14" }).id;
  const device = store.addDevice({ sessionId, label: "Tagebuch" });
  const page = store.addSource({
    sessionId,
    deviceId: device.id,
    originalPath: "/x",
    sizeBytes: 1,
    metadata: {},
    sourceKind: "diary",
    fileName: "S01.jpg",
    sha256: fakeSha256(1),
    durationMs: null,
  });
  const frame = (top: number) => ({ sourceId: page.id, scanPageIndex: 0, x: 0, y: top, width: 0.6, height: 0.1 });
  const sitePlan = store.addDiaryEntry({
    sessionId,
    frames: [frame(0.6)],
    notedAtPlainDateTimeMs: null,
    role: "context",
    title: "Lageplan",
    diaryEntryMode: "short",
    shortText: "Plan des Markts",
  });
  const diaryEntry = store.addDiaryEntry({
    sessionId,
    frames: [frame(0)],
    notedAtPlainDateTimeMs: getPlainDateTimeMsAt(10, 5),
    diaryEntryMode: "short",
    shortText: "Ankunft am Markt",
    contextRefs: [contextKey.diaryEntry(sitePlan.id)],
  });
  store.addDiaryEntry({
    sessionId,
    frames: [frame(0.3)],
    notedAtPlainDateTimeMs: null,
    diaryEntryMode: "short",
    shortText: "Regen am Nachmittag",
    marginNoteOfDiaryEntryId: diaryEntry.id,
  });
  const sessionTranscript = createSessionTranscript(store, sessionId, { montageMode: "realtime" });
  store.close();
  return sessionTranscript;
}

function fakeSha256(seedNumber: number) {
  return seedNumber.toString(16).padStart(64, "0");
}
function getPlainDateTimeMsAt(hours: number, minutes: number) {
  return Date.UTC(2026, 8, 14, hours, minutes);
}
