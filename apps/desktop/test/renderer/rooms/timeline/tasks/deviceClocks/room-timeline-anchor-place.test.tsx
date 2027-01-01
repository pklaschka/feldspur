// @vitest-environment happy-dom
/**
 * Room “Zeitachse”, fine alignment at another place of both recordings (`apps/desktop/src/renderer/rooms/timeline`):
 * the strip above the waveforms, what follows from it for the rest of the flow, and what is stored. The reckoning is
 * tested in `anchor-place.test.ts`, the flow at the anchor's own place in `room-timeline-refinement.test.tsx`.
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type {
  AutomaticAlignmentResult,
  AnchorView,
  SessionView,
  SourceView,
} from "../../../../../../src/shared/api/index.ts";
import { PROJECT, SESSION_ID, SESSION_VIEW } from "../../../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { playback, resetRoomStores } from "../../../../../../src/renderer/platform/index.ts";
import { click, closeApps, fire, openApp, press, settleAfter } from "../../../../shell/shell-app.tsx";
import { standInForPlayersAndWebAudio } from "../../../../../stand-in-players.ts";

const ROOM = `/session/${SESSION_ID}/timeline`;

/** Ties 6:10 of the recorder's A-01 (10:08:10) to a minute into the tripod camera's V-01, exact to a second. */
const ANCHOR: AnchorView = {
  ...SESSION_VIEW.anchors[0]!,
  b: { ...SESSION_VIEW.anchors[0]!.b, atMediaMs: 60_000 },
  uncertaintyMs: 1_000,
};
const VIEW: SessionView = { ...SESSION_VIEW, anchors: [ANCHOR] };

/** The same with V-01 tied at its very start: half the view is empty there. */
const VIEW_AT_START: SessionView = {
  ...SESSION_VIEW,
  anchors: [{ ...ANCHOR, b: { ...ANCHOR.b, atMediaMs: 0 } }],
};

/** How long V-01 is; it is inside A-01 from start to end. */
const VIDEO_DURATION_MS = SESSION_VIEW.sources.find((source) => source.id === ANCHOR.b.sourceId)!.durationMs!;

const CLEAR_MATCH: AutomaticAlignmentResult = { positionInBMediaMs: 60_300, score: 0.9, distinctness: 2 };
const AMBIGUOUS_MATCH: AutomaticAlignmentResult = { ...CLEAR_MATCH, distinctness: 1.2 };

describe("another place for the anchor in fine alignment", () => {
  let players: ReturnType<typeof standInForPlayersAndWebAudio>;
  beforeEach(() => {
    players = standInForPlayersAndWebAudio();
  });
  afterEach(() => {
    closeApps();
    resetRoomStores();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const getTaskPanel = () => document.querySelector('main section[aria-label="Arbeitsbereich"]')!;
  const getButton = (text: string) =>
    [...getTaskPanel().querySelectorAll("button")].find(
      (button) => button.textContent.startsWith(text) || button.getAttribute("aria-label") === text,
    );
  const getStrip = () => getTaskPanel().querySelector<HTMLElement>('[role="slider"][aria-label^="Stelle"]')!;
  const getWaveformSlider = () => getTaskPanel().querySelector<HTMLElement>('[role="slider"][aria-label^="Welle"]')!;
  const getOutcome = () => getTaskPanel().querySelector(':scope section [role="status"]')!.textContent;
  const pressOnStrip = (key: string, keys: KeyboardEventInit = {}) =>
    fire(getStrip(), new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...keys }));
  const pressOnWaveform = (key: string) =>
    fire(getWaveformSlider(), new KeyboardEvent("keydown", { key, bubbles: true }));
  const openRefinement = async (calls: Parameters<typeof openApp>[2] = {}) => {
    await openApp(ROOM, PROJECT, {
      getSession: async () => VIEW,
      getEnvelopes: async () => ({}),
      getWaveformPeaks: async (_sourceId, fromMediaMs, toMediaMs) => createPeaks(fromMediaMs, toMediaMs),
      ...calls,
    });
    await click(
      [...document.querySelectorAll('main [role="menuitem"]')].find((item) =>
        item.textContent.includes("Fein abgleichen…"),
      ),
    );
  };

  it("names the place at the time of day and in the recording, from the start of what both share", async () => {
    // When
    await openRefinement();

    // Then
    expect(getStrip().getAttribute("aria-label")).toBe("Stelle, an der beide Aufnahmen verankert sind");
    expect(getStrip().getAttribute("aria-valuetext")).toBe("10:08:10 Uhr, 6:10,0 in A-01");
    expect(getStrip().getAttribute("aria-valuemin")).toBe("0");
    expect(getStrip().getAttribute("aria-valuenow")).toBe("60000");
    expect(getStrip().getAttribute("aria-valuemax")).toBe(String(VIDEO_DURATION_MS));
    expect(getStrip().textContent).toBe("");
  });

  it("goes a tenth of the view with the arrow keys, a whole one with Shift, and to both ends", async () => {
    // Given: 1 s is visible
    await openRefinement();
    const getPlaceAfter = async (key: string, shiftKey = false) => {
      await pressOnStrip(key, { shiftKey });
      return Number(getStrip().getAttribute("aria-valuenow"));
    };

    // Then
    expect(await getPlaceAfter("ArrowRight")).toBe(60_100);
    expect(await getPlaceAfter("ArrowRight", true)).toBe(61_100);
    expect(await getPlaceAfter("ArrowLeft")).toBe(61_000);
    expect(await getPlaceAfter("Home")).toBe(0);
    expect(await getPlaceAfter("ArrowLeft", true)).toBe(0);
    expect(await getPlaceAfter("End")).toBe(VIDEO_DURATION_MS);
  });

  it("leaves keys with Mod or Alt to the commands, and the space bar to the playback", async () => {
    // Given
    await openRefinement();
    await click(getButton("Anhören"));

    // When
    await pressOnStrip("ArrowRight", { ctrlKey: true });
    await pressOnStrip("ArrowRight", { metaKey: true });
    await pressOnStrip("ArrowRight", { altKey: true });
    getStrip().focus();
    await press({ key: " " });

    // Then
    expect(getStrip().getAttribute("aria-valuenow")).toBe("60000");
    expect(playback.get().playing).toBe(false);
  });

  it("goes a whole view with ‹ and ›, which rest at the ends", async () => {
    // Given
    await openRefinement();

    // When
    await click(getButton("Einen Ausschnitt später"));

    // Then
    expect(getStrip().getAttribute("aria-valuenow")).toBe("61000");

    // When
    await pressOnStrip("Home");

    // Then
    expect(getButton("Einen Ausschnitt früher")!.getAttribute("aria-disabled")).toBe("true");
    expect(getButton("Einen Ausschnitt später")!.getAttribute("aria-disabled")).toBeNull();
  });

  it("stores another place alone, with the offset and how exact the anchor was", async () => {
    // Given
    const replaceAnchor = vi.fn(async () => VIEW);
    await openRefinement({ replaceAnchor });

    // When
    await pressOnStrip("ArrowRight", { shiftKey: true });

    // Then
    expect(getOutcome()).toBe(
      "Andere Stelle gewählt.Die Aufnahmen liegen zueinander wie bisher. Gleich sie hier ab oder übernimm nur die Stelle.",
    );
    expect(getTaskPanel().textContent).toContain("10:08:11bisher 10:08:10");
    expect(getTaskPanel().textContent).toContain("geht 2:47,0 vor");

    // When
    await click(getButton("Übernehmen"));

    // Then: both points a second later
    expect(replaceAnchor).toHaveBeenCalledExactlyOnceWith(
      ANCHOR.id,
      expect.objectContaining({ aAtMediaPosition: "371.000", bAtMediaPosition: "61.000", uncertaintyMs: 1_000 }),
    );
  });

  it("keeps a move that is not stored yet at another place and on the way back", async () => {
    // Given: moved by 2 ms per key step, 20 with Shift
    await openRefinement();
    for (let step = 0; step < 70; step++) await pressOnWaveform("ArrowLeft");

    // When
    await pressOnStrip("End");

    // Then: the end is where the moved outline ends
    expect(getOutcome()).toContain("Die Welle bleibt um 0,14 s verschoben.");
    expect(getStrip().getAttribute("aria-valuenow")).toBe(getStrip().getAttribute("aria-valuemax"));
    expect(getWaveformSlider().getAttribute("aria-valuenow")).toBe("-140");

    // When
    await click(getButton("Zurück zur bisherigen Stelle"));

    // Then: the link is gone, the focus is where the place is chosen
    expect(getStrip().getAttribute("aria-valuetext")).toContain("10:08:10 Uhr");
    expect(getWaveformSlider().getAttribute("aria-valuenow")).toBe("-140");
    expect(getOutcome()).toContain("Um 0,14 s verschoben.");
    expect(getButton("Zurück zur bisherigen Stelle")).toBeUndefined();
    expect(document.activeElement).toBe(getStrip());
  });

  it("aligns and listens at the chosen place", async () => {
    // Given
    const findAutomaticAlignment = vi.fn(async () => ({ ...CLEAR_MATCH, positionInBMediaMs: 61_200 }));
    const replaceAnchor = vi.fn(async () => VIEW);
    await openRefinement({ findAutomaticAlignment, replaceAnchor });
    await click(getButton("Einen Ausschnitt später"));

    // When
    await click(getButton("Automatisch ausrichten"));

    // Then
    expect(findAutomaticAlignment).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ positionInAMediaMs: 371_000, positionInBMediaMs: 61_000 }),
    );
    expect(getOutcome()).toBe(
      "Die Wellen decken sich.Der Anker bei 10:08:11 Uhr sitzt dann auf zwei Hundertstelsekunden genau. Vorher lagen die Wellen 0,20 s auseinander.",
    );

    // When
    await click(getButton("Anhören"));

    // Then
    const [leftPlayer, rightPlayer] = [...getTaskPanel().querySelectorAll("audio")];
    expect(leftPlayer!.currentTime).toBeCloseTo(369.5);
    expect(rightPlayer!.currentTime).toBeCloseTo(59.7);

    // When
    await click(getButton("Übernehmen"));

    // Then
    expect(replaceAnchor).toHaveBeenCalledExactlyOnceWith(
      ANCHOR.id,
      expect.objectContaining({ aAtMediaPosition: "371.000", bAtMediaPosition: "61.200", uncertaintyMs: 20 }),
    );
  });

  it("stops listening when another place is chosen", async () => {
    // Given
    await openRefinement();
    await click(getButton("Anhören"));
    const [leftPlayer] = [...getTaskPanel().querySelectorAll("audio")];
    expect(players.isPlaying(leftPlayer!)).toBe(true);

    // When
    await pressOnStrip("ArrowRight");

    // Then
    expect(players.isPlaying(leftPlayer!)).toBe(false);
  });

  it("drops a match that comes back after another place was chosen, also when the waveform then lies there again", async () => {
    // Given: the search is still looking
    let finishSearch: (found: AutomaticAlignmentResult | null) => void = () => {};
    const search = new Promise<AutomaticAlignmentResult | null>((resolve) => (finishSearch = resolve));
    await openRefinement({ findAutomaticAlignment: () => search });
    await click(getButton("Automatisch ausrichten"));

    // When: the place goes 100 ms on and the outline back by as much, so the same point of V-01 is under the line
    await pressOnStrip("ArrowRight");
    for (let step = 0; step < 50; step++) await pressOnWaveform("ArrowRight");
    await settleAfter(() => finishSearch(CLEAR_MATCH));

    // Then
    expect(getWaveformSlider().getAttribute("aria-valuenow")).toBe("100");
    expect(getOutcome()).toContain("Um 0,10 s verschoben.");
  });

  it("does not store another place while the search still looks there, as its match would be lost", async () => {
    // Given: another place, and the search is still looking
    let finishSearch: (found: AutomaticAlignmentResult | null) => void = () => {};
    const search = new Promise<AutomaticAlignmentResult | null>((resolve) => (finishSearch = resolve));
    const replaceAnchor = vi.fn(async () => VIEW);
    await openRefinement({ findAutomaticAlignment: () => search, replaceAnchor });
    await pressOnStrip("ArrowRight");
    await click(getButton("Automatisch ausrichten"));

    // When
    await click(getButton("Übernehmen"));

    // Then
    expect(replaceAnchor).not.toHaveBeenCalled();
    expect(getButton("Übernehmen")!.getAttribute("aria-disabled")).toBe("true");

    // When: the search has ended
    await settleAfter(() => finishSearch(null));
    await click(getButton("Übernehmen"));

    // Then
    expect(replaceAnchor).toHaveBeenCalledOnce();
  });

  it("starts over when “Rückgängig” moves the anchor itself meanwhile", async () => {
    // Given: another place is chosen but not stored
    let sessionView = VIEW;
    const undo = vi.fn(async () => {
      sessionView = {
        ...VIEW,
        anchors: [{ ...ANCHOR, a: { ...ANCHOR.a, atMediaMs: 400_000 }, b: { ...ANCHOR.b, atMediaMs: 90_000 } }],
      };
      return { label: "Anker geändert", project: PROJECT, sessionView, historyTarget: null };
    });
    await openRefinement({
      getSession: async () => sessionView,
      undo,
      getHistoryState: async () => ({ undo: "Anker geändert", redo: null, serial: 1 }),
    });
    await pressOnStrip("End");

    // When
    await press({ key: "z", ctrlKey: true });

    // Then: at the place the anchor has now, with nothing to store
    expect(undo).toHaveBeenCalledOnce();
    expect(getStrip().getAttribute("aria-valuenow")).toBe("90000");
    expect(getOutcome()).toContain("Noch nichts verschoben.");
    expect(getButton("Übernehmen")!.getAttribute("aria-disabled")).toBe("true");
  });

  it("comes into view as it opens and closes again where scrolling answers with a promise, as in Chromium", async () => {
    // Given
    const scrollIntoView = vi.fn(async () => {});
    Object.assign(HTMLElement.prototype, { scrollIntoView });
    try {
      await openRefinement();
      expect(scrollIntoView).toHaveBeenCalled();

      // When
      await click(getButton("Abbrechen"));

      // Then
      expect(getTaskPanel().querySelector("tbody")!.textContent).toContain("Kamera Stativ");
    } finally {
      Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
    }
  });

  it("does not call the anchor exact after a match that is not clear, neither in words nor as it is stored", async () => {
    // Given
    const replaceAnchor = vi.fn(async () => VIEW);
    await openRefinement({ findAutomaticAlignment: async () => AMBIGUOUS_MATCH, replaceAnchor });

    // When
    await click(getButton("Automatisch ausrichten"));

    // Then
    expect(getOutcome()).toContain("Nicht eindeutig. Hör zur Kontrolle hinein.");
    expect(getOutcome()).not.toContain("Hundertstelsekunden");
    expect(getOutcome()).toContain("gilt der Anker nur auf 1\u00a0s genau");
    expect(getOutcome()).toContain("Auf dem Streifen über den Wellen");

    // When
    await click(getButton("Übernehmen"));

    // Then
    expect(replaceAnchor).toHaveBeenCalledExactlyOnceWith(ANCHOR.id, expect.objectContaining({ uncertaintyMs: 1_000 }));
  });

  it("lets a clear match that moves nothing be stored: the anchor is more exact than before", async () => {
    // Given
    const replaceAnchor = vi.fn(async () => VIEW);
    await openRefinement({
      findAutomaticAlignment: async () => ({ ...CLEAR_MATCH, positionInBMediaMs: 60_000 }),
      replaceAnchor,
    });

    // When
    await click(getButton("Automatisch ausrichten"));

    // Then
    expect(getOutcome()).toContain("sitzt schon richtig, auf zwei Hundertstelsekunden genau.");

    // When
    await click(getButton("Übernehmen"));

    // Then
    expect(replaceAnchor).toHaveBeenCalledExactlyOnceWith(ANCHOR.id, expect.objectContaining({ uncertaintyMs: 20 }));
  });

  it("points to the strip where a recording starts or ends in view, and not where both run through", async () => {
    // Given
    const advice = "Auf dem Streifen über den Wellen kannst du eine deutlichere Stelle wählen.";
    await openRefinement({ getSession: async () => VIEW_AT_START });

    // Then
    expect(getOutcome()).toContain(`V-01 beginnt erst hier. ${advice}`);

    // When: a place is chosen, one knows the strip
    await pressOnStrip("End");

    // Then
    expect(getOutcome()).not.toContain(advice);

    // When
    closeApps();
    await openRefinement();

    // Then
    expect(getOutcome()).not.toContain(advice);
  });

  it("shows and moves the place also for recordings without a time of day", async () => {
    // Given
    const view = withSources(VIEW, (source) => ({ ...source, startPlainDateTimeMs: null }));
    await openRefinement({ getSession: async () => view });

    // When
    await pressOnStrip("ArrowRight", { shiftKey: true });

    // Then
    expect(getStrip().getAttribute("aria-valuetext")).toBe("6:11,0 in A-01");
    expect(getTaskPanel().textContent).toContain("6:11 in A-01bisher 6:10 in A-01");
  });

  it("works with recordings that share less than what is visible, and points nowhere else", async () => {
    // Given: V-01 is 600 ms long and tied at 200 ms
    const view = withSources({ ...VIEW, anchors: [{ ...ANCHOR, b: { ...ANCHOR.b, atMediaMs: 200 } }] }, (source) =>
      source.id === ANCHOR.b.sourceId ? { ...source, durationMs: 600 } : source,
    );
    await openRefinement({ getSession: async () => view });

    // Then
    expect(getOutcome()).toBe("Noch nichts verschoben. Zieh die Umrisslinie oder lass sie automatisch ausrichten.");

    // When
    await click(getButton("Einen Ausschnitt später"));

    // Then
    expect(getStrip().getAttribute("aria-valuenow")).toBe("600");
    expect(getStrip().getAttribute("aria-valuemax")).toBe("600");
  });

  it("leaves out the strip when it is not known how long the recordings are", async () => {
    // When
    await openRefinement({
      getSession: async () => withSources(VIEW, (source) => ({ ...source, durationMs: null })),
    });

    // Then
    expect(getStrip()).toBeNull();
    expect(getWaveformSlider()).not.toBeNull();
  });

  describe("with the pointer", () => {
    /** Without layout the strip counts as 600 pixels wide: a pixel stands for so much time. */
    const PX_DURATION_MS = (VIDEO_DURATION_MS * 1.05) / 600;
    const getStripPx = (placeMs: number) => (placeMs + VIDEO_DURATION_MS * 0.025) / PX_DURATION_MS;
    const point = (type: string, clientX: number, button = 0) =>
      fire(getStrip(), new PointerEvent(type, { button, clientX, bubbles: true }));
    const getPlaceMs = () => Number(getStrip().getAttribute("aria-valuenow"));

    /** V-01 has a bang a little after 300 s, which its envelope knows to a quarter of a second. */
    const BANG_MS = 300_080;
    const createBangEnvelope = () => {
      const loudnessValues = new Uint8Array((VIDEO_DURATION_MS / 1_000) * 4).fill(30);
      loudnessValues[300 * 4] = 240;
      return { rate: 4, loudnessValues };
    };
    const getBangPeaks = async (_sourceId: string, fromMediaMs: number, toMediaMs: number, bucketCount: number) =>
      createBangPeaks(BANG_MS, { fromMediaMs, toMediaMs, bucketCount });

    it("chooses the peak of the loud spot next to the pointer", async () => {
      // Given: the bang is a few seconds beside the pointer
      await openRefinement({
        getEnvelopes: async () => ({ [ANCHOR.b.sourceId]: createBangEnvelope() }),
        getWaveformPeaks: getBangPeaks,
      });

      // When
      await point("pointerdown", getStripPx(302_000));
      await point("pointermove", getStripPx(302_000) + 2);
      await point("pointerup", getStripPx(302_000) + 2);

      // Then
      expect(getPlaceMs()).toBe(BANG_MS);
    });

    it("leaves the place where a search already looks, so its match is not dropped when the peak comes late", async () => {
      // Given: the file is slow to read
      let finishReading = () => {};
      const reading = new Promise<void>((resolve) => (finishReading = resolve));
      const findAutomaticAlignment = vi.fn(() => new Promise<AutomaticAlignmentResult | null>(() => {}));
      await openRefinement({
        findAutomaticAlignment,
        getEnvelopes: async () => ({ [ANCHOR.b.sourceId]: createBangEnvelope() }),
        getWaveformPeaks: async (...peakRequest) => {
          await reading;
          return getBangPeaks(...peakRequest);
        },
      });
      await point("pointerdown", getStripPx(302_000));
      await point("pointerup", getStripPx(302_000));

      // When
      await click(getButton("Automatisch ausrichten"));
      await settleAfter(finishReading);

      // Then: in the middle of the envelope's quarter of a second, where the search looks
      expect(getPlaceMs()).toBe(300_125);
      expect(findAutomaticAlignment).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ positionInBMediaMs: 300_125 }),
      );
    });

    it("stays at the place chosen since, however late the peak comes", async () => {
      // Given
      let finishReading = () => {};
      const reading = new Promise<void>((resolve) => (finishReading = resolve));
      await openRefinement({
        getEnvelopes: async () => ({ [ANCHOR.b.sourceId]: createBangEnvelope() }),
        getWaveformPeaks: async (...peakRequest) => {
          await reading;
          return getBangPeaks(...peakRequest);
        },
      });
      await point("pointerdown", getStripPx(302_000));
      await point("pointerup", getStripPx(302_000));

      // When
      await pressOnStrip("Home");
      await settleAfter(finishReading);

      // Then
      expect(getPlaceMs()).toBe(0);
    });

    it("chooses a loud spot just missed with a second click, though it lies within the frame", async () => {
      // Given: the first click lands 10 pixels before the bang at 300 s, too far for it
      await openRefinement({
        getEnvelopes: async () => ({ [ANCHOR.b.sourceId]: createBangEnvelope() }),
        getWaveformPeaks: getBangPeaks,
      });
      await point("pointerdown", getStripPx(300_000) - 10);
      await point("pointerup", getStripPx(300_000) - 10);
      expect(getPlaceMs()).toBeLessThan(299_000);

      // When
      await point("pointerdown", getStripPx(300_000) - 4);
      await point("pointerup", getStripPx(300_000) - 4);

      // Then
      expect(getPlaceMs()).toBe(BANG_MS);
    });

    it("reads the sound of a recording that was not analysed from its file, and only that", async () => {
      // Given: only the reference is analysed; V-01 has a bang 300 s after its start
      const referenceValues = new Uint8Array(100).fill(30);
      const readEnvelope = vi.fn(async () => createBangEnvelope());
      await openRefinement({
        getSession: async () => ({ ...VIEW, analyzedCount: 1 }),
        getEnvelopes: async () => ({ [ANCHOR.a.sourceId]: { rate: 4, loudnessValues: referenceValues } }),
        readEnvelope,
        getWaveformPeaks: getBangPeaks,
      });

      // When
      await point("pointerdown", getStripPx(302_000));

      // Then
      expect(getPlaceMs()).toBe(BANG_MS);
      expect(readEnvelope).toHaveBeenCalledExactlyOnceWith(ANCHOR.b.sourceId);
    });

    it("chooses the pointed place without envelopes, and not with the secondary button", async () => {
      // Given
      await openRefinement();

      // When
      await point("pointerdown", getStripPx(302_000), 2);

      // Then
      expect(getPlaceMs()).toBe(60_000);

      // When
      await point("pointerdown", getStripPx(302_000));

      // Then
      expect(getPlaceMs()).toBeCloseTo(302_000, -1);
    });

    it("takes hold of the frame without a jump and moves both recordings with it", async () => {
      // Given
      await openRefinement();
      const startPx = getStripPx(60_000) + 6;

      // When: pressed beside the line, but on the frame
      await point("pointerdown", startPx);

      // Then
      expect(getPlaceMs()).toBe(60_000);

      // When
      await point("pointermove", startPx + 100);

      // Then
      expect(getPlaceMs()).toBeCloseTo(60_000 + 100 * PX_DURATION_MS, -1);
      expect(getWaveformSlider().getAttribute("aria-valuenow")).toBe("0");

      // When: released, the pointer moves on without the frame
      await point("pointerup", startPx + 100);
      await point("pointermove", startPx + 200);

      // Then
      expect(getPlaceMs()).toBeCloseTo(60_000 + 100 * PX_DURATION_MS, -1);
    });

    it("loads no waveform for the places it is dragged past, only once it rests", async () => {
      // Given
      const getWaveformPeaks = vi.fn(async (_sourceId: string, fromMediaMs: number, toMediaMs: number) =>
        createPeaks(fromMediaMs, toMediaMs),
      );
      await openRefinement({ getWaveformPeaks });
      await settleAfter(() => {});
      getWaveformPeaks.mockClear();
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

      // When
      const startPx = getStripPx(60_000);
      const pointAndWait = (type: string, clientX: number, waitingDurationMs: number) =>
        act(async () => {
          getStrip().dispatchEvent(new PointerEvent(type, { clientX, bubbles: true }));
          await vi.advanceTimersByTimeAsync(waitingDurationMs);
        });
      await pointAndWait("pointerdown", startPx, 0);
      for (const movedPx of [20, 40, 60, 80, 100]) await pointAndWait("pointermove", startPx + movedPx, 100);

      // Then
      expect(getWaveformPeaks).not.toHaveBeenCalled();

      // When: released, and nothing more for a moment
      await pointAndWait("pointerup", startPx + 100, 200);

      // Then: only around where it rests now
      const restingMediaMs = ANCHOR.a.atMediaMs + 100 * PX_DURATION_MS;
      const askedOfReference = getWaveformPeaks.mock.calls.filter(([sourceId]) => sourceId === ANCHOR.a.sourceId);
      expect(askedOfReference.length).toBeGreaterThan(0);
      for (const [, fromMediaMs] of askedOfReference)
        expect(Math.abs(fromMediaMs - restingMediaMs)).toBeLessThan(3_000);
    });
  });
});

/** The view with other values in its recordings. */
function withSources(view: SessionView, changeSource: (source: SourceView) => SourceView): SessionView {
  return {
    ...view,
    sources: view.sources.map((source) =>
      source.id === ANCHOR.a.sourceId || source.id === ANCHOR.b.sourceId ? changeSource(source) : source,
    ),
  };
}

function createPeaks(fromMediaMs: number, toMediaMs: number) {
  const levels = Float32Array.from([0.1, 0.2]);
  return { fromMediaMs, toMediaMs, bucketMs: (toMediaMs - fromMediaMs) / 2, min: levels, max: levels, rms: levels };
}

/** The peaks of a part of a recording that is quiet but for one bang, which fades within a tenth of a second. */
function createBangPeaks(bangMediaMs: number, part: { fromMediaMs: number; toMediaMs: number; bucketCount: number }) {
  const { fromMediaMs, toMediaMs, bucketCount } = part;
  const bucketMs = (toMediaMs - fromMediaMs) / bucketCount;
  const max = Float32Array.from({ length: bucketCount }, (_, peakIndex) => {
    const sinceBangMs = fromMediaMs + (peakIndex + 1) * bucketMs - bangMediaMs;
    return sinceBangMs < 0 ? 0.01 : 0.8 * Math.exp(-sinceBangMs / 30);
  });
  return { fromMediaMs, toMediaMs, bucketMs, min: max.map((amplitude) => -amplitude), max, rms: max };
}
