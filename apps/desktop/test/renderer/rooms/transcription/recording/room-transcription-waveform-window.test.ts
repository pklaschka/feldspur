/**
 * Which stretch of a recording the waveform of the room “Transkription” shows, in which tiles its peaks lie, and which
 * point a place in it means (`apps/desktop/src/renderer/rooms/transcription/recording/waveform/waveformWindow.ts`); and the
 * marks it draws (`waveformMarks.ts`).
 */
import { describe, expect, it } from "vite-plus/test";
import {
  getWaveformMarks,
  getWaveformMarksBetween,
} from "../../../../../src/renderer/rooms/transcription/recording/waveform/waveformMarks.ts";
import {
  getMediaMsAtWaveformFraction,
  getWaveformTileIndices,
  getWaveformWindow,
} from "../../../../../src/renderer/rooms/transcription/recording/waveform/waveformWindow.ts";

/** A recording of ten minutes, shown 30 s at a time. */
const DURATION_MS = 600_000;
const WAVEFORM_WINDOW_DURATION_MS = 30_000;

describe("stretch the waveform shows", () => {
  it.each`
    situation                               | positionMediaMs | fromMediaMs | markFraction
    ${"in the middle of the file"}          | ${300_000}      | ${292_500}  | ${0.25}
    ${"at the start"}                       | ${0}            | ${0}        | ${0}
    ${"less than a quarter window in"}      | ${3000}         | ${0}        | ${0.1}
    ${"exactly a quarter window in"}        | ${7500}         | ${0}        | ${0.25}
    ${"close to the end: the mark wanders"} | ${590_000}      | ${570_000}  | ${2 / 3}
    ${"at the end"}                         | ${600_000}      | ${570_000}  | ${1}
  `("$situation", ({ positionMediaMs, fromMediaMs, markFraction }) => {
    const waveformWindow = getWaveformWindow(positionMediaMs, WAVEFORM_WINDOW_DURATION_MS, DURATION_MS);
    expect(waveformWindow.fromMediaMs).toBe(fromMediaMs);
    expect(waveformWindow.toMediaMs).toBe(fromMediaMs + WAVEFORM_WINDOW_DURATION_MS);
    expect(waveformWindow.markFraction).toBeCloseTo(markFraction);
  });

  it("starts a recording shorter than the window at the left edge and lets the mark wander", () => {
    expect(getWaveformWindow(6000, WAVEFORM_WINDOW_DURATION_MS, 12_000)).toEqual({
      fromMediaMs: 0,
      toMediaMs: WAVEFORM_WINDOW_DURATION_MS,
      markFraction: 0.2,
    });
  });
});

describe("tiles of the waveform", () => {
  it.each`
    situation                                        | positionMediaMs | tileIndices
    ${"at the start: the first tile and the next"}   | ${0}            | ${[0, 1]}
    ${"across two tiles: both and their neighbours"} | ${300_000}      | ${[8, 9, 10, 11]}
    ${"at the end: nothing beyond the file"}         | ${600_000}      | ${[18, 19]}
  `("$situation", ({ positionMediaMs, tileIndices }) => {
    const waveformWindow = getWaveformWindow(positionMediaMs, WAVEFORM_WINDOW_DURATION_MS, DURATION_MS);
    expect(getWaveformTileIndices(waveformWindow, WAVEFORM_WINDOW_DURATION_MS, DURATION_MS)).toEqual(tileIndices);
  });

  it("names the one tile of a recording shorter than the window", () => {
    const waveformWindow = getWaveformWindow(0, WAVEFORM_WINDOW_DURATION_MS, 12_000);
    expect(getWaveformTileIndices(waveformWindow, WAVEFORM_WINDOW_DURATION_MS, 12_000)).toEqual([0]);
  });

  it("names a tile even before the length of the recording is known", () => {
    expect(
      getWaveformTileIndices(getWaveformWindow(0, WAVEFORM_WINDOW_DURATION_MS, 0), WAVEFORM_WINDOW_DURATION_MS, 0),
    ).toEqual([0]);
  });
});

describe("point under a place of the waveform", () => {
  const waveformWindow = { fromMediaMs: 292_500, toMediaMs: 322_500 };

  it.each`
    situation                            | waveformFraction | mediaMs
    ${"the left edge"}                   | ${0}             | ${292_500}
    ${"the middle"}                      | ${0.5}           | ${307_500}
    ${"the right edge"}                  | ${1}             | ${322_500}
    ${"left of the waveform: its edge"}  | ${-0.4}          | ${292_500}
    ${"right of the waveform: its edge"} | ${1.7}           | ${322_500}
  `("$situation", ({ waveformFraction, mediaMs }) => {
    expect(getMediaMsAtWaveformFraction(waveformWindow, waveformFraction, DURATION_MS)).toBe(mediaMs);
  });

  it("stays inside a recording that ends before the right edge", () => {
    expect(getMediaMsAtWaveformFraction({ fromMediaMs: 0, toMediaMs: 30_000 }, 0.9, 12_000)).toBe(12_000);
  });
});

describe("marks of the waveform", () => {
  const transcriptLine = (id: string, sourceId: string, atMediaMs: number) => ({
    id,
    sourceId,
    atMediaMs,
    plainDateTimeMs: null,
    speaker: "",
    text: "",
    isUnreadImport: false,
  });
  const note = (id: string, fromMediaMs: number | null, toMediaMs: number | null, done = false) => ({
    id,
    sourceId: "v2",
    fromMediaMs,
    toMediaMs,
    text: `note ${id}`,
    done,
  });
  const sessionView = {
    transcriptLines: [
      transcriptLine("l2", "v2", 40_000),
      transcriptLine("l1", "v2", 5000),
      transcriptLine("other", "a1", 7000),
    ],
    sourceNotes: [note("range", 10_000, 25_000), note("point", 50_000, null, true), note("whole", null, null)],
  };

  it("takes the lines of the recording in order and its notes with a range; a note on one point has no length", () => {
    expect(getWaveformMarks(sessionView, "v2")).toEqual({
      transcriptLineAtMediaMsList: [5000, 40_000],
      noteBands: [
        { sourceNoteId: "range", fromMediaMs: 10_000, toMediaMs: 25_000, isDone: false, text: "note range" },
        { sourceNoteId: "point", fromMediaMs: 50_000, toMediaMs: 50_000, isDone: true, text: "note point" },
      ],
    });
  });

  it("keeps the marks of a stretch, a band as soon as a part of it lies inside", () => {
    const marksBetween = getWaveformMarksBetween(getWaveformMarks(sessionView, "v2"), 20_000, 45_000);
    expect(marksBetween.transcriptLineAtMediaMsList).toEqual([40_000]);
    expect(marksBetween.noteBands.map((noteBand) => noteBand.sourceNoteId)).toEqual(["range"]);
  });
});
