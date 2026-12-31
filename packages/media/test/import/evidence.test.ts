/**
 * Collect step, pure part: reading timestamps and forming time evidence from metadata
 * (`packages/media/src/import/evidence.ts`), source kind and file name family (`packages/media/src/import/classify.ts`).
 */
import { formatPlainDateTimeMs } from "@feldspur/core";
import { describe, expect, it } from "vite-plus/test";
import { classify, getFilenameFamily } from "../../src/import/classify.ts";
import { getEvidenceFromExif, getEvidenceFromMediaTags, parseStamp } from "../../src/import/evidence.ts";
import type { MediaProbe } from "../../src/import/probe.ts";

describe("Reading timestamps", () => {
  it("takes “Z” as local time as written and remembers UTC", () => {
    const stamp = parseStamp("2026-09-14T10:18:47.000000Z")!;
    expect(formatPlainDateTimeMs(stamp.plainDateTimeMs)).toBe("2026-09-14T10:18:47");
    expect(stamp.epochMs).toBe(stamp.plainDateTimeMs);
  });
  it("understands zones and EXIF colons", () => {
    const stamp = parseStamp("2026-09-14T10:15:00+0200")!;
    expect(formatPlainDateTimeMs(stamp.plainDateTimeMs)).toBe("2026-09-14T10:15:00");
    expect(new Date(stamp.epochMs!).toISOString()).toBe("2026-09-14T08:15:00.000Z");
    expect(formatPlainDateTimeMs(parseStamp("2026:09:14 10:12:34")!.plainDateTimeMs)).toBe("2026-09-14T10:12:34");
  });
  it.each`
    stamp                     | reason
    ${"1970-01-01T00:00:00Z"} | ${"Unix epoch"}
    ${"1904-01-01T00:00:00Z"} | ${"QuickTime epoch"}
    ${"unbekannt"}            | ${"no date"}
  `("rejects $stamp ($reason)", ({ stamp }) => {
    expect(parseStamp(stamp)).toBeNull();
  });
});

describe("Evidence from metadata", () => {
  it("the Apple recording date takes precedence over creation_time", () => {
    const evidence = getEvidenceFromMediaTags(
      probe({
        "com.apple.quicktime.creationdate": "2026-09-14T10:15:00+0200",
        creation_time: "2026-09-14T08:15:01.000000Z",
      }),
    );
    expect(evidence).toHaveLength(1);
    expect(evidence[0]!.detail).toBe("Metadaten (Aufnahmebeginn, Apple)");
    expect(formatPlainDateTimeMs(evidence[0]!.plainDateTimeMs)).toBe("2026-09-14T10:15:00");
  });
  it("EXIF with fractions of a second yields a time accurate to 50 ms", () => {
    const evidence = getEvidenceFromExif({ dateTimeOriginal: "2026:09:14 10:12:34", subSec: "25" });
    expect(formatPlainDateTimeMs(evidence[0]!.plainDateTimeMs)).toBe("2026-09-14T10:12:34.250");
    expect(evidence[0]!.uncertaintyMs).toBe(50);
  });
});

describe("Source kind and device family", () => {
  it.each`
    file                      | sourceKind
    ${"C0012.MP4"}            | ${"video"}
    ${"ZOOM0004.WAV"}         | ${"audio"}
    ${"IMG_0231.jpg"}         | ${"photo"}
    ${"Tagebuch_S01.jpg"}     | ${"diary"}
    ${"Feldnotizen S. 3.pdf"} | ${"diary"}
    ${"track.gpx"}            | ${"gps"}
    ${"notizen.md"}           | ${"note"}
    ${"readme.xyz"}           | ${"other"}
  `("$file counts as $sourceKind", ({ file, sourceKind }) => {
    expect(classify(file)).toBe(sourceKind);
  });

  it("a photo with camera EXIF is never a diary page", () => {
    expect(classify("Scan_0001.jpg", { hasCameraExif: true })).toBe("photo");
  });

  it("the device family replaces digits in the name, but not in the extension", () => {
    expect(getFilenameFamily("/a/C0012.MP4")).toBe("C####.mp4");
    expect(getFilenameFamily("ZOOM0004.m4a")).toBe("ZOOM####.m4a");
  });

  it.each`
    copyName                       | originalName
    ${"C0012 2.MP4"}               | ${"C0012.MP4"}
    ${"C0012 (1).MP4"}             | ${"C0012.MP4"}
    ${"C0012 Kopie.MP4"}           | ${"C0012.MP4"}
    ${"C0012 Kopie 2.MP4"}         | ${"C0012.MP4"}
    ${"C0012 copy.MP4"}            | ${"C0012.MP4"}
    ${"C0012 - Kopie (2).MP4"}     | ${"C0012.MP4"}
    ${"P1012 2.jpg"}               | ${"P1012.jpg"}
    ${"Tag 1 Interview (2).m4a"}   | ${"Tag 1 Interview.m4a"}
    ${"Tag 1 Interview Kopie.m4a"} | ${"Tag 1 Interview.m4a"}
    ${"2026-09-14 10.40 2.m4a"}    | ${"2026-09-14 10.40.m4a"}
  `("$copyName belongs to the device of $originalName", ({ copyName, originalName }) => {
    expect(getFilenameFamily(copyName)).toBe(getFilenameFamily(originalName));
  });

  it.each`
    fileName                       | family
    ${"Interview 2.m4a"}           | ${"Interview #.m4a"}
    ${"Tag 1 Interview 2.m4a"}     | ${"Tag # Interview #.m4a"}
    ${"2026-09-14 Gespräch 3.m4a"} | ${"####-##-## Gespräch #.m4a"}
  `("keeps the number that is part of the name in $fileName", ({ fileName, family }) => {
    expect(getFilenameFamily(fileName)).toBe(family);
  });
});

function probe(tags: Record<string, string>): MediaProbe {
  return {
    durationMs: 1000,
    hasAudio: true,
    hasVideo: true,
    tags,
    formatName: "mov",
  };
}
