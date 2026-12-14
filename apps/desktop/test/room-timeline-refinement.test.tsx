// @vitest-environment happy-dom
/**
 * Room “Zeitachse”, fine alignment of an anchor (`apps/desktop/src/renderer/rooms/timeline`): which wave stands
 * still, what the waves show, what a move comes to, and the flow in the task panel.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { Peaks } from "@feldspur/core/waveform";
import type { AlignResult, AnchorRow, SessionView } from "../src/shared/api.ts";
import { PROJECT, SESSION_ID, VIEW } from "../src/renderer/gallery/fixtures.ts";
import { formatDurationDigits } from "../src/renderer/i18n/index.ts";
import { playback, resetRoomStores } from "../src/renderer/platform/index.ts";
import {
  findAnchorRefinement,
  getDrawnMediaRange,
  getRefinedAnchorOffsetMs,
  getRefinementStereoPair,
  getColumnLoudnessFractions,
  isRefinedPointInFile,
  toRefinedAnchorInput,
} from "../src/renderer/rooms/timeline/anchorRefinement.ts";
import { timeline } from "../src/renderer/rooms/timeline/store.ts";
import { showsUndoMessage } from "../src/renderer/shell/history.ts";
import { click, closeApps, fire, getToasts, openApp, press, settleAfter } from "./shell-app.tsx";
import { standInForPlayersAndWebAudio } from "./stand-in-players.ts";

const ROOM = `/session/${SESSION_ID}/timeline`;
/** Ties the recorder's A-01 (6:10 in) to the start of the tripod camera's V-01. */
const ANCHOR = VIEW.anchors[0]!;
const createAnchor = (more: Partial<AnchorRow>): AnchorRow => ({ ...ANCHOR, ...more });
/** The anchor at a point well inside both files, so the device's wave can move both ways. */
const INNER_ANCHOR = createAnchor({ b: { sourceId: ANCHOR.b.sourceId, atMediaMs: 60_000 } });
const INNER_REFINEMENT = findAnchorRefinement(INNER_ANCHOR, VIEW, 167_000)!;
const createPeaks = (fromMediaMs: number, levels: number[], bucketMs: number): Peaks => ({
  fromMediaMs,
  toMediaMs: fromMediaMs + levels.length * bucketMs,
  bucketMs,
  max: Float32Array.from(levels),
  min: Float32Array.from(levels, (level) => -level),
  rms: Float32Array.from(levels),
});

describe("an anchor as fine alignment sees it", () => {
  it("lets the recording of the anchored device move and the other stand still, whichever end it is", () => {
    // When
    const refinement = findAnchorRefinement(ANCHOR, VIEW, null)!;
    const turnedRound = findAnchorRefinement(createAnchor({ a: ANCHOR.b, b: ANCHOR.a }), VIEW, null)!;

    // Then
    expect(refinement.device.id).toBe("tripod");
    expect(refinement.deviceClockPoint.row.id).toBe(ANCHOR.b.sourceId);
    expect(refinement.trueTimePoint).toEqual({
      row: VIEW.rows.find((row) => row.id === ANCHOR.a.sourceId),
      atMediaMs: ANCHOR.a.atMediaMs,
    });
    expect(refinement.deviceClockEndName).toBe("b");
    expect(turnedRound.deviceClockEndName).toBe("a");
    expect(turnedRound.deviceClockPoint.row.id).toBe(ANCHOR.b.sourceId);
  });

  it("finds nothing to align when a file is gone or is no recording", () => {
    // Given
    const photo = VIEW.rows.find((row) => row.kind === "photo")!;

    // Then
    expect(findAnchorRefinement(createAnchor({ b: { sourceId: "gone", atMediaMs: 0 } }), VIEW, null)).toBeNull();
    expect(findAnchorRefinement(createAnchor({ b: { sourceId: photo.id, atMediaMs: 0 } }), VIEW, null)).toBeNull();
  });

  it.each`
    previousAnchorOffsetMs | refinementOffsetMs | refinedAnchorOffsetMs
    ${167_000}             | ${300}             | ${167_300}
    ${167_000}             | ${-300}            | ${166_700}
    ${-63_000}             | ${300}             | ${-62_700}
  `(
    "puts a clock that was $previousAnchorOffsetMs ms off at $refinedAnchorOffsetMs ms after a move of $refinementOffsetMs ms",
    ({ previousAnchorOffsetMs, refinementOffsetMs, refinedAnchorOffsetMs }) => {
      expect(getRefinedAnchorOffsetMs(previousAnchorOffsetMs, refinementOffsetMs)).toBe(refinedAnchorOffsetMs);
    },
  );

  it("hands on the same two files in the same order, the device's point moved, exact to 20 ms", () => {
    // When
    const anchorInput = toRefinedAnchorInput(INNER_REFINEMENT, 347);
    const turnedRound = findAnchorRefinement(createAnchor({ a: INNER_ANCHOR.b, b: INNER_ANCHOR.a }), VIEW, null)!;

    // Then
    expect(anchorInput).toEqual({
      aSourceId: ANCHOR.a.sourceId,
      aAt: "370.000",
      bSourceId: ANCHOR.b.sourceId,
      bAt: "60.347",
      precision: "exact",
      uncertaintyMs: 20,
      note: "",
    });
    expect(toRefinedAnchorInput(turnedRound, -347)).toMatchObject({
      aSourceId: ANCHOR.b.sourceId,
      aAt: "59.653",
      bSourceId: ANCHOR.a.sourceId,
      bAt: "370.000",
    });
  });

  it("calls a point before the start or after the end of the device's recording outside the file", () => {
    // Given
    const fileDurationMs = INNER_REFINEMENT.deviceClockPoint.row.durationMs!;

    // Then
    expect(isRefinedPointInFile(INNER_REFINEMENT, -60_000)).toBe(true);
    expect(isRefinedPointInFile(INNER_REFINEMENT, -60_001)).toBe(false);
    expect(isRefinedPointInFile(INNER_REFINEMENT, fileDurationMs - 60_000 + 1)).toBe(false);
  });

  it("lets both recordings sound from the same span before the moment, the moved one from its moved point", () => {
    // When
    const pair = getRefinementStereoPair(INNER_REFINEMENT, 300);
    const atFileStart = getRefinementStereoPair(findAnchorRefinement(ANCHOR, VIEW, null)!, 300);

    // Then
    expect(pair.left).toMatchObject({ sourceId: ANCHOR.a.sourceId, startMediaMs: 368_500 });
    expect(pair.right).toMatchObject({ sourceId: ANCHOR.b.sourceId, startMediaMs: 58_800 });
    // Only 300 ms of the device's file lie before the moment.
    expect(atFileStart.left.startMediaMs).toBe(369_700);
    expect(atFileStart.right.startMediaMs).toBe(0);
  });
});

describe("the picture of a wave", () => {
  it("draws three views around a centre that jumps in steps of one view", () => {
    expect(getDrawnMediaRange(60_000, 5_000)).toEqual({ startMediaMs: 52_500, drawnDurationMs: 15_000 });
    // Moved by less than half a view: the same picture.
    expect(getDrawnMediaRange(62_400, 5_000)).toEqual({ startMediaMs: 52_500, drawnDurationMs: 15_000 });
    expect(getDrawnMediaRange(62_600, 5_000)).toEqual({ startMediaMs: 57_500, drawnDurationMs: 15_000 });
    // Near the start of a file the picture reaches before it.
    expect(getDrawnMediaRange(300, 1_000).startMediaMs).toBe(-1_500);
  });

  it("puts each peak in its column, the loudest at full height, and leaves empty what the peaks do not cover", () => {
    // Given: peaks from 1 s on, the drawn part from 0 s on
    const peaks = createPeaks(1_000, [0.25, 0.5], 1_000);

    // When
    const columns = getColumnLoudnessFractions(peaks, { startMediaMs: 0, drawnDurationMs: 4_000 }, 4, "linear");

    // Then
    expect([...columns]).toEqual([0, 0.5, 1, 0]);
  });

  it("stays empty while the peaks load, and for silence", () => {
    const drawnWindow = { startMediaMs: 0, drawnDurationMs: 4_000 };
    expect([...getColumnLoudnessFractions(null, drawnWindow, 2, "log")]).toEqual([0, 0]);
    expect([...getColumnLoudnessFractions(createPeaks(0, [0, 0], 2_000), drawnWindow, 2, "log")]).toEqual([0, 0]);
  });

  it.each`
    durationMs  | locale  | digits
    ${167_300}  | ${"de"} | ${"2:47,3"}
    ${167_300}  | ${"en"} | ${"2:47.3"}
    ${-167_040} | ${"de"} | ${"2:47,0"}
    ${59_960}   | ${"de"} | ${"1:00,0"}
  `("writes $durationMs ms to the tenth of a second in $locale: $digits", ({ durationMs, locale, digits }) => {
    expect(formatDurationDigits(durationMs, { fractionDigits: 1, locale: locale })).toBe(digits);
  });

  it("announces the step “Anker geändert” with a message that can undo it", () => {
    expect(showsUndoMessage("Anker geändert: A-01 = V-01")).toBe(true);
  });
});

describe("fine alignment in the task panel", () => {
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

  const VIEW_WITH_INNER_ANCHOR: SessionView = { ...VIEW, anchors: [INNER_ANCHOR] };
  const waveformPeaks = async (_sourceId: string, fromMediaMs: number) => createPeaks(fromMediaMs, [0.1], 1_000);
  const getRoom = () => document.querySelector("main")!;
  const getTaskPanel = () => getRoom().querySelector('section[aria-label="Arbeitsbereich"]')!;
  const getButton = (text: string) =>
    [...getTaskPanel().querySelectorAll("button")].find((button) => button.textContent.startsWith(text));
  const getMenuItem = (text: string) =>
    [...getRoom().querySelectorAll('[role="menuitem"]')].find((item) => item.textContent.includes(text));
  const getSlider = () => getTaskPanel().querySelector<HTMLElement>('[role="slider"][aria-valuetext]')!;
  const getOutcome = () => getTaskPanel().querySelector('[role="status"]')!.textContent;
  const pressOnSlider = (key: string, shiftKey = false) =>
    fire(getSlider(), new KeyboardEvent("keydown", { key, shiftKey, bubbles: true }));
  const openRefinement = async (calls: Parameters<typeof openApp>[2] = {}) => {
    await openApp(ROOM, PROJECT, { getSession: async () => VIEW_WITH_INNER_ANCHOR, waveformPeaks, ...calls });
    await click(getMenuItem("Fein abgleichen…"));
    // The numbers below are for a view of 5 s; the flow opens with 1 s.
    const fiveSecondsLabel = [...getTaskPanel().querySelectorAll("label")].find(
      (candidate) => candidate.textContent === "5 s",
    )!;
    await click(fiveSecondsLabel.querySelector("input")!);
  };

  it("opens from the menu of the device's clock, names both devices and rests “Übernehmen” until something moved", async () => {
    // When
    await openRefinement();

    // Then
    expect(getTaskPanel().querySelector("h2")!.textContent).toBe("Feinabgleich: Kamera Stativ an Rekorder");
    expect(document.activeElement).toBe(getTaskPanel().querySelector("h2"));
    expect(getTaskPanel().textContent).toContain("Rekorder · bleibt stehen");
    expect(getTaskPanel().textContent).toContain("Kamera Stativ · ziehen");
    expect(getOutcome()).toContain("Noch nichts verschoben.");
    expect(getButton("Übernehmen")!.getAttribute("aria-disabled")).toBe("true");
    expect(getSlider().getAttribute("aria-label")).toBe("Welle von V-01 verschieben");
  });

  it("moves the lower wave with the arrow keys, ten times as far with Shift, and says what the move comes to", async () => {
    // Given: 5 s are visible, a key step is 10 ms
    await openRefinement();

    // When: the wave goes left, a later point comes under the line
    await pressOnSlider("ArrowLeft");
    await pressOnSlider("ArrowLeft", true);

    // Then: the slider counts the wave's move to the right
    expect(getSlider().getAttribute("aria-valuenow")).toBe("-110");
    expect(getSlider().getAttribute("aria-valuetext")).toBe("-0,11 s");
    expect(getOutcome()).toContain("Um 0,11 s verschoben.");
    expect(getOutcome()).toContain("Vorher lagen die Wellen 0,11 s auseinander.");
    expect(getTaskPanel().textContent).toContain("geht 2:47,1 vor");
    expect(getTaskPanel().textContent).toContain("bisher 2:47,0");
    expect(getButton("Übernehmen")!.getAttribute("aria-disabled")).toBeNull();

    // When: back to the right
    await pressOnSlider("ArrowRight", true);

    // Then
    expect(getSlider().getAttribute("aria-valuenow")).toBe("-10");
  });

  it("names how far the wave can go: as far as the device's recording reaches under the line", async () => {
    // When
    await openRefinement();

    // Then
    const fileDurationMs = INNER_REFINEMENT.deviceClockPoint.row.durationMs!;
    expect(getSlider().getAttribute("aria-valuemin")).toBe(String(60_000 - fileDurationMs));
    expect(getSlider().getAttribute("aria-valuemax")).toBe("60000");
    expect(getSlider().getAttribute("aria-valuenow")).toBe("0");
  });

  it("replaces the anchor with the refined one and comes back to the table of clocks", async () => {
    // Given
    const replaceAnchor = vi.fn(async () => VIEW_WITH_INNER_ANCHOR);
    await openRefinement({ replaceAnchor });
    await pressOnSlider("ArrowLeft");

    // When
    await click(getButton("Übernehmen"));

    // Then
    expect(replaceAnchor).toHaveBeenCalledExactlyOnceWith(
      INNER_ANCHOR.id,
      expect.objectContaining({ aAt: "370.000", bAt: "60.010", uncertaintyMs: 20 }),
    );
    expect(getTaskPanel().querySelector("table")).not.toBeNull();
    expect(getSlider()).toBeNull();
  });

  it("does not store anything while the wave lies where it lay", async () => {
    // Given
    const replaceAnchor = vi.fn(async () => VIEW_WITH_INNER_ANCHOR);
    await openRefinement({ replaceAnchor });

    // When
    await click(getButton("Übernehmen"));

    // Then
    expect(replaceAnchor).not.toHaveBeenCalled();
    expect(getSlider()).not.toBeNull();
  });

  it("lets Feldspur move the wave onto the nearest match and says that the waves coincide", async () => {
    // Given
    const alignRefine = vi.fn(async () => ({ positionInBMediaMs: 60_300, score: 0.9, distinctness: 2 }));
    await openRefinement({ alignRefine });

    // When
    await click(getButton("Automatisch ausrichten"));

    // Then: asked around where the wave lies, half the view to each side
    expect(alignRefine).toHaveBeenCalledExactlyOnceWith({
      aSourceId: ANCHOR.a.sourceId,
      positionInAMediaMs: 370_000,
      bSourceId: ANCHOR.b.sourceId,
      positionInBMediaMs: 60_000,
      searchMs: 2_500,
    });
    expect(getSlider().getAttribute("aria-valuenow")).toBe("-300");
    expect(getOutcome()).toContain("Die Wellen decken sich.");
    expect(getTaskPanel().textContent).toContain("geht 2:47,3 vor");
  });

  it.each`
    found                                                            | sentence
    ${{ positionInBMediaMs: 60_300, score: 0.4, distinctness: 1.2 }} | ${"Nicht eindeutig. Hör zur Kontrolle hinein."}
    ${null}                                                          | ${"Kein passender Ausschlag in der Nähe."}
  `("says “$sentence” when the search comes back with $found", async ({ found, sentence }) => {
    // Given
    await openRefinement({ alignRefine: async () => found });

    // When
    await click(getButton("Automatisch ausrichten"));

    // Then
    expect(getOutcome()).toContain(sentence);
  });

  it("forgets what the search found as the wave is moved by hand again", async () => {
    // Given
    await openRefinement({ alignRefine: async () => ({ positionInBMediaMs: 60_300, score: 0.9, distinctness: 2 }) });
    await click(getButton("Automatisch ausrichten"));

    // When
    await pressOnSlider("ArrowLeft");

    // Then
    expect(getOutcome()).toContain("Um 0,31 s verschoben.");
  });

  it("keeps the wave inside its recording", async () => {
    // Given: the anchor at the very start of the device's file
    await openApp(ROOM, PROJECT, { getSession: async () => VIEW, waveformPeaks });
    await click(getMenuItem("Fein abgleichen…"));

    // When: the wave is pushed to the right, where the file has no earlier point
    await pressOnSlider("ArrowRight");

    // Then
    expect(getSlider().getAttribute("aria-valuenow")).toBe("0");
    expect(getOutcome()).toContain("Noch nichts verschoben.");
    expect(getButton("Übernehmen")!.getAttribute("aria-disabled")).toBe("true");
  });

  it("drops a match that comes back after the wave was moved by hand", async () => {
    // Given: the search is still looking
    let finishSearch: (found: AlignResult | null) => void = () => {};
    const search = new Promise<AlignResult | null>((resolve) => (finishSearch = resolve));
    await openRefinement({ alignRefine: () => search });
    await click(getButton("Automatisch ausrichten"));

    // When: the wave is moved by hand, then the search comes back
    await pressOnSlider("ArrowLeft");
    await settleAfter(() => finishSearch({ positionInBMediaMs: 60_300, score: 0.9, distinctness: 2 }));

    // Then
    expect(getSlider().getAttribute("aria-valuenow")).toBe("-10");
    expect(getOutcome()).toContain("Um 0,01 s verschoben.");
  });

  it("names it in a message when the search fails", async () => {
    // Given
    await openRefinement({ alignRefine: async () => Promise.reject(new Error("search failed")) });

    // When
    await click(getButton("Automatisch ausrichten"));

    // Then
    expect(getToasts()).toHaveLength(1);
    expect(getSlider().getAttribute("aria-valuenow")).toBe("0");
  });

  it("moves the wave by dragging, only with the main button", async () => {
    // Given: a strip 500 px wide that shows 5 s, 10 ms per pixel
    await openRefinement();
    vi.spyOn(getSlider(), "getBoundingClientRect").mockReturnValue(DOMRect.fromRect({ width: 500 }));
    const drag = async (button: number, fromX: number, toX: number) => {
      await fire(getSlider(), new PointerEvent("pointerdown", { button, clientX: fromX, bubbles: true }));
      await fire(getSlider(), new PointerEvent("pointermove", { button, clientX: toX, bubbles: true }));
      await fire(getSlider(), new PointerEvent("pointerup", { button, clientX: toX, bubbles: true }));
    };

    // When: dragged 30 px to the right with the secondary button
    await drag(2, 100, 130);

    // Then
    expect(getSlider().getAttribute("aria-valuenow")).toBe("0");

    // When: the same with the main button; an earlier point comes under the line
    await drag(0, 100, 130);

    // Then
    expect(getSlider().getAttribute("aria-valuenow")).toBe("300");
    expect(getTaskPanel().textContent).toContain("geht 2:46,7 vor");
  });

  it("does not draw the waves anew while the lower one moves within its drawn part", async () => {
    // Given
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, "getContext");
    await openRefinement();
    await settleAfter(() => {});
    const drawingsBeforeMove = getContext.mock.calls.length;

    // When
    await pressOnSlider("ArrowLeft", true);

    // Then
    expect(drawingsBeforeMove).toBeGreaterThan(0);
    expect(getContext).toHaveBeenCalledTimes(drawingsBeforeMove);
  });

  it("stops what the time axis played as it opens, so nothing sounds by itself", async () => {
    // Given: the time axis plays
    await openApp(ROOM, PROJECT, { getSession: async () => VIEW_WITH_INNER_ANCHOR, waveformPeaks });
    await settleAfter(() => playback.play());

    // When
    await click(getMenuItem("Fein abgleichen…"));

    // Then
    expect(playback.get().playing).toBe(false);
    for (const player of getTaskPanel().querySelectorAll("audio")) expect(players.isPlaying(player)).toBe(false);
  });

  it("offers fine alignment in the menu of a clock only for an anchor between two recordings", async () => {
    // Given: the photo camera's clock is set by an anchor between a recording and a photo
    const photo = VIEW.rows.find((row) => row.deviceId === "camera")!;
    const photoAnchor = createAnchor({ b: { sourceId: photo.id, atMediaMs: 0 } });

    // When
    await openApp(ROOM, PROJECT, { getSession: async () => ({ ...VIEW, anchors: [photoAnchor] }), waveformPeaks });

    // Then
    expect(getMenuItem("Anker ansehen oder löschen…")).toBeDefined();
    expect(getMenuItem("Fein abgleichen…")).toBeUndefined();
  });

  it("does not sound by itself, and plays both recordings from just before the moment on “Anhören”", async () => {
    // Given
    await openRefinement();
    expect(players.play).not.toHaveBeenCalled();

    // When
    await click(getButton("Anhören: A-01 linkes Ohr, V-01 rechtes"));

    // Then
    const [leftPlayer, rightPlayer] = [...getTaskPanel().querySelectorAll("audio")];
    expect(players.isPlaying(leftPlayer!)).toBe(true);
    expect(players.isPlaying(rightPlayer!)).toBe(true);
    expect(leftPlayer!.currentTime).toBeCloseTo(368.5);
    expect(rightPlayer!.currentTime).toBeCloseTo(58.5);
  });

  it("stops by itself three seconds after the start of a listen, and starts over on the space bar", async () => {
    // Given
    await openRefinement();
    await click(getButton("Anhören: A-01 linkes Ohr, V-01 rechtes"));
    const [leftPlayer] = [...getTaskPanel().querySelectorAll("audio")];

    // When: the left recording reached 1.5 s after the moment
    await settleAfter(() => {
      leftPlayer!.currentTime = 371.5;
    });

    // Then
    expect(playback.get().playing).toBe(false);
    expect(players.isPlaying(leftPlayer!)).toBe(false);

    // When
    await press({ key: " " });

    // Then
    expect(players.isPlaying(leftPlayer!)).toBe(true);
    expect(leftPlayer!.currentTime).toBeCloseTo(368.5);
  });

  it("leaves without a change with “Abbrechen” and puts the focus on the device's row", async () => {
    // Given
    const replaceAnchor = vi.fn(async () => VIEW_WITH_INNER_ANCHOR);
    await openRefinement({ replaceAnchor });
    await pressOnSlider("ArrowLeft");

    // When
    await click(getButton("Abbrechen"));

    // Then
    expect(replaceAnchor).not.toHaveBeenCalled();
    const row = [...getTaskPanel().querySelectorAll("tbody tr")].find((candidate) =>
      candidate.textContent.includes("Kamera Stativ"),
    )!;
    expect(row.contains(document.activeElement)).toBe(true);
  });

  it("opens from the card of an anchor, only between two recordings", async () => {
    // Given
    await openApp(`${ROOM}?anchor=${INNER_ANCHOR.id}`, PROJECT, {
      getSession: async () => VIEW_WITH_INNER_ANCHOR,
      waveformPeaks,
    });
    const card = [...getRoom().querySelectorAll('[role="dialog"]')].find((dialog) =>
      dialog.textContent.includes("Anker: A-01"),
    )!;

    // When
    await click([...card.querySelectorAll("button")].find((button) => button.textContent === "Fein abgleichen"));

    // Then
    expect(getTaskPanel().querySelector("h2")!.textContent).toContain("Feinabgleich");
    expect(document.activeElement).toBe(getTaskPanel().querySelector("h2"));
  });

  it("aligns a suggestion from listening and replaces it with the refined anchor", async () => {
    // Given: the suggestion that the phone goes 0:12 ahead is listened to
    const replaceAnchor = vi.fn(async () => VIEW);
    await openApp(ROOM, PROJECT, { getSession: async () => VIEW, waveformPeaks, replaceAnchor });
    const phoneRow = [...getTaskPanel().querySelectorAll("tbody tr")].find((row) =>
      row.textContent.includes("Handy Testperson A"),
    )!;
    await click([...phoneRow.querySelectorAll("button")].find((button) => button.textContent === "Anhören"));

    // When
    await click(getButton("Fein abgleichen"));

    // Then
    expect(document.activeElement).toBe(getTaskPanel().querySelector("h2"));

    // When: one key step, 2 ms while 1 s is visible
    await pressOnSlider("ArrowLeft");
    await click(getButton("Übernehmen"));

    // Then: the suggestion is replaced, its ends in their order
    expect(replaceAnchor).toHaveBeenCalledExactlyOnceWith(
      "proposal-1",
      expect.objectContaining({ aSourceId: "a1", aAt: "1340.000", bSourceId: "v3", bAt: "20.002" }),
    );
  });

  it("shows where the suggestion puts the clock before anything is moved", async () => {
    // Given
    await openApp(ROOM, PROJECT, { getSession: async () => VIEW, waveformPeaks });

    // When
    await settleAfter(() =>
      timeline.send({ type: "startFlow", flow: { kind: "anchorRefinement", anchorId: "proposal-1" } }),
    );

    // Then
    expect(document.activeElement).toBe(getTaskPanel().querySelector("h2"));
    expect(getTaskPanel().textContent).toContain("geht 0:12,0 vor");
  });

  it("closes itself when the anchor is gone from the session", async () => {
    // Given
    const removeAnchor = vi.fn(async () => ({ ...VIEW, anchors: [] }));
    await openApp(`${ROOM}?anchor=${INNER_ANCHOR.id}`, PROJECT, {
      getSession: async () => VIEW_WITH_INNER_ANCHOR,
      waveformPeaks,
      removeAnchor,
    });
    await click(getMenuItem("Fein abgleichen…"));
    expect(getSlider()).not.toBeNull();

    // When: the anchor is deleted with its key while the card's address still names it
    await press({ key: "Delete" });

    // Then
    expect(removeAnchor).toHaveBeenCalled();
    expect(getSlider()).toBeNull();
    expect(getTaskPanel().querySelector("table")).not.toBeNull();
  });
});
