/**
 * Context in time resolution (`packages/core/src/resolve.ts`): sources and diary entries that are deliberately placed
 * before the chronology without a time of day (issue #108). They leave the timeline, keep their order and do not
 * disturb the other positions. At the made-up test market from `packages/core/test/scenario.ts`.
 */
import { describe, expect, it } from "vite-plus/test";
import { resolveTimeline } from "../src/resolve.ts";
import { toPlainTimeString } from "../src/time.ts";
import { CONTEXT_DEFAULTS, getPlainDateTimeMsAt, createTestMarket } from "./scenario.ts";

describe("context: deliberately without time of day", () => {
  it("a photo with EXIF as context leaves the timeline, the time of day is remembered as the way back", () => {
    // Given: a photo with EXIF time is kept as context
    const input = createTestMarket();
    const photo = input.sources.find((source) => source.id === "IMG_0231.jpg")!;
    photo.role = "context";
    // When: Feldspur computes the timeline
    const timeline = resolveTimeline(input);
    // Then: it is listed as context, with the time of day it would otherwise have
    expect(timeline.placements.has("IMG_0231.jpg")).toBe(false);
    expect(timeline.context).toHaveLength(1);
    expect(timeline.context[0]).toMatchObject({
      key: "source:IMG_0231.jpg",
      sourceId: "IMG_0231.jpg",
      contextPosition: 1,
    });
    expect(toOptionalPlainTimeString(timeline.context[0]!.wouldStartPlainDateTimeMs)).toBe(
      toOptionalPlainTimeString(
        resolveTimeline(createTestMarket()).placements.get("IMG_0231.jpg")!.startPlainDateTimeMs,
      ),
    );
    // Back: placed exactly as before. When: it comes back into the chronology, it is placed exactly as before
    photo.role = "timeline";
    expect(resolveTimeline(input).placements.get("IMG_0231.jpg")!.startPlainDateTimeMs).toBe(
      timeline.context[0]!.wouldStartPlainDateTimeMs,
    );
  });

  it("a photo without evidence as context: no way back with a time of day", () => {
    // Given: a photo without time evidence as context
    const input = createTestMarket();
    input.evidence = input.evidence.filter((evidence) => evidence.sourceId !== "IMG_0232.jpg");
    input.sources.find((source) => source.id === "IMG_0232.jpg")!.role = "context";
    const timeline = resolveTimeline(input);
    // Then: there is no time of day for the way back
    expect(timeline.context[0]!.wouldStartPlainDateTimeMs).toBeNull();
  });

  it("a context photo with contradicting evidence reports no contradiction", () => {
    // Given: a photo whose file name contradicts the metadata, as context
    const input = createTestMarket();
    input.evidence.push({
      ...input.evidence.find((evidence) => evidence.sourceId === "IMG_0231.jpg")!,
      id: "x",
      evidenceKind: "filename",
      plainDateTimeMs: getPlainDateTimeMsAt(9, 0),
    });
    input.sources.find((source) => source.id === "IMG_0231.jpg")!.role = "context";
    const timeline = resolveTimeline(input);
    // Then: no contradiction as long as it is context
    expect(timeline.placements.has("IMG_0231.jpg")).toBe(false);
    // When: it comes back into the chronology, the contradiction is open
    input.sources.find((source) => source.id === "IMG_0231.jpg")!.role = "timeline";
    expect(resolveTimeline(input).placements.get("IMG_0231.jpg")!.conflict.state).toBe("open");
  });

  it("a context diary entry without noted-at time is missing from the chronology and does not make the scan page uncertain", () => {
    // Given: a map without noted-at time next to a dated entry on the same page
    const timeline = resolveTimeline(createMarketWithMap());
    // Then: it is listed as context, and the page still counts as certain
    expect(timeline.diaryEntryPlacements.has("karte")).toBe(false);
    expect(timeline.context.map((contextItem) => contextItem.key)).toEqual(["entry:karte"]);
    const page = timeline.placements.get("Tagebuch_S01.jpg")!;
    expect(page.status).toBe("ok");
    expect(page.notes).toEqual([]);
  });

  it("a context diary entry with noted-at time: information, but no position", () => {
    // Given: the map has a noted-at time 13:05
    const input = createMarketWithMap();
    input.diaryEntries.find((diaryEntry) => diaryEntry.id === "karte")!.notedAtPlainDateTimeMs = getPlainDateTimeMsAt(
      13,
      5,
    );
    const timeline = resolveTimeline(input);
    // Then: the time is named, but the page is still placed only via the dated entry
    expect(timeline.diaryEntryPlacements.has("karte")).toBe(false);
    expect(toOptionalPlainTimeString(timeline.context[0]!.notedAtPlainDateTimeMs)).toBe("13:05:00");
    // The page is still placed only via the dated entry.
    expect(toOptionalPlainTimeString(timeline.placements.get("Tagebuch_S01.jpg")!.endPlainDateTimeMs)).toBe("10:12:00");
  });

  it("a scan page with only context does not lie on the timeline", () => {
    // Given: only the map is left on the page
    const input = createMarketWithMap();
    input.diaryEntries = input.diaryEntries.filter((diaryEntry) => diaryEntry.id !== "d1");
    // Then: the page is not on the timeline
    expect(resolveTimeline(input).placements.has("Tagebuch_S01.jpg")).toBe(false);
  });

  it("a scan page with context and an undated chronology diary entry stays “prüfen” as before", () => {
    // Given: map, dated and undated entry on the same page
    const input = createMarketWithMap();
    input.diaryEntries.push({
      ...input.diaryEntries.find((diaryEntry) => diaryEntry.id === "d1")!,
      id: "offen",
      notedAtPlainDateTimeMs: null,
    });
    const page = resolveTimeline(input).placements.get("Tagebuch_S01.jpg")!;
    // Then: the page stays “prüfen” (check) because of the undated entry
    expect(page.status).toBe("check");
    expect(page.notes).toEqual(["1 Eintrag ohne Uhrzeit"]);
  });

  it("order: desired position, then diary before photos; text without scan last", () => {
    // Given: two photos (one with desired position 1), the map and a text without scan as context
    const input = createMarketWithMap();
    const photoA = input.sources.find((source) => source.id === "IMG_0231.jpg")!;
    const photoB = input.sources.find((source) => source.id === "IMG_0232.jpg")!;
    photoA.role = "context";
    photoB.role = "context";
    photoB.contextOrder = 1;
    input.diaryEntries.push({
      id: "text",
      sessionId: "s1",
      frames: [],
      notedAtPlainDateTimeMs: null,
      lookbackMs: null,
      diaryEntryMode: "full",
      shortText: "",
      fullText: "Zwischenstand",
      ...CONTEXT_DEFAULTS,
      role: "context",
    });
    // When: Feldspur computes the timeline
    const timeline = resolveTimeline(input);
    // Then: first the desired position, then diary, then photos, text last
    expect(timeline.context.map((contextItem) => [contextItem.contextPosition, contextItem.key])).toEqual([
      [1, "source:IMG_0232.jpg"],
      [2, "entry:karte"],
      [3, "source:IMG_0231.jpg"],
      [4, "entry:text"],
    ]);
  });

  it("order by location counts short labels as numbers: a photo F-100 after F-99", () => {
    // Given: two photos as context, called F-100 and F-99
    const input = createTestMarket();
    const photoA = input.sources.find((source) => source.id === "IMG_0231.jpg")!;
    const photoB = input.sources.find((source) => source.id === "IMG_0232.jpg")!;
    Object.assign(photoA, { role: "context", label: "F-100" });
    Object.assign(photoB, { role: "context", label: "F-99" });
    // When: Feldspur computes the timeline
    const timeline = resolveTimeline(input);
    // Then: F-99 comes first
    expect(timeline.context.map((contextItem) => contextItem.key)).toEqual([
      "source:IMG_0232.jpg",
      "source:IMG_0231.jpg",
    ]);
  });

  it("references: only from dated diary entries, by noted-at time", () => {
    // Given: two dated entries refer to the map, one twice
    const input = createMarketWithMap();
    input.diaryEntries.find((diaryEntry) => diaryEntry.id === "d2")!.contextRefs = ["entry:karte"];
    input.diaryEntries.find((diaryEntry) => diaryEntry.id === "d1")!.contextRefs = ["entry:karte", "entry:karte"];
    const timeline = resolveTimeline(input);
    // Then: the map names both once, by noted-at time
    expect(timeline.context[0]!.mentionedBy.map((mention) => mention.diaryEntryId)).toEqual(["d1", "d2"]);
  });

  it("an additional image of a context source does not appear on its own", () => {
    // Given: a context photo with a back side as an additional image
    const input = createTestMarket();
    const photo = input.sources.find((source) => source.id === "IMG_0231.jpg")!;
    photo.role = "context";
    input.sources.push({ ...photo, id: "rueckseite", label: "F-009", role: "timeline", mainImageId: "IMG_0231.jpg" });
    const timeline = resolveTimeline(input);
    // Then: only the photo is listed in the context, the back side nowhere on its own
    expect(timeline.placements.has("rueckseite")).toBe(false);
    expect(timeline.context.map((contextItem) => contextItem.key)).toEqual(["source:IMG_0231.jpg"]);
  });

  it("other photos of the same device lie unchanged", () => {
    const before = resolveTimeline(createTestMarket()).placements.get("IMG_0232.jpg")!.startPlainDateTimeMs;
    // When: a photo from the phone becomes context
    const input = createTestMarket();
    input.sources.find((source) => source.id === "IMG_0231.jpg")!.role = "context";
    // Then: the other photo is placed as before
    expect(resolveTimeline(input).placements.get("IMG_0232.jpg")!.startPlainDateTimeMs).toBe(before);
  });

  it("without context everything stays as before", () => {
    expect(resolveTimeline(createTestMarket()).context).toEqual([]);
  });
});

function toOptionalPlainTimeString(ms: number | null | undefined) {
  return ms == null ? ms : toPlainTimeString(ms);
}

/** Test market with a map (context entry) on page T-01 next to the dated entry d1. */
function createMarketWithMap() {
  const input = createTestMarket();
  input.diaryEntries.push({
    id: "karte",
    sessionId: "s1",
    frames: [{ sourceId: "Tagebuch_S01.jpg", scanPageIndex: 0, x: 0, y: 0, width: 1, height: 0.4 }],
    notedAtPlainDateTimeMs: null,
    lookbackMs: null,
    diaryEntryMode: "short",
    shortText: "Standplan",
    fullText: "",
    ...CONTEXT_DEFAULTS,
    role: "context",
    title: "Karte 2: Standplan",
  });
  return input;
}
