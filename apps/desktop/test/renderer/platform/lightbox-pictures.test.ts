/**
 * Which pictures belong together when one of them is in the lightbox
 * (`apps/desktop/src/renderer/session/scan/lightboxPictures.ts`).
 */
import { describe, expect, it } from "vite-plus/test";
import { VIEW_WITH_PHOTO_STACK } from "../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { DIARY_VIEW, PDF_SCAN_ID } from "../../../src/renderer/gallery/fixtures/timeline-diary-fixture.ts";
import {
  arePagesOfOnePDF,
  getImageDescriptionOfLightboxPictures,
  getLightboxPictures,
  getPictureThumbnailPagerRange,
} from "../../../src/renderer/session/scan/lightboxPictures.ts";
import type { SessionView } from "../../../src/shared/api/index.ts";

describe("the pictures in the lightbox one after the other", () => {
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

describe("the description below pictures in the lightbox", () => {
  it("is that of the photo on top of the stack, whichever photo of the stack was opened", () => {
    // Given: stacking keeps one description, at the photo on top
    const sources = VIEW_WITH_PHOTO_STACK.sources.map((source) =>
      source.id === "f2" ? { ...source, imageDescription: "Der Zaun am Gehege" } : source,
    );
    const sessionView = { ...VIEW_WITH_PHOTO_STACK, sources };
    const furtherPhoto = sources.find((source) => source.id === "f3")!;
    expect(furtherPhoto.imageDescription).toBe("");

    // Then
    expect(getImageDescriptionOfLightboxPictures(getLightboxPictures(sessionView, furtherPhoto))).toBe(
      "Der Zaun am Gehege",
    );
  });

  it("is empty where nothing was written down", () => {
    expect(getImageDescriptionOfLightboxPictures([])).toBe("");
  });
});

describe("how the pictures in the lightbox are counted", () => {
  it("is as pages for the pages of one PDF scan, as pictures for everything else", () => {
    const getPictures = (sessionView: SessionView, sourceId: string) =>
      getLightboxPictures(
        sessionView,
        sessionView.sources.find((candidate) => candidate.id === sourceId)!,
      );
    expect(arePagesOfOnePDF(getPictures(DIARY_VIEW, PDF_SCAN_ID))).toBe(true);
    expect(arePagesOfOnePDF(getPictures(VIEW_WITH_PHOTO_STACK, "f2"))).toBe(false);
    expect(arePagesOfOnePDF([])).toBe(false);
  });
});

describe("the pictures in the thumbnail pager", () => {
  it.each`
    shownPictureIndex | pictureCount | firstPictureIndex | lastPictureIndex
    ${0}              | ${1}         | ${0}              | ${0}
    ${1}              | ${3}         | ${0}              | ${2}
    ${10}             | ${11}        | ${0}              | ${10}
    ${16}             | ${40}        | ${11}             | ${21}
    ${0}              | ${40}        | ${0}              | ${10}
    ${2}              | ${40}        | ${0}              | ${10}
    ${39}             | ${40}        | ${29}             | ${39}
  `(
    "are $firstPictureIndex to $lastPictureIndex for picture $shownPictureIndex of $pictureCount",
    ({ shownPictureIndex, pictureCount, firstPictureIndex, lastPictureIndex }) => {
      expect(getPictureThumbnailPagerRange(shownPictureIndex, pictureCount)).toEqual({
        firstPictureIndex,
        lastPictureIndex,
      });
    },
  );
});

/** The pictures of a file as “file#page”. */
function getPictureKeys(sessionView: SessionView, sourceId: string): string[] {
  const source = sessionView.sources.find((candidate) => candidate.id === sourceId)!;
  return getLightboxPictures(sessionView, source).map(
    (lightboxPicture) => `${lightboxPicture.source.id}#${lightboxPicture.scanPage.scanPageIndex}`,
  );
}
