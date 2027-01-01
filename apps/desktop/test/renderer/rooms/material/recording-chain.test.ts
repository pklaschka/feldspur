/**
 * What several chosen recordings can become together
 * (`apps/desktop/src/renderer/rooms/material/model/recordingChain.ts`): the order they are chained in, and when they are
 * one chain already; with the message that names them (`recordingChainText.ts`).
 */
import { i18n } from "@lingui/core";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import { createSourceView } from "../../../../src/renderer/gallery/fixtures/material-fixture.ts";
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

  it("does not count a time that only comes from the recording before", () => {
    // Given: REC1 has been placed at the end of REC2
    const follower = { placementBasisKind: "follows", continuesSourceId: "REC2", startPlainDateTimeMs: 5000 } as const;
    const others = [
      createRecording("REC2", { startPlainDateTimeMs: 4000 }),
      createRecording("REC3", { startPlainDateTimeMs: 9000 }),
    ];
    // When: it has no time of its own
    const untimed = createRecording("REC1", { ...follower, deviceClockStartPlainDateTimeMs: null });
    // Then
    expect(getChainOrder([untimed, ...others])).toEqual(["fileName", "REC1", "REC2", "REC3"]);

    // When: its device's clock showed one
    const timed = createRecording("REC1", { ...follower, deviceClockStartPlainDateTimeMs: 12_000, correctionMs: -500 });
    // Then
    expect(getChainOrder([timed, ...others])).toEqual(["startTime", "REC2", "REC3", "REC1"]);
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
    expect(getLead(3)).toBe("3 Aufnahmen aneinandergehängt: A-01, A-02, A-03.");
    expect(getLead(8)).toBe("8 Aufnahmen aneinandergehängt: A-01 bis A-08.");
  });

  it("says nothing more after separating when every recording has a time of its own", () => {
    const recordings = ["A-01", "A-02"].map((label) => createRecording(label, { startPlainDateTimeMs: 1000 }));
    expect(getRecordingsSeparatedText(recordings, i18n)).toMatchObject({
      lead: "2 Aufnahmen voneinander gelöst: A-01, A-02.",
      text: "",
    });
  });
});

/** What the order comes from, then the names of the recordings in it; `null` when chaining is not offered. */
function getChainOrder(sources: SourceView[]): string[] | null {
  const recordingsToChain = getRecordingsToChain(sources, sources);
  if (!recordingsToChain) return null;
  return [
    recordingsToChain.isOrderedByStartTime ? "startTime" : "fileName",
    ...recordingsToChain.recordingsInOrder.map((recording) => recording.id),
  ];
}

/** A sound recording of the recorder whose id, short label and file name are all `name`. */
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
