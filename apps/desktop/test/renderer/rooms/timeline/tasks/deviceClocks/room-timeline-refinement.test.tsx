// @vitest-environment happy-dom
/**
 * Room “Zeitachse”, fine alignment of an anchor (`apps/desktop/src/renderer/rooms/timeline`): the flow in the task
 * panel. The strip on which another place is chosen is tested in `room-timeline-anchor-place.test.tsx`, the reckoning
 * in `anchor-refinement.test.ts`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { Peaks } from "@feldspur/core/waveform";
import type { AnchorView, AutomaticAlignmentResult, SessionView } from "../../../../../../src/shared/api/index.ts";
import { PROJECT, SESSION_ID, SESSION_VIEW } from "../../../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { playback } from "../../../../../../src/renderer/platform/playback.ts";
import { resetRoomStores } from "../../../../../../src/renderer/platform/roomStore.ts";
import { timeline } from "../../../../../../src/renderer/rooms/timeline/store.ts";
import { click, closeApps, fire, getToasts, openApp, press, settleAfter } from "../../../../shell/shell-app.tsx";
import { standInForPlayersAndWebAudio } from "../../../../../stand-in-players.ts";
import { findAnchorRefinement } from "../../../../../../src/renderer/rooms/timeline/model/anchorRefinement/anchorRefinement.ts";

const ROOM = `/session/${SESSION_ID}/timeline`;
/** Ties the recorder's A-01 (6:10 in) to the start of the tripod camera's V-01. */
const ANCHOR = SESSION_VIEW.anchors[0]!;

/** The anchor at a point well inside both files, so the device's waveform can move both ways. */
const INNER_ANCHOR = createAnchor({ b: { sourceId: ANCHOR.b.sourceId, atMediaMs: 60_000 } });
const INNER_REFINEMENT = findAnchorRefinement(INNER_ANCHOR, SESSION_VIEW, 167_000)!;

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

  const VIEW_WITH_INNER_ANCHOR: SessionView = { ...SESSION_VIEW, anchors: [INNER_ANCHOR] };
  const getWaveformPeaks = async (_sourceId: string, fromMediaMs: number) => createPeaks(fromMediaMs, [0.1], 1_000);
  const getRoom = () => document.querySelector("main")!;
  const getTaskPanel = () => getRoom().querySelector('section[aria-label="Arbeitsbereich"]')!;
  const getButton = (text: string) =>
    [...getTaskPanel().querySelectorAll("button")].find((button) => button.textContent.startsWith(text));
  const getMenuItem = (text: string) =>
    [...getRoom().querySelectorAll('[role="menuitem"]')].find((item) => item.textContent.includes(text));
  const getSlider = () => getTaskPanel().querySelector<HTMLElement>('[role="slider"][aria-label^="Welle von"]')!;
  const getOutcome = () => getTaskPanel().querySelector(':scope section [role="status"]')!.textContent;
  const pressOnSlider = (key: string, shiftKey = false) =>
    fire(getSlider(), new KeyboardEvent("keydown", { key, shiftKey, bubbles: true }));
  const openRefinement = async (calls: Parameters<typeof openApp>[2] = {}) => {
    await openApp(ROOM, PROJECT, { getSession: async () => VIEW_WITH_INNER_ANCHOR, getWaveformPeaks, ...calls });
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

  it("says on the recording whose waveform cannot be computed that it is missing, and only there", async () => {
    // Given: the file of the recorder is gone
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    // When
    await openRefinement({
      getWaveformPeaks: async (sourceId, fromMediaMs) =>
        sourceId === INNER_ANCHOR.a.sourceId
          ? Promise.reject(new Error("the file is gone"))
          : getWaveformPeaks(sourceId, fromMediaMs),
    });

    // Then
    const getCaption = (text: string) =>
      [...getTaskPanel().querySelectorAll("p")].find((paragraph) => paragraph.textContent.includes(text))!.textContent;
    const missingText = "Die Wellenform lässt sich nicht berechnen.";
    expect(getCaption("Rekorder · bleibt stehen")).toContain(missingText);
    expect(getCaption("Kamera Stativ · ziehen")).not.toContain(missingText);
    error.mockRestore();
  });

  it("moves the dragged waveform with the arrow keys, ten times as far with Shift, and says what the move comes to", async () => {
    // Given: 5 s are visible, a key step is 10 ms
    await openRefinement();

    // When: the waveform goes left, a later point comes under the line
    await pressOnSlider("ArrowLeft");
    await pressOnSlider("ArrowLeft", true);

    // Then: the slider counts the waveform's move to the right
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

  it("shows a fifth of a second at its closest, where a key step is a whole millisecond", async () => {
    // Given
    const findAutomaticAlignment = vi.fn(async () => null);
    await openRefinement({ findAutomaticAlignment });

    // When
    const closestLabel = [...getTaskPanel().querySelectorAll("label")].find(
      (candidate) => candidate.textContent === "0,2 s",
    )!;
    await click(closestLabel.querySelector("input")!);
    await pressOnSlider("ArrowLeft");

    // Then: one press counts, though a five-hundredth of the view would be 0.4 ms
    expect(getSlider().getAttribute("aria-valuenow")).toBe("-1");
    expect(getButton("Übernehmen")!.getAttribute("aria-disabled")).toBeNull();

    // When
    await pressOnSlider("ArrowLeft", true);

    // Then
    expect(getSlider().getAttribute("aria-valuenow")).toBe("-11");

    // When: back, and dragged by one pixel of 500, less than the whole millisecond an anchor is stored in
    await pressOnSlider("ArrowRight", true);
    await pressOnSlider("ArrowRight");
    vi.spyOn(getSlider(), "getBoundingClientRect").mockReturnValue(DOMRect.fromRect({ width: 500 }));
    await fire(getSlider(), new PointerEvent("pointerdown", { button: 0, clientX: 100, bubbles: true }));
    await fire(getSlider(), new PointerEvent("pointermove", { button: 0, clientX: 99, bubbles: true }));
    await fire(getSlider(), new PointerEvent("pointerup", { button: 0, clientX: 99, bubbles: true }));

    // Then: nothing to accept, and the sentence says so too
    expect(getOutcome()).toContain("Noch nichts verschoben.");
    expect(getButton("Übernehmen")!.getAttribute("aria-disabled")).toBe("true");
    expect(getTaskPanel().querySelector('[aria-label="Lage vor dem Feinabgleich"]')).toBeNull();

    // When
    await pressOnSlider("ArrowRight");
    await pressOnSlider("ArrowLeft", true);

    // When: the search looks around the waveform, never closer than a quarter of a second
    await click(getButton("Automatisch ausrichten"));

    // Then
    expect(findAutomaticAlignment).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ searchDurationMs: 250 }));
  });

  it("asks for the peaks of two views to each side of each point, four for every pixel column", async () => {
    // Given
    const getPeaks = vi.fn(getWaveformPeaks);

    // When: 5 s are visible; without layout the area counts as 600 pixels wide
    await openRefinement({ getWaveformPeaks: getPeaks });

    // Then: the recording that stands still around 6:10, the device's around 1:00
    const getAskedStarts = (sourceId: string) =>
      getPeaks.mock.calls
        .filter(([askedSourceId]) => askedSourceId === sourceId)
        .map(([, fromMediaMs]) => fromMediaMs)
        .slice(-4)
        .toSorted((a, b) => a - b);
    expect(getAskedStarts(ANCHOR.a.sourceId)).toEqual([360_000, 365_000, 370_000, 375_000]);
    expect(getAskedStarts(ANCHOR.b.sourceId)).toEqual([50_000, 55_000, 60_000, 65_000]);
    expect(getPeaks).toHaveBeenCalledWith(ANCHOR.a.sourceId, 370_000, 375_000, 3072);
  });

  it("loads what is out of sight only once both waveforms are there", async () => {
    // Given: peaks that do not come
    const getPeaks = vi.fn(() => new Promise<Peaks>(() => {}));

    // When
    await openRefinement({ getWaveformPeaks: getPeaks });

    // Then: of each view only the two tiles in sight are asked for, in both recordings
    const askedRanges = getPeaks.mock.calls as unknown as [string, number, number][];
    const askedInFiveSeconds = askedRanges.filter(([, fromMediaMs, toMediaMs]) => toMediaMs - fromMediaMs === 5_000);
    expect(askedInFiveSeconds.map(([, fromMediaMs]) => fromMediaMs)).toEqual([365_000, 370_000, 55_000, 60_000]);
  });

  it("marks the times of the recording that stands still under the waveforms", async () => {
    // When
    await openRefinement();

    // Then: five seconds are visible, the anchor's moment in the middle
    const timeMarks = getSlider().parentElement!.nextElementSibling!;
    expect([...timeMarks.children].map((mark) => mark.textContent)).toEqual([
      "6:08,0",
      "6:09,0",
      "6:10,0",
      "6:11,0",
      "6:12,0",
    ]);
  });

  it("lays both waveforms into the area that is dragged and names each beside it", async () => {
    // When
    await openRefinement();

    // Then: two pictures in the slider, the dragged one marked; the captions outside, where they are read out
    const pictures = [...getSlider().querySelectorAll("canvas")];
    expect(pictures.map((picture) => picture.hasAttribute("data-draggable"))).toEqual([false, true]);
    expect(getSlider().textContent).toBe("");
    const captions = [...getSlider().parentElement!.querySelectorAll(":scope > p")];
    expect(captions.map((caption) => caption.textContent.trim())).toEqual([
      "A-01Rekorder · bleibt stehen",
      "V-01Kamera Stativ · ziehen",
    ]);
  });

  it("paints both waveforms from the same middle to both sides: a surface, and an outline that runs along its edge", async () => {
    // Given: both recordings hold the same sound
    const surfaceEdgesPx: number[] = [];
    const outlineLevelsPx: number[] = [];
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
      () =>
        ({
          clearRect: () => {},
          beginPath: () => {},
          stroke: () => {},
          fillRect: (_x: number, topPx: number, _widthPx: number, columnHeightPx: number) =>
            surfaceEdgesPx.push(topPx, topPx + columnHeightPx),
          lineTo: (_x: number, lineLevelPx: number) => outlineLevelsPx.push(lineLevelPx),
        }) as unknown as CanvasRenderingContext2D,
    );

    // When: without envelopes nothing else is painted
    await openRefinement({
      getEnvelopes: async () => ({}),
      getWaveformPeaks: async (_sourceId, fromMediaMs, toMediaMs) =>
        createPeaks(fromMediaMs, [0.5, 0.5], (toMediaMs - fromMediaMs) / 2),
    });
    await settleAfter(() => {});

    // Then: the surface reaches as far up as down, and the outline lies on both of its edges
    const edges = new Set(surfaceEdgesPx);
    expect(edges.size).toBe(2);
    const [topPx, bottomPx] = [...edges] as [number, number];
    expect(topPx).toBeLessThan(bottomPx);
    const middlePx = getSlider().querySelector("canvas")!.height / 2;
    expect(middlePx - topPx).toBeCloseTo(bottomPx - middlePx);
    expect(new Set(outlineLevelsPx.filter((levelPx) => levelPx !== middlePx))).toEqual(edges);
  });

  it("says and hatches where the dragged recording has not begun yet, until it fills the view", async () => {
    // Given: the anchor at the very start of the device's file, 1 s visible
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW, getWaveformPeaks });
    const getHatchWidths = () =>
      [...getSlider().querySelectorAll<HTMLElement>("[style*=outside-area-fraction]:not([hidden])")].map((hatch) =>
        hatch.style.getPropertyValue("--outside-area-fraction"),
      );

    // When
    await click(getMenuItem("Fein abgleichen…"));

    // Then
    expect(getTaskPanel().textContent).toContain("Kamera Stativ · ziehen · Aufnahme beginnt erst hier");
    expect(getHatchWidths()).toEqual(["50%"]);

    // When: half a second further, 20 ms per step
    for (let step = 0; step < 25; step++) await pressOnSlider("ArrowLeft", true);

    // Then
    expect(getTaskPanel().textContent).not.toContain("Aufnahme beginnt erst hier");
    expect(getHatchWidths()).toEqual([]);
  });

  it("runs the playhead across the waveforms while “Anhören” sounds, and takes it away afterwards", async () => {
    // Given: 5 s are visible around 6:10 of the recording that stands still
    await openRefinement();
    const getPlayhead = () => getSlider().querySelector<HTMLElement>("[data-playhead]")!;
    expect(getPlayhead().hidden).toBe(true);
    await click(getButton("Anhören: A-01 linkes Ohr, V-01 rechtes"));
    const [leftPlayer] = [...getTaskPanel().querySelectorAll("audio")];

    // When: the left recording reached half a second after the moment
    await settleAfter(() => {
      leftPlayer!.currentTime = 370.5;
    });

    // Then: a tenth of the area to the right of the middle
    expect(getPlayhead().hidden).toBe(false);
    expect(getPlayhead().style.getPropertyValue("--axis-fraction")).toBe("60%");

    // When: the listen is over
    await settleAfter(() => {
      leftPlayer!.currentTime = 371.5;
    });

    // Then
    expect(getPlayhead().hidden).toBe(true);
  });

  it("says what this anchor alone made of the clock, also when the device's clock follows another anchor", async () => {
    // Given: the tripod camera's clock follows its first anchor (2:47 ahead); the one aligned here says 2:50
    const otherAnchor = createAnchor({ id: "anchor-0" });
    const alignedAnchor = { ...INNER_ANCHOR, anchorOffsetMs: 170_000 };
    await openRefinement({ getSession: async () => ({ ...SESSION_VIEW, anchors: [alignedAnchor, otherAnchor] }) });

    // When
    await pressOnSlider("ArrowLeft", true);

    // Then: before and after are this anchor's, exact to the tenth
    expect(getTaskPanel().textContent).toContain("geht 2:50,1 vor");
    expect(getTaskPanel().textContent).toContain("bisher 2:50,0");
  });

  it("names how far the waveform can go: as far as the device's recording reaches under the line", async () => {
    // When
    await openRefinement();

    // Then
    const fileDurationMs = INNER_REFINEMENT.deviceClockPoint.source.durationMs!;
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
      expect.objectContaining({ aAtMediaPosition: "370.000", bAtMediaPosition: "60.010", uncertaintyMs: 20 }),
    );
    expect(getTaskPanel().querySelector("table")).not.toBeNull();
    expect(getSlider()).toBeNull();
  });

  it("does not store anything while the waveform lies where it lay", async () => {
    // Given
    const replaceAnchor = vi.fn(async () => VIEW_WITH_INNER_ANCHOR);
    await openRefinement({ replaceAnchor });

    // When
    await click(getButton("Übernehmen"));

    // Then
    expect(replaceAnchor).not.toHaveBeenCalled();
    expect(getSlider()).not.toBeNull();
  });

  it("lets Feldspur move the waveform onto the nearest match and says that the waveforms coincide", async () => {
    // Given
    const findAutomaticAlignment = vi.fn(async () => ({ positionInBMediaMs: 60_300, score: 0.9, distinctness: 2 }));
    await openRefinement({ findAutomaticAlignment });

    // When
    await click(getButton("Automatisch ausrichten"));

    // Then: asked around where the waveform lies, half the view to each side
    expect(findAutomaticAlignment).toHaveBeenCalledExactlyOnceWith({
      aSourceId: ANCHOR.a.sourceId,
      positionInAMediaMs: 370_000,
      bSourceId: ANCHOR.b.sourceId,
      positionInBMediaMs: 60_000,
      searchDurationMs: 2_500,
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
    await openRefinement({ findAutomaticAlignment: async () => found });

    // When
    await click(getButton("Automatisch ausrichten"));

    // Then
    expect(getOutcome()).toContain(sentence);
  });

  it("forgets what the search found as the waveform is moved by hand again", async () => {
    // Given
    await openRefinement({
      findAutomaticAlignment: async () => ({ positionInBMediaMs: 60_300, score: 0.9, distinctness: 2 }),
    });
    await click(getButton("Automatisch ausrichten"));

    // When
    await pressOnSlider("ArrowLeft");

    // Then
    expect(getOutcome()).toContain("Um 0,31 s verschoben.");
  });

  it("keeps the waveform inside its recording", async () => {
    // Given: the anchor at the very start of the device's file
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW, getWaveformPeaks });
    await click(getMenuItem("Fein abgleichen…"));

    // When: the waveform is pushed to the right, where the file has no earlier point
    await pressOnSlider("ArrowRight");

    // Then
    expect(getSlider().getAttribute("aria-valuenow")).toBe("0");
    expect(getOutcome()).toContain("Noch nichts verschoben.");
    expect(getButton("Übernehmen")!.getAttribute("aria-disabled")).toBe("true");
  });

  it("drops a match that comes back after the waveform was moved by hand", async () => {
    // Given: the search is still looking
    let finishSearch: (found: AutomaticAlignmentResult | null) => void = () => {};
    const search = new Promise<AutomaticAlignmentResult | null>((resolve) => (finishSearch = resolve));
    await openRefinement({ findAutomaticAlignment: () => search });
    await click(getButton("Automatisch ausrichten"));

    // When: the waveform is moved by hand, then the search comes back
    await pressOnSlider("ArrowLeft");
    await settleAfter(() => finishSearch({ positionInBMediaMs: 60_300, score: 0.9, distinctness: 2 }));

    // Then
    expect(getSlider().getAttribute("aria-valuenow")).toBe("-10");
    expect(getOutcome()).toContain("Um 0,01 s verschoben.");
  });

  it("names it in a message when the search fails", async () => {
    // Given
    await openRefinement({ findAutomaticAlignment: async () => Promise.reject(new Error("search failed")) });

    // When
    await click(getButton("Automatisch ausrichten"));

    // Then
    expect(getToasts()).toHaveLength(1);
    expect(getSlider().getAttribute("aria-valuenow")).toBe("0");
  });

  it("moves the waveform by dragging, only with the main button", async () => {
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

  it("moves the outline by a fraction of a pixel, leaves the surface in place and loads nothing anew", async () => {
    // Given: a move of 10 ms with → at five seconds on 600 pixels is 1.2 pixels
    const surfaceColumnsPx: number[] = [];
    const outlineColumnsPx: number[] = [];
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
      () =>
        ({
          clearRect: () => {},
          beginPath: () => {},
          stroke: () => {},
          fillRect: (columnPx: number) => surfaceColumnsPx.push(columnPx),
          lineTo: (columnPx: number) => outlineColumnsPx.push(columnPx),
        }) as unknown as CanvasRenderingContext2D,
    );
    const getPeaks = vi.fn(async (_sourceId: string, fromMediaMs: number) =>
      createPeaks(
        fromMediaMs,
        Array.from({ length: 5000 }, () => 0.5),
        1,
      ),
    );
    await openRefinement({ getWaveformPeaks: getPeaks, getEnvelopes: async () => ({}) });
    await settleAfter(() => {});
    const getFraction = (columnPx: number) => columnPx - Math.floor(columnPx);
    expect(getFraction(outlineColumnsPx.at(-1)!)).toBeCloseTo(0.5);
    const paintedSurfaceCount = surfaceColumnsPx.length;
    const askedCount = getPeaks.mock.calls.length;

    // When
    await pressOnSlider("ArrowRight");

    // Then: the middles of the columns lie 0.2 pixels further
    expect(getFraction(outlineColumnsPx.at(-1)!)).toBeCloseTo(0.7);
    expect(paintedSurfaceCount).toBeGreaterThan(0);
    expect(surfaceColumnsPx).toHaveLength(paintedSurfaceCount);
    expect(getPeaks).toHaveBeenCalledTimes(askedCount);
  });

  it("stops what the time axis played as it opens, so nothing sounds by itself", async () => {
    // Given: the time axis plays
    await openApp(ROOM, PROJECT, { getSession: async () => VIEW_WITH_INNER_ANCHOR, getWaveformPeaks });
    await settleAfter(() => playback.play());

    // When
    await click(getMenuItem("Fein abgleichen…"));

    // Then
    expect(playback.get().playing).toBe(false);
    for (const player of getTaskPanel().querySelectorAll("audio")) expect(players.isPlaying(player)).toBe(false);
  });

  it("offers fine alignment in the menu of a clock only for an anchor between two recordings", async () => {
    // Given: the photo camera's clock is set by an anchor between a recording and a photo
    const photo = SESSION_VIEW.sources.find((source) => source.deviceId === "camera")!;
    const photoAnchor = createAnchor({ b: { sourceId: photo.id, atMediaMs: 0 } });

    // When
    await openApp(ROOM, PROJECT, {
      getSession: async () => ({ ...SESSION_VIEW, anchors: [photoAnchor] }),
      getWaveformPeaks,
    });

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

  it("says which file cannot be played, as when listening for a check, and lets “Anhören” rest", async () => {
    // Given
    await openRefinement();
    const status = getTaskPanel().querySelector('[role="status"]:not([data-toast] *)');
    const [, rightPlayer] = [...getTaskPanel().querySelectorAll("audio")];

    // When: the original of the dragged recording is missing
    await fire(rightPlayer!, new Event("error"));

    // Then: the same live region names it and what follows
    expect(status!.textContent).toBe(
      "V-01 lässt sich nicht abspielen. Ohne beide Aufnahmen lässt sich nichts anhören. Die Wellen kannst du trotzdem übereinanderlegen.",
    );
    expect(getTaskPanel().querySelector('[role="status"]:not([data-toast] *)')).toBe(status);
    expect(getButton("Anhören: A-01 linkes Ohr, V-01 rechtes")!.disabled).toBe(true);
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
      getWaveformPeaks,
    });
    const card = [...getRoom().querySelectorAll("dialog")].find((dialog) =>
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
    const replaceAnchor = vi.fn(async () => SESSION_VIEW);
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW, getWaveformPeaks, replaceAnchor });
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
      expect.objectContaining({
        aSourceId: "a1",
        aAtMediaPosition: "1340.000",
        bSourceId: "v3",
        bAtMediaPosition: "20.002",
      }),
    );
  });

  it("shows where the suggestion puts the clock before anything is moved", async () => {
    // Given
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW, getWaveformPeaks });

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
    const removeAnchor = vi.fn(async () => ({ ...SESSION_VIEW, anchors: [] }));
    await openApp(`${ROOM}?anchor=${INNER_ANCHOR.id}`, PROJECT, {
      getSession: async () => VIEW_WITH_INNER_ANCHOR,
      getWaveformPeaks,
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

function createAnchor(more: Partial<AnchorView>): AnchorView {
  return { ...ANCHOR, ...more };
}

function createPeaks(fromMediaMs: number, levels: number[], bucketMs: number): Peaks {
  return {
    fromMediaMs,
    toMediaMs: fromMediaMs + levels.length * bucketMs,
    bucketMs,
    max: Float32Array.from(levels),
    min: Float32Array.from(levels, (level) => -level),
    rms: Float32Array.from(levels),
  };
}
