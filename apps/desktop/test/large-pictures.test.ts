/**
 * Which pictures belong together when one of them is shown large
 * (`apps/desktop/src/renderer/session/scan/largePictures.ts`).
 */
import { describe, expect, it } from "vite-plus/test";
import { VIEW_WITH_PHOTO_STACK } from "../src/renderer/gallery/fixtures.ts";
import { DIARY_VIEW, PDF_SCAN_ID } from "../src/renderer/gallery/timeline-diary-fixture.ts";
import { getLargePictures } from "../src/renderer/session/scan/largePictures.ts";
import type { SessionView } from "../src/shared/api.ts";

describe("the pictures shown large one after the other", () => {
  it("are the photos of a stack, the one on top first, whichever of them was opened", () => {
    expect(getPictureKeys(VIEW_WITH_PHOTO_STACK, "f2")).toEqual(["f2#0", "f3#0"]);
    expect(getPictureKeys(VIEW_WITH_PHOTO_STACK, "f3")).toEqual(["f2#0", "f3#0"]);
  });

  it("are the pages of a PDF scan", () => {
    const pageCount = DIARY_VIEW.scanPages.filter((scanPage) => scanPage.sourceId === PDF_SCAN_ID).length;
    expect(pageCount).toBeGreaterThan(1);
    expect(getPictureKeys(DIARY_VIEW, PDF_SCAN_ID)).toHaveLength(pageCount);
  });

  it("are the scan of a diary page and its further images", () => {
    // Given: the example files of the gallery have no pictures of their own
    const sources = VIEW_WITH_PHOTO_STACK.sources.map((source) => ({ ...source, previewable: true }));
    expect(getPictureKeys({ ...VIEW_WITH_PHOTO_STACK, sources }, "t1b")).toEqual(["t1#0", "t1b#0"]);
  });

  it("are none for a recording", () => {
    expect(getPictureKeys(VIEW_WITH_PHOTO_STACK, "v1")).toEqual([]);
  });
});

/** The pictures of a file as “file#page”. */
function getPictureKeys(sessionView: SessionView, sourceId: string): string[] {
  const source = sessionView.sources.find((candidate) => candidate.id === sourceId)!;
  return getLargePictures(sessionView, source).map(
    (largePicture) => `${largePicture.source.id}#${largePicture.scanPage.scanPageIndex}`,
  );
}
