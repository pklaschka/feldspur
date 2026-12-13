// @vitest-environment happy-dom
/**
 * Room “Zeitachse”, fine alignment of an anchor (`apps/desktop/src/renderer/rooms/timeline`): which wave stands
 * still, what the waves show, what a move comes to, and the flow in the task panel.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { Peaks } from "@feldspur/core/waveform";
import type { AnchorRow, SessionView } from "../src/shared/api.ts";
import { PROJECT, SESSION_ID, VIEW } from "../src/renderer/gallery/fixtures.ts";
import { formatDurationTenthsDigits } from "../src/renderer/i18n/index.ts";
import { resetRoomStores } from "../src/renderer/platform/index.ts";
import {
  findAnchorRefinement,
  getDrawnWindow,
  getRefinedOffsetMs,
  getRefinementStereoPair,
  getWaveColumns,
  isRefinedPointInFile,
  toRefinedAnchorInput,
} from "../src/renderer/rooms/timeline/anchorRefinement.ts";
import { showsUndoMessage } from "../src/renderer/shell/history.ts";
import { click, closeApps, fire, openApp, press } from "./shell-app.tsx";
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
    previousOffsetMs | refinementOffsetMs | refinedOffsetMs
    ${167_000}       | ${300}             | ${167_300}
    ${167_000}       | ${-300}            | ${166_700}
    ${-63_000}       | ${300}             | ${-62_700}
  `(
    "puts a clock that was $previousOffsetMs ms off at $refinedOffsetMs ms after a move of $refinementOffsetMs ms",
    ({ previousOffsetMs, refinementOffsetMs, refinedOffsetMs }) => {
      expect(getRefinedOffsetMs(previousOffsetMs, refinementOffsetMs)).toBe(refinedOffsetMs);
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
    expect(getDrawnWindow(60_000, 5_000)).toEqual({ startMediaMs: 52_500, drawnDurationMs: 15_000 });
    // Moved by less than half a view: the same picture.
    expect(getDrawnWindow(62_400, 5_000)).toEqual({ startMediaMs: 52_500, drawnDurationMs: 15_000 });
    expect(getDrawnWindow(62_600, 5_000)).toEqual({ startMediaMs: 57_500, drawnDurationMs: 15_000 });
    // Near the start of a file the picture reaches before it.
    expect(getDrawnWindow(300, 1_000).startMediaMs).toBe(-1_500);
  });

  it("puts each peak in its column, the loudest at full height, and leaves empty what the peaks do not cover", () => {
    // Given: peaks from 1 s on, the drawn part from 0 s on
    const peaks = createPeaks(1_000, [0.25, 0.5], 1_000);

    // When
    const columns = getWaveColumns(peaks, { startMediaMs: 0, drawnDurationMs: 4_000 }, 4, "linear");

    // Then
    expect([...columns]).toEqual([0, 0.5, 1, 0]);
  });

  it("stays empty while the peaks load, and for silence", () => {
    const drawnWindow = { startMediaMs: 0, drawnDurationMs: 4_000 };
    expect([...getWaveColumns(null, drawnWindow, 2, "log")]).toEqual([0, 0]);
    expect([...getWaveColumns(createPeaks(0, [0, 0], 2_000), drawnWindow, 2, "log")]).toEqual([0, 0]);
  });

  it.each`
    durationMs  | locale  | digits
    ${167_300}  | ${"de"} | ${"2:47,3"}
    ${167_300}  | ${"en"} | ${"2:47.3"}
    ${-167_040} | ${"de"} | ${"2:47,0"}
    ${59_960}   | ${"de"} | ${"1:00,0"}
  `("writes $durationMs ms to the tenth of a second in $locale: $digits", ({ durationMs, locale, digits }) => {
    expect(formatDurationTenthsDigits(durationMs, locale)).toBe(digits);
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

    // Then
    expect(getSlider().getAttribute("aria-valuenow")).toBe("110");
    expect(getOutcome()).toContain("Um 0,11 s verschoben.");
    expect(getOutcome()).toContain("Vorher lagen die Wellen 0,11 s auseinander.");
    expect(getTaskPanel().textContent).toContain("geht 2:47,1 vor");
    expect(getTaskPanel().textContent).toContain("bisher 2:47,0");
    expect(getButton("Übernehmen")!.getAttribute("aria-disabled")).toBeNull();

    // When: back to the right
    await pressOnSlider("ArrowRight", true);

    // Then
    expect(getSlider().getAttribute("aria-valuenow")).toBe("10");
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
    expect(getSlider().getAttribute("aria-valuenow")).toBe("300");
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

  it("says so and rests “Übernehmen” when the wave is moved out of its recording", async () => {
    // Given: the anchor at the very start of the device's file
    await openApp(ROOM, PROJECT, { getSession: async () => VIEW, waveformPeaks });
    await click(getMenuItem("Fein abgleichen…"));

    // When: an earlier point than the start of the file
    await pressOnSlider("ArrowRight");

    // Then
    expect(getOutcome()).toContain("Die Stelle liegt außerhalb der Aufnahme.");
    expect(getButton("Übernehmen")!.getAttribute("aria-disabled")).toBe("true");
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
  });

  it("closes itself when the anchor is gone from the session", async () => {
    // Given
    const rejectAnchor = vi.fn(async () => ({ ...VIEW, anchors: [] }));
    await openApp(`${ROOM}?anchor=${INNER_ANCHOR.id}`, PROJECT, {
      getSession: async () => VIEW_WITH_INNER_ANCHOR,
      waveformPeaks,
      rejectAnchor,
    });
    await click(getMenuItem("Fein abgleichen…"));
    expect(getSlider()).not.toBeNull();

    // When: the anchor is deleted with its key while the card's address still names it
    await press({ key: "Delete" });

    // Then
    expect(rejectAnchor).toHaveBeenCalled();
    expect(getSlider()).toBeNull();
    expect(getTaskPanel().querySelector("table")).not.toBeNull();
  });
});
