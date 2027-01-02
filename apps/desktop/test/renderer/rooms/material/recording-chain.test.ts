/**
 * Chaining and separating the chosen recordings (`apps/desktop/src/renderer/rooms/material/model/recordingChain.ts`):
 * the order they are chained in, when they already form a chain, and the messages that name them
 * (`recordingChainText.ts`).
 */
import { toMilliseconds } from "@feldspur/core/time";
import { i18n } from "@lingui/core";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import {
  createSourceView,
  getSessionPlainDateTimeMs,
} from "../../../../src/renderer/gallery/fixtures/material-fixture.ts";
import { setLocale } from "../../../../src/renderer/i18n/index.ts";
import {
  getRecordingsToChain,
  getRecordingsToSeparate,
} from "../../../../src/renderer/rooms/material/model/recordingChain.ts";
import {
  getRecordingsChainedText,
  getRecordingsSeparatedText,
} from "../../../../src/renderer/rooms/material/selection/recordingChainText.ts";
import type { SourceView } from "../../../../src/shared/api/index.ts";

beforeEach(() => setLocale("de"));

describe("the order recordings are chained in", () => {
  it("is that of their start times where every one has its own, and of the file names where two start together", () => {
    const sources = [
      createRecording("REC1", { startPlainDateTimeMs: 3000 }),
      createRecording("REC3", { startPlainDateTimeMs: 1000 }),
      createRecording("REC2", { startPlainDateTimeMs: 1000 }),
    ];
    expect(getChainOrder(sources)).toEqual(["startTime", "REC2", "REC3", "REC1"]);
  });

  it("is that of the numbers in the file names as soon as one has no time", () => {
    const sources = [
      createRecording("REC10", { startPlainDateTimeMs: 1000 }),
      createRecording("REC2"),
      createRecording("REC1", { startPlainDateTimeMs: 3000 }),
    ];
    expect(getChainOrder(sources)).toEqual(["fileName", "REC1", "REC2", "REC10"]);
  });

  it("is not that of a time that only comes from the recording before", () => {
    // Given: REC1 is only placed by continuing REC2, and the clock of its device gave no time
    const sources = [
      createRecording("REC1", {
        placementBasisKind: "follows",
        continuesSourceId: "REC2",
        startPlainDateTimeMs: 5000,
        deviceClockStartPlainDateTimeMs: null,
      }),
      createRecording("REC2", { startPlainDateTimeMs: 4000 }),
      createRecording("REC3", { startPlainDateTimeMs: 9000 }),
    ];
    expect(getChainOrder(sources)).toEqual(["fileName", "REC1", "REC2", "REC3"]);
  });

  it("is that of the device's clock where it showed a time for every one, whatever places them", () => {
    // Given: a recorder whose clock is an hour fast. REC3 has the typed time 09:00; REC2 continues it but really began
    // at 09:10; REC1 is placed at 09:20 by an anchor
    const sources = [
      createRecording("REC1", {
        startPlainDateTimeMs: getSessionPlainDateTimeMs(9, 20),
        correctionMs: -toMilliseconds({ hours: 1 }),
        deviceClockStartPlainDateTimeMs: getSessionPlainDateTimeMs(10, 20),
      }),
      createRecording("REC2", {
        placementBasisKind: "follows",
        continuesSourceId: "REC3",
        startPlainDateTimeMs: getSessionPlainDateTimeMs(9, 30),
        correctionMs: 0,
        deviceClockStartPlainDateTimeMs: getSessionPlainDateTimeMs(10, 10),
      }),
      createRecording("REC3", {
        placementBasisKind: "manual",
        startPlainDateTimeMs: getSessionPlainDateTimeMs(9, 0),
        correctionMs: 0,
        deviceClockStartPlainDateTimeMs: getSessionPlainDateTimeMs(10, 0),
      }),
    ];
    expect(getChainOrder(sources)).toEqual(["startTime", "REC3", "REC2", "REC1"]);
  });

  it("is that of the places on the timeline where the device's clock showed no time for one", () => {
    const sources = [
      createRecording("REC1", { startPlainDateTimeMs: 2000, deviceClockStartPlainDateTimeMs: null }),
      createRecording("REC2", { startPlainDateTimeMs: 1000, deviceClockStartPlainDateTimeMs: 9000 }),
    ];
    expect(getChainOrder(sources)).toEqual(["startTime", "REC2", "REC1"]);
  });

  it.each`
    chosen                      | others
    ${"nothing but one"}        | ${[]}
    ${"a video beside a sound"} | ${[createRecording("C1", { sourceKind: "video" })]}
    ${"another device's"}       | ${[createRecording("REC2", { deviceId: "phone" })]}
    ${"a photo"}                | ${[createRecording("F1", { sourceKind: "photo" })]}
  `("is not offered for $chosen", ({ others }: { others: SourceView[] }) => {
    expect(getChainOrder([createRecording("REC1"), ...others])).toBeNull();
  });

  it("is not offered for recordings without a device, which need not come from the same one", () => {
    const sources = [createRecording("REC1", { deviceId: null }), createRecording("REC2", { deviceId: null })];
    expect(getChainOrder(sources)).toBeNull();
  });
});

describe("recordings that are in one chain already", () => {
  const chain = [
    createRecording("A"),
    createRecording("B", { continuesSourceId: "A" }),
    createRecording("C", { continuesSourceId: "B" }),
    createRecording("D"),
  ];

  it.each`
    chosenIds          | separatedIds
    ${["C", "A", "B"]} | ${["A", "B", "C"]}
    ${["C", "B"]}      | ${["B", "C"]}
    ${["A", "C"]}      | ${["A", "C"]}
    ${["B"]}           | ${null}
    ${["A", "B", "D"]} | ${null}
  `("$chosenIds can be separated: $separatedIds", ({ chosenIds, separatedIds }: Record<string, string[]>) => {
    const chosenSources = chosenIds!.map((sourceId) => chain.find((source) => source.id === sourceId)!);
    const recordingsToSeparate = getRecordingsToSeparate(chosenSources, chain);
    expect(recordingsToSeparate?.map((source) => source.id) ?? null).toEqual(separatedIds);
    if (separatedIds) expect(getRecordingsToChain(chosenSources, chain)).toBeNull();
  });

  it("do not hang the app when a project file holds a circle", () => {
    const circle = [
      createRecording("A", { continuesSourceId: "B" }),
      createRecording("B", { continuesSourceId: "A" }),
      createRecording("C"),
    ];
    expect(getRecordingsToSeparate(circle, circle)).toBeNull();
  });
});

describe("the message after the step", () => {
  it("names a few recordings one by one, of many the first and the last", () => {
    const recordings = Array.from({ length: 8 }, (_, index) => createRecording(`A-0${index + 1}`));
    const getLead = (count: number) =>
      getRecordingsChainedText({ recordingsInOrder: recordings.slice(0, count), isOrderedByStartTime: false }, i18n)
        .lead;
    expect(getLead(3)).toBe("3 Aufnahmen als Folgeaufnahmen markiert: A-01, A-02, A-03.");
    expect(getLead(8)).toBe("8 Aufnahmen als Folgeaufnahmen markiert: A-01 bis A-08.");
  });

  it("says nothing more after separating when every recording has a time of its own", () => {
    const recordings = ["A-01", "A-02"].map((label) => createRecording(label, { startPlainDateTimeMs: 1000 }));
    expect(getRecordingsSeparatedText(recordings, i18n)).toMatchObject({
      lead: "2 Aufnahmen nicht mehr als Folgeaufnahmen markiert: A-01, A-02.",
      text: "",
    });
  });
});

/** What the recordings are ordered by, followed by their names in that order; `null` if chaining is not offered. */
function getChainOrder(sources: SourceView[]): string[] | null {
  const recordingsToChain = getRecordingsToChain(sources, sources);
  if (!recordingsToChain) return null;
  return [
    recordingsToChain.isOrderedByStartTime ? "startTime" : "fileName",
    ...recordingsToChain.recordingsInOrder.map((recording) => recording.id),
  ];
}

/** A sound recording of the recorder that uses `name` as its id, short label and file name. */
function createRecording(name: string, given: Partial<SourceView> = {}): SourceView {
  return createSourceView({
    id: name,
    label: name,
    sourceKind: "audio",
    fileName: name,
    deviceId: "recorder",
    ...given,
  });
}
