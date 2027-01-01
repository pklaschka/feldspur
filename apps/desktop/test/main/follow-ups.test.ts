/**
 * Follow-up recordings (`apps/desktop/src/main/project/follow-ups.ts`): linking GoPro chapters after collecting, setting
 * one link by hand, chaining several recordings at once and separating them again. Checked against the main process,
 * without UI.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectStore, type Device, type FieldSession, type Source } from "@feldspur/core";
import { toMilliseconds } from "@feldspur/core/time";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import {
  chainRecordings,
  linkGoProChapters,
  separateRecordings,
  setFollows,
} from "../../src/main/project/follow-ups.ts";

let folder: string;
let store: ProjectStore;
let session: FieldSession;
let recorder: Device;
let shaCount = 0;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "feldspur-follow-ups-"));
  store = ProjectStore.create(join(folder, "t.feldspur"), { projectName: "Test" });
  session = store.addSession({ title: "Testmarkt", date: "2026-09-14", place: "", extra: {} });
  recorder = store.addDevice({ sessionId: session.id, label: "Rekorder" });
});
afterEach(() => {
  store.close();
  rmSync(folder, { recursive: true, force: true });
});

describe("linking after collecting", () => {
  it("links the chapters of a GoPro", () => {
    const chapters = ["GX010042.MP4", "GX020042.MP4", "GX030042.MP4", "GX010043.MP4"].map((fileName) =>
      addSource(fileName, { sourceKind: "video" }),
    );
    expect(linkGoProChapters(store, session.id, toIdSet(chapters))).toBe(2);
    expect(getLinks()).toEqual(["GX020042.MP4 → GX010042.MP4", "GX030042.MP4 → GX020042.MP4"]);
  });

  it("links none of two pairs of chapters with the same names, as either could belong to either", () => {
    const chapters = ["GX010042.MP4", "GX020042.MP4", "GX010042.MP4", "GX020042.MP4"].map((fileName) =>
      addSource(fileName, { sourceKind: "video" }),
    );
    expect(linkGoProChapters(store, session.id, toIdSet(chapters))).toBe(0);
    expect(getLinks()).toEqual([]);
  });

  it("links a second pair with the same names when it is collected after the first one was linked", () => {
    // Given
    const addPair = () => ["GX010042.MP4", "GX020042.MP4"].map((name) => addSource(name, { sourceKind: "video" }));
    const firstPair = addPair();
    linkGoProChapters(store, session.id, toIdSet(firstPair));
    // When
    const secondPair = addPair();
    expect(linkGoProChapters(store, session.id, toIdSet(secondPair))).toBe(1);
    // Then: each second chapter continues the first one of its own pair
    for (const [firstChapter, secondChapter] of [firstPair, secondPair]) {
      expect(store.getSource(secondChapter!.id).continuesSourceId).toBe(firstChapter!.id);
    }
  });

  it("links no chapter that two others could continue", () => {
    const chapters = ["GX010042.MP4", "GX020042.MP4", "GX020042.MP4"].map((fileName) =>
      addSource(fileName, { sourceKind: "video" }),
    );
    expect(linkGoProChapters(store, session.id, toIdSet(chapters))).toBe(0);
  });

  it("does not link a recording that begins where another one ends", () => {
    // Given: a recorder that stores the start time of every file; the second file starts right where the first one ends
    const recordings = [addSource("REC1.WAV"), addSource("REC2.WAV")];
    for (const [position, recording] of recordings.entries()) {
      store.addEvidence({
        sourceId: recording.id,
        evidenceKind: "metadata",
        clock: "device",
        plainDateTimeMs: Date.UTC(2026, 8, 14, 9 + position),
        uncertaintyMs: 1000,
        detail: "Metadaten",
      });
    }
    // When / Then
    expect(linkGoProChapters(store, session.id, toIdSet(recordings))).toBe(0);
    expect(getLinks()).toEqual([]);
  });

  it("does not bring a link back that was removed, when other files are collected later", () => {
    // Given: linked chapters whose link was then removed by hand
    const chapters = [
      addSource("GX010042.MP4", { sourceKind: "video" }),
      addSource("GX020042.MP4", { sourceKind: "video" }),
    ];
    linkGoProChapters(store, session.id, toIdSet(chapters));
    setFollows(store, chapters[1]!.id, null);

    // When: the next chapter is collected
    const nextChapter = addSource("GX030042.MP4", { sourceKind: "video" });
    linkGoProChapters(store, session.id, toIdSet([nextChapter]));

    // Then: only the new chapter is linked
    expect(getLinks()).toEqual(["GX030042.MP4 → GX020042.MP4"]);
  });
});

describe("one link by hand", () => {
  it("is set without circles and duplicates, and only between recordings", () => {
    const [a1, a2, a3] = addRecordings("A1", "A2", "A3");
    const photo = addSource("F1", { sourceKind: "photo" });
    // Given: A2 continues A1, A3 continues A2
    setFollows(store, a2!.id, a1!.id);
    setFollows(store, a3!.id, a2!.id);
    // When / Then: a cycle, a second continuation and a photo are rejected
    expect(() => setFollows(store, a1!.id, a3!.id)).toThrow("main/follow-ups.followCycle");
    expect(() => setFollows(store, a1!.id, a1!.id)).toThrow("main/follow-ups.followCycle");
    expect(() => setFollows(store, a3!.id, a1!.id)).toThrow("main/follow-ups.alreadyFollowed");
    expect(() => setFollows(store, photo.id, a1!.id)).toThrow("main/follow-ups.onlyAvFollow");
    // When: the link is removed, A3 stands alone
    setFollows(store, a3!.id, null);
    expect(getLinks()).toEqual(["A2 → A1"]);
  });
});

describe("chaining several recordings", () => {
  it.each`
    situation                                            | linksBefore                    | chosen             | linksAfter
    ${"nothing linked yet"}                              | ${[]}                          | ${["A", "B", "C"]} | ${["B → A", "C → B"]}
    ${"the first continues one outside"}                 | ${["A → X"]}                   | ${["A", "B"]}      | ${["A → X", "B → A"]}
    ${"another than the first continues one outside"}    | ${["B → X"]}                   | ${["A", "B"]}      | ${["B → A"]}
    ${"one outside continues the last"}                  | ${["X → B"]}                   | ${["A", "B"]}      | ${["B → A", "X → B"]}
    ${"one outside continues the first"}                 | ${["X → A", "Y → X"]}          | ${["A", "B"]}      | ${["B → A", "X → B", "Y → X"]}
    ${"linked in the other direction"}                   | ${["A → B"]}                   | ${["A", "B"]}      | ${["B → A"]}
    ${"turned around, with others before and after"}     | ${["B → X", "A → B", "Y → A"]} | ${["A", "B"]}      | ${["A → X", "B → A", "Y → B"]}
    ${"turned around, with one outside between the two"} | ${["X → B", "A → X"]}          | ${["A", "B"]}      | ${["B → A", "X → B"]}
    ${"a chain that gets one more"}                      | ${["B → A"]}                   | ${["A", "B", "C"]} | ${["B → A", "C → B"]}
    ${"a recording named twice"}                         | ${[]}                          | ${["A", "B", "A"]} | ${["B → A"]}
  `("$situation: $linksBefore becomes $linksAfter", ({ linksBefore, chosen, linksAfter }: Record<string, string[]>) => {
    // Given
    const idByName = addNamedRecordings("A", "B", "C", "X", "Y");
    setLinks(idByName, linksBefore!);
    // When
    expect(
      chainRecordings(
        store,
        chosen!.map((name) => idByName[name]!),
      ),
    ).toBe(session.id);
    // Then
    expect(getLinks()).toEqual(linksAfter);
  });

  it("is one step that undo takes back", () => {
    const idByName = addNamedRecordings("A", "B", "C", "X");
    setLinks(idByName, ["X → A"]);
    store.history.record("Aneinandergehängt", () => chainRecordings(store, [idByName.A!, idByName.B!, idByName.C!]));
    expect(getLinks()).toEqual(["B → A", "C → B", "X → C"]);
    store.history.undo();
    expect(getLinks()).toEqual(["X → A"]);
  });

  it("refuses what cannot be chained, and then changes nothing", () => {
    // Given: A, B and C, with X continuing A and Y continuing B; also a recording of unknown length and a photo
    const idByName = addNamedRecordings("A", "B", "C", "X", "Y");
    setLinks(idByName, ["X → A", "Y → B"]);
    const recordingWithoutLength = addSource("Kaputt.WAV", { durationMs: null });
    const photo = addSource("F1", { sourceKind: "photo" });
    const otherSession = store.addSession({ title: "Hafen", date: "2026-09-15", place: "", extra: {} });
    const recordingElsewhere = addSource("Z", { sessionId: otherSession.id, deviceId: null });
    const [idOfA, idOfB, idOfC] = [idByName.A!, idByName.B!, idByName.C!];

    // When / Then
    expect(() => chainRecordings(store, [idOfA, idOfB, idOfC])).toThrow("main/follow-ups.alreadyFollowed");
    expect(() => chainRecordings(store, [recordingWithoutLength.id, idOfC])).toThrow("main/follow-ups.lengthUnknown");
    expect(() => chainRecordings(store, [idOfC, photo.id])).toThrow("main/follow-ups.onlyAvFollow");
    expect(() => chainRecordings(store, [idOfC, recordingElsewhere.id])).toThrow("main/sources.filesOtherSessions");
    expect(() => chainRecordings(store, [])).toThrow("main/sources.nothingChosen");
    expect(getLinks()).toEqual(["X → A", "Y → B"]);

    // When: the recording of unknown length is the last one, so that no other has to start at its unknown end
    chainRecordings(store, [idOfC, recordingWithoutLength.id]);
    expect(getLinks()).toContain("Kaputt.WAV → C");
  });
});

describe("separating recordings of a chain", () => {
  it.each`
    chosen                       | linksAfter
    ${["A", "B", "C", "D", "E"]} | ${[]}
    ${["B", "C"]}                | ${["B → A", "D → C", "E → D"]}
    ${["A", "C"]}                | ${["B → A", "D → C", "E → D"]}
  `("$chosen of A to E leaves $linksAfter", ({ chosen, linksAfter }: Record<string, string[]>) => {
    const idByName = addNamedRecordings("A", "B", "C", "D", "E");
    setLinks(idByName, ["B → A", "C → B", "D → C", "E → D"]);
    separateRecordings(
      store,
      chosen!.map((name) => idByName[name]!),
    );
    expect(getLinks()).toEqual(linksAfter);
  });
});

/** Adds recordings with these file names. Returns their ids by name. */
function addNamedRecordings(...names: string[]): Record<string, string> {
  return Object.fromEntries(addRecordings(...names).map((recording) => [recording.fileName, recording.id]));
}

function addRecordings(...fileNames: string[]): Source[] {
  return fileNames.map((fileName) => addSource(fileName));
}

function addSource(fileName: string, given: Partial<Parameters<ProjectStore["addSource"]>[0]> = {}): Source {
  return store.addSource({
    sessionId: session.id,
    deviceId: recorder.id,
    sourceKind: "audio",
    originalPath: "/x",
    fileName,
    sizeBytes: 1,
    sha256: (++shaCount).toString(16).padStart(64, "0"),
    durationMs: toMilliseconds({ hours: 1 }),
    metadata: {},
    ...given,
  });
}

/** Links recordings as written: “B → A” makes B continue A. */
function setLinks(idByName: Record<string, string>, links: readonly string[]): void {
  for (const link of links) {
    const [name, continuedName] = link.split(" → ") as [string, string];
    store.updateSource(idByName[name]!, { continuesSourceId: idByName[continuedName]! });
  }
}

/** Every link of the session in the notation of `setLinks`, sorted. */
function getLinks(): string[] {
  const sources = store.listSources(session.id);
  return sources
    .filter((source) => source.continuesSourceId)
    .map((source) => `${source.fileName} → ${store.getSource(source.continuesSourceId!).fileName}`)
    .toSorted();
}

function toIdSet(sources: readonly Source[]): ReadonlySet<string> {
  return new Set(sources.map((source) => source.id));
}
