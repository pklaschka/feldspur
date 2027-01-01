// @vitest-environment happy-dom
/**
 * Room “Zeitachse”, “Vorschläge aus den Tonspuren suchen” (`apps/desktop/src/renderer/rooms/timeline`): the audio
 * analysis as the user meets it in the task panel. The main process holds the run; the tests play its part.
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { defineErrors, defineOutsideError, toWire } from "@feldspur/core/errors";
import type { AnalysisRun, SessionView } from "../../../../../../src/shared/api/index.ts";
import {
  ENVELOPES,
  PROJECT,
  SESSION_ID,
  SESSION_VIEW,
} from "../../../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { resetRoomStores, type Platform } from "../../../../../../src/renderer/platform/index.ts";
import { click, closeApps, getToasts, openApp, settle } from "../../../../shell/shell-app.tsx";

type AnalysisResult = Awaited<ReturnType<Platform["analyze"]>>;

const ROOM = `/session/${SESSION_ID}/timeline`;
const SEARCH = "Vorschläge aus den Tonspuren suchen";

/** The session before any search: no suggestion, no audio track compared. */
const BEFORE_SEARCH: SessionView = { ...SESSION_VIEW, proposals: [] };
/** The session after a search that matched nothing: every audio track is compared. */
const WITHOUT_MATCH: SessionView = {
  ...BEFORE_SEARCH,
  sources: SESSION_VIEW.sources.map((source) => ({
    ...source,
    hasAudioAnalysis: source.sourceKind === "audio" || source.sourceKind === "video",
  })),
};

describe("searching the audio tracks for suggestions", () => {
  afterEach(() => {
    closeApps();
    resetRoomStores();
  });

  it("has a button whose name stays whole, with the words marked that give way where the task panel is narrow", async () => {
    // Given
    const app = await openSearchingApp();
    // Then: the name is the long one, and “Vorschläge suchen” is what is left without the marked words; the browser
    // shows the two spaces around them as one
    const button = app.getButton(SEARCH)!;
    const marked = button.querySelector("small[class]")!;
    expect(marked.textContent).toBe("aus den Tonspuren");
    expect(button.textContent!.replace(marked.textContent!, "").replace(/\s+/, " ")).toBe("Vorschläge suchen");
  });

  it("shows a search that already runs when the window opens, as the main process tells it", async () => {
    // Given: the main process is at audio track 2 of 5
    const running: AnalysisRun = { sessionId: SESSION_ID, done: 2, total: 5, fileName: "a.wav", cancelling: false };

    // When
    const app = await openSearchingApp({ getAnalysisRun: vi.fn(async () => running) });

    // Then: the task panel shows it in place of the button, without having started anything
    expect(app.getProgressBar()?.value).toBe(0.4);
    expect(app.getSearchStatus()?.textContent).toBe("Tonspur 3 von 5 · a.wav");
    expect(app.getButton(SEARCH)).toBeUndefined();
    expect(app.mainProcess.analyze).not.toHaveBeenCalled();
  });

  it("starts the search for the session and follows how far it has come", async () => {
    // Given
    const app = await openSearchingApp();

    // When
    await click(app.getButton(SEARCH));
    await app.reportProgress(1, 4, "V-02.mp4");

    // Then
    expect(app.mainProcess.analyze).toHaveBeenCalledExactlyOnceWith(SESSION_ID);
    expect(app.getProgressBar()?.value).toBe(0.25);
    expect(app.getSearchStatus()?.textContent).toBe("Tonspur 2 von 4 · V-02.mp4");
  });

  it("puts the suggestions into the table and says how many wait", async () => {
    // Given
    const app = await openSearchingApp();
    await click(app.getButton(SEARCH));

    // When: the search ends with the suggestion for the phone
    await app.endSearch({ sessionView: SESSION_VIEW, analyzed: 3, failed: null, anchorSearchIssue: null });

    // Then
    expect(getToasts()).toEqual(["Tonspuren verglichen: ein Vorschlag."]);
    expect(app.getRoom().textContent).toContain("Vorschlag: 0:12 vor");
    expect(app.getButton(SEARCH)).toBeDefined();
    expect(app.getProgressBar()).toBeNull();
  });

  it("draws the envelope anew after a search, though as many audio tracks are analysed as before", async () => {
    // Given: a session whose audio tracks are all analysed, the first with an envelope of three values
    const sourceId = Object.keys(ENVELOPES)[0]!;
    const getEnvelopes = vi.fn(async () => ({
      [sourceId]: { rate: 4, loudnessValues: Uint8Array.from([10, 200, 40]) },
    }));
    const app = await openSearchingApp({ getSession: vi.fn(async () => SESSION_VIEW), getEnvelopes });
    const getCanvas = () => app.getRoom().querySelector<HTMLCanvasElement>(`[data-item-id="${sourceId}"] canvas`);
    expect(getCanvas()?.width).toBe(3);
    await click(app.getButton(SEARCH));

    // When: the search analyses the track again (a newer kind of analysis) and its envelope has five values now
    getEnvelopes.mockResolvedValue({ [sourceId]: { rate: 4, loudnessValues: Uint8Array.from([10, 200, 40, 90, 30]) } });
    await app.endSearch({ sessionView: SESSION_VIEW, analyzed: 1, failed: null, anchorSearchIssue: null });

    // Then
    expect(getEnvelopes).toHaveBeenCalledTimes(2);
    expect(getCanvas()?.width).toBe(5);
  });

  it("says “kein Vorschlag” for a device whose audio tracks matched nothing", async () => {
    // Given
    const app = await openSearchingApp();
    expect(app.getRoom().textContent).not.toContain("Kein gemeinsamer Ton");
    await click(app.getButton(SEARCH));

    // When
    await app.endSearch({ sessionView: WITHOUT_MATCH, analyzed: 3, failed: null, anchorSearchIssue: null });

    // Then
    expect(getToasts()).toEqual(["Tonspuren verglichen: kein Vorschlag."]);
    expect(app.getRoom().textContent).toContain("Kein gemeinsamer Ton mit einer anderen Aufnahme.");
  });

  it.each`
    anchorSearchIssue                                       | message
    ${{ issueKind: "referenceUntimed", sourceIds: ["a1"] }} | ${"A-01 hat noch keine Uhrzeit. Trag eine ungefähre ein, dann kann Feldspur vergleichen."}
    ${{ issueKind: "everyClockAnchored" }}                  | ${"Nichts zu vergleichen: Jede Uhr mit Ton hat schon einen Anker. Lösch einen Anker, um seine Uhr neu zu suchen."}
    ${{ issueKind: "oneDeviceWithSound" }}                  | ${"Nichts zu vergleichen: Nur ein Gerät hat Aufnahmen mit Ton. Setz für andere Uhren Anker von Hand."}
  `(
    "says why nothing was compared and what helps, not that the audio tracks were compared ($anchorSearchIssue.issueKind)",
    async ({ anchorSearchIssue, message }) => {
      // Given
      const app = await openSearchingApp();
      await click(app.getButton(SEARCH));

      // When: the search ends without having compared two recordings
      await app.endSearch({ sessionView: BEFORE_SEARCH, analyzed: 0, failed: null, anchorSearchIssue });

      // Then
      expect(getToasts()).toEqual([message]);
    },
  );

  it("asks the main process to stop and keeps what was compared", async () => {
    // Given
    const app = await openSearchingApp();
    await click(app.getButton(SEARCH));

    // When
    await click(app.getButton("Abbrechen"));

    // Then: the button rests while the main process winds down
    expect(app.mainProcess.cancelAnalyze).toHaveBeenCalledExactlyOnceWith(SESSION_ID);
    expect(app.getButton("Abbrechen")?.getAttribute("aria-disabled")).toBe("true");
    expect(app.getRoom().textContent).toContain("Feldspur bricht ab.");

    // When: the main process has stopped
    await app.endSearch({
      sessionView: BEFORE_SEARCH,
      analyzed: 0,
      failed: null,
      anchorSearchIssue: null,
      cancelled: true,
    });

    // Then
    expect(getToasts()).toEqual(["Suche abgebrochen. Was schon verglichen ist, bleibt."]);
    expect(app.getButton(SEARCH)).toBeDefined();
  });

  it("names the audio tracks that could not be compared until the note is hidden", async () => {
    // Given: a search that could not read one of three audio tracks
    const E = defineErrors("main/ipc/sync", {
      sourcesNotAnalyzed: defineOutsideError<{ count: number; total: number }>(),
    });
    const failed = toWire(E.sourcesNotAnalyzed({ count: 1, total: 3 }, { errors: [new Error("unreadable")] }));
    const app = await openSearchingApp();
    await click(app.getButton(SEARCH));

    // When
    await app.endSearch({ sessionView: SESSION_VIEW, analyzed: 2, failed, anchorSearchIssue: null });

    // Then
    expect(app.getRoom().textContent).toContain("Eine von 3 Tonspuren");

    // When
    await click(app.getButton("Ausblenden"));

    // Then
    expect(app.getRoom().textContent).not.toContain("Eine von 3 Tonspuren");
  });

  it("shows why a search failed as a whole", async () => {
    // Given
    const app = await openSearchingApp();
    await click(app.getButton(SEARCH));

    // When
    await app.failSearch(new Error("no ffmpeg"));

    // Then: the note is shown above the table and the search can be started again
    expect(app.getRoom().querySelector('[role="alert"]')).not.toBeNull();
    expect(app.getButton(SEARCH)).toBeDefined();
  });

  it("rests while the audio tracks of another session are compared", async () => {
    // Given
    const running: AnalysisRun = { sessionId: "other", done: 1, total: 2, fileName: "b.wav", cancelling: false };

    // When
    const app = await openSearchingApp({ getAnalysisRun: vi.fn(async () => running) });

    // Then: the button rests, but can still be reached to say why
    expect(app.getButton(SEARCH)?.getAttribute("aria-disabled")).toBe("true");
    expect(app.getButton(SEARCH)?.disabled).toBe(false);
    expect(app.getProgressBar()).toBeNull();

    // When
    await click(app.getButton(SEARCH));

    // Then
    expect(app.mainProcess.analyze).not.toHaveBeenCalled();
  });

  it("starts one search for two clicks in a row", async () => {
    // Given: the main process says nothing before it answers
    const app = await openSearchingApp({ analyze: vi.fn(() => new Promise<AnalysisResult>(() => {})) });

    // When
    await click(app.getButton(SEARCH));
    await click(app.getButton(SEARCH));

    // Then
    expect(app.mainProcess.analyze).toHaveBeenCalledOnce();
  });

  it("works up to the last audio track and then says that it looks for suggestions", async () => {
    // Given
    const app = await openSearchingApp();
    await click(app.getButton(SEARCH));

    // When: every audio track is read
    await app.reportProgress(4, 4, "");

    // Then
    expect(app.getSearchStatus()?.textContent).toBe("Vorschläge werden gesucht.");
    expect(app.getProgressBar()?.value).toBe(1);
  });

  it("keeps its live region and the keyboard focus when button and running search take each other's place", async () => {
    // Given
    const app = await openSearchingApp();
    const searchStatus = app.getSearchStatus();
    expect(searchStatus?.textContent).toBe("");
    app.getButton(SEARCH)?.focus();

    // When
    await click(app.getButton(SEARCH));

    // Then: the same region says it, and focus is on “Abbrechen”
    expect(app.getSearchStatus()).toBe(searchStatus);
    expect(searchStatus?.textContent).toBe("Tonspuren werden verglichen.");
    expect(document.activeElement).toBe(app.getButton("Abbrechen"));

    // When: “Abbrechen”, and the main process stops
    await click(app.getButton("Abbrechen"));
    expect(document.activeElement).toBe(app.getButton("Abbrechen"));
    await app.endSearch({
      sessionView: BEFORE_SEARCH,
      analyzed: 0,
      failed: null,
      anchorSearchIssue: null,
      cancelled: true,
    });

    // Then
    expect(app.getSearchStatus()).toBe(searchStatus);
    expect(searchStatus?.textContent).toBe("");
    expect(document.activeElement).toBe(app.getButton(SEARCH));
  });
});

/** An app whose main process compares audio tracks until the test lets the search end. */
async function openSearchingApp(calls: Partial<Platform> = {}) {
  let finishSearch: (result: AnalysisResult) => void = () => {};
  let failSearch: (error: unknown) => void = () => {};
  const searchAnswer = new Promise<AnalysisResult>((resolve, reject) => {
    finishSearch = resolve;
    failSearch = reject;
  });
  // The main process holds the run and says it in full whenever it changes.
  let currentRun: AnalysisRun | null = null;
  let hearRun: (announcedRun: AnalysisRun | null) => void = () => {};
  const announceRun = (nextRun: AnalysisRun | null) => hearRun((currentRun = nextRun));
  const mainProcess = {
    getSession: vi.fn(async () => BEFORE_SEARCH),
    getAnalysisRun: vi.fn(async () => currentRun),
    onAnalysisRun: vi.fn((listener: typeof hearRun) => {
      hearRun = listener;
      return () => {};
    }),
    analyze: vi.fn((sessionId: string) => {
      announceRun({ sessionId, done: 0, total: 0, fileName: "", cancelling: false });
      return searchAnswer;
    }),
    cancelAnalyze: vi.fn(async () => announceRun(currentRun && { ...currentRun, cancelling: true })),
    ...calls,
  };
  const app = await openApp(ROOM, PROJECT, mainProcess);
  const getRoom = () => app.host.querySelector("main")!;
  const settleAfter = (action: () => void) =>
    act(async () => {
      action();
      await settle();
    });
  return {
    ...app,
    mainProcess,
    getRoom,
    getButton: (name: string) =>
      [...getRoom().querySelectorAll("button")].find((button) => button.textContent === name),
    getProgressBar: () => getRoom().querySelector("progress"),
    getSearchStatus: () => getRoom().querySelector("output"),
    reportProgress: (done: number, total: number, fileName: string) =>
      settleAfter(() => announceRun(currentRun && { ...currentRun, done, total, fileName })),
    endSearch: (result: AnalysisResult) =>
      settleAfter(() => {
        announceRun(null);
        finishSearch(result);
      }),
    failSearch: (error: unknown) =>
      settleAfter(() => {
        announceRun(null);
        failSearch(error);
      }),
  };
}
