// @vitest-environment happy-dom
/**
 * Room “Zeitachse”, “Vorschläge aus den Tonspuren suchen” (`apps/desktop/src/renderer/rooms/timeline`): the audio
 * analysis as the user meets it in the work area. The main process holds the run; the tests play its part.
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { defineErrors, outside, toWire } from "@feldspur/core/errors";
import type { AnalysisRun, SessionView } from "../src/shared/api.ts";
import { PROJECT, SESSION_ID, VIEW } from "../src/renderer/gallery/fixtures.ts";
import { resetRoomStores, type Platform } from "../src/renderer/platform/index.ts";
import { click, closeApps, getToasts, openApp, settle } from "./shell-app.tsx";

const ROOM = `/session/${SESSION_ID}/timeline`;
const SEARCH = "Vorschläge aus den Tonspuren suchen";
type AnalysisResult = Awaited<ReturnType<Platform["analyze"]>>;

/** The session before any search: no suggestion, no sound track compared. */
const BEFORE_SEARCH: SessionView = { ...VIEW, proposals: [] };
/** The session after a search that matched nothing: every sound track is compared. */
const WITHOUT_MATCH: SessionView = {
  ...BEFORE_SEARCH,
  rows: VIEW.rows.map((row) => ({ ...row, hasAudioAnalysis: row.kind === "audio" || row.kind === "video" })),
};

/** An app whose main process compares sound tracks until the test lets the search end. */
async function openSearchingApp(calls: Partial<Platform> = {}) {
  let finish: (result: AnalysisResult) => void = () => {};
  let fail: (error: unknown) => void = () => {};
  const ending = new Promise<AnalysisResult>((resolve, reject) => {
    finish = resolve;
    fail = reject;
  });
  // The main process holds the run and says it in full whenever it changes.
  let running: AnalysisRun | null = null;
  let heard: (run: AnalysisRun | null) => void = () => {};
  const say = (next: AnalysisRun | null) => heard((running = next));
  const main = {
    getSession: vi.fn(async () => BEFORE_SEARCH),
    getAnalysisRun: vi.fn(async () => running),
    onAnalysisRun: vi.fn((listener: typeof heard) => {
      heard = listener;
      return () => {};
    }),
    analyze: vi.fn((sessionId: string) => {
      say({ sessionId, done: 0, total: 0, fileName: "", cancelling: false });
      return ending;
    }),
    cancelAnalyze: vi.fn(async () => say(running && { ...running, cancelling: true })),
    ...calls,
  };
  const app = await openApp(ROOM, PROJECT, main);
  const getRoom = () => app.host.querySelector("main")!;
  const settleAfterSaying = (action: () => void) =>
    act(async () => {
      action();
      await settle();
    });
  return {
    ...app,
    main,
    room: getRoom,
    button: (name: string) => [...getRoom().querySelectorAll("button")].find((b) => b.textContent === name),
    progress: () => getRoom().querySelector("progress"),
    report: (done: number, total: number, fileName: string) =>
      settleAfterSaying(() => say(running && { ...running, done, total, fileName })),
    end: (result: AnalysisResult) =>
      settleAfterSaying(() => {
        say(null);
        finish(result);
      }),
    fail: (error: unknown) =>
      settleAfterSaying(() => {
        say(null);
        fail(error);
      }),
  };
}

describe("searching the sound tracks for suggestions", () => {
  afterEach(() => {
    closeApps();
    resetRoomStores();
  });

  it("shows a search that already runs when the window opens, as the main process tells it", async () => {
    // Given: the main process is at sound track 2 of 5
    const running: AnalysisRun = { sessionId: SESSION_ID, done: 2, total: 5, fileName: "a.wav", cancelling: false };

    // When
    const app = await openSearchingApp({ getAnalysisRun: vi.fn(async () => running) });

    // Then: the work area shows it in place of the button, without having started anything
    expect(app.progress()?.value).toBe(0.4);
    expect(app.room().textContent).toContain("Tonspur 2 von 5 · a.wav");
    expect(app.button(SEARCH)).toBeUndefined();
    expect(app.main.analyze).not.toHaveBeenCalled();
  });

  it("starts the search for the session and follows how far it has come", async () => {
    // Given
    const app = await openSearchingApp();

    // When
    await click(app.button(SEARCH));
    await app.report(1, 4, "V-02.mp4");

    // Then
    expect(app.main.analyze).toHaveBeenCalledExactlyOnceWith(SESSION_ID);
    expect(app.progress()?.value).toBe(0.25);
    expect(app.room().textContent).toContain("Tonspur 1 von 4 · V-02.mp4");
  });

  it("puts the suggestions into the table and says how many wait", async () => {
    // Given
    const app = await openSearchingApp();
    await click(app.button(SEARCH));

    // When: the search ends with the suggestion for the phone
    await app.end({ view: VIEW, analyzed: 3, failed: null });

    // Then
    expect(getToasts()).toEqual(["Tonspuren verglichen: 1 Vorschlag."]);
    expect(app.room().textContent).toContain("Vorschlag: 0:12 vor");
    expect(app.button(SEARCH)).toBeDefined();
    expect(app.progress()).toBeNull();
  });

  it("says “kein Vorschlag” for a device whose sound tracks matched nothing", async () => {
    // Given
    const app = await openSearchingApp();
    expect(app.room().textContent).not.toContain("Kein gemeinsamer Ton");
    await click(app.button(SEARCH));

    // When
    await app.end({ view: WITHOUT_MATCH, analyzed: 3, failed: null });

    // Then
    expect(getToasts()).toEqual(["Tonspuren verglichen: kein Vorschlag."]);
    expect(app.room().textContent).toContain("Kein gemeinsamer Ton mit einer anderen Aufnahme.");
  });

  it("asks the main process to stop and keeps what was compared", async () => {
    // Given
    const app = await openSearchingApp();
    await click(app.button(SEARCH));

    // When
    await click(app.button("Abbrechen"));

    // Then: the button rests while the main process winds down
    expect(app.main.cancelAnalyze).toHaveBeenCalledExactlyOnceWith(SESSION_ID);
    expect(app.button("Abbrechen")?.disabled).toBe(true);
    expect(app.room().textContent).toContain("Feldspur bricht ab.");

    // When: the main process has stopped
    await app.end({ view: BEFORE_SEARCH, analyzed: 0, failed: null, cancelled: true });

    // Then
    expect(getToasts()).toEqual(["Suche abgebrochen. Was schon verglichen ist, bleibt."]);
    expect(app.button(SEARCH)).toBeDefined();
  });

  it("names the sound tracks that could not be compared until the note is hidden", async () => {
    // Given: a search that could not read one of three sound tracks
    const E = defineErrors("main/ipc/sync", { sourcesNotAnalyzed: outside<{ count: number; total: number }>() });
    const failed = toWire(E.sourcesNotAnalyzed({ count: 1, total: 3 }, { errors: [new Error("unreadable")] }));
    const app = await openSearchingApp();
    await click(app.button(SEARCH));

    // When
    await app.end({ view: VIEW, analyzed: 2, failed });

    // Then
    expect(app.room().textContent).toContain("Eine von 3 Tonspuren");

    // When
    await click(app.button("Ausblenden"));

    // Then
    expect(app.room().textContent).not.toContain("Eine von 3 Tonspuren");
  });

  it("shows why a search failed as a whole", async () => {
    // Given
    const app = await openSearchingApp();
    await click(app.button(SEARCH));

    // When
    await app.fail(new Error("no ffmpeg"));

    // Then: the note stands above the table and the search can be started again
    expect(app.room().querySelector('[role="alert"]')).not.toBeNull();
    expect(app.button(SEARCH)).toBeDefined();
  });

  it("rests while the sound tracks of another session are compared", async () => {
    // Given
    const running: AnalysisRun = { sessionId: "other", done: 1, total: 2, fileName: "b.wav", cancelling: false };

    // When
    const app = await openSearchingApp({ getAnalysisRun: vi.fn(async () => running) });

    // Then
    expect(app.button(SEARCH)?.disabled).toBe(true);
    expect(app.progress()).toBeNull();
  });
});
