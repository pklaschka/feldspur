/** Stacks of photos that show the same (`apps/desktop/src/main/diary/page-images.ts`): one time and one description. */
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { ProjectStore } from "@feldspur/core";
import { setMainImage, setPhotoStackMainImage, stackPhotos } from "../../../src/main/diary/page-images.ts";
import { removeSource, removeSources } from "../../../src/main/material/sources.ts";
import { getSessionView } from "../../../src/main/view/view.ts";

const FIRST_PLAIN_DATE_TIME_MS = Date.UTC(2026, 8, 14, 10, 0);

let store: ProjectStore;
let sessionId: string;
beforeEach(() => {
  store = ProjectStore.open(":memory:");
  sessionId = store.addSession({ title: "Testmarkt", date: "2026-09-14", place: "", extra: {} }).id;
});
afterEach(() => store.close());

describe("photo stacks", () => {
  it("joins the descriptions on top, each once, and gives the time of the one on top", () => {
    const photoIds = addPhotos("Der Zaun", "Der Zaun", "", "Mit Kind");
    stackPhotos(store, photoIds);
    expect(getDescriptions(photoIds)).toEqual(["Der Zaun\n\nMit Kind", "", "", ""]);
    expect(photoIds.map(getStartPlainDateTimeMs)).toEqual(photoIds.map(() => FIRST_PLAIN_DATE_TIME_MS));
  });

  it("gives an image taken out its own time back and leaves the description with the stack", () => {
    const photoIds = addPhotos("Der Zaun", "Mit Kind");
    stackPhotos(store, photoIds);
    setMainImage(store, photoIds[1]!, null);
    expect(getDescriptions(photoIds)).toEqual(["Der Zaun\n\nMit Kind", ""]);
    expect(getStartPlainDateTimeMs(photoIds[1]!)).toBe(FIRST_PLAIN_DATE_TIME_MS + 60_000);
  });

  it("brings the images of a stack along when it is stacked itself", () => {
    const [first, second, third] = addPhotos("", "Der Zaun", "") as [string, string, string];
    stackPhotos(store, [second, third]);
    setMainImage(store, second, first);
    expect([second, third].map((photoId) => store.getSource(photoId).mainImageId)).toEqual([first, first]);
    expect(store.getSource(first).imageDescription).toBe("Der Zaun");
  });

  it("puts another image on top, which takes over the description and gives the stack its time", () => {
    const [first, second, third] = addPhotos("Der Zaun", "", "") as [string, string, string];
    stackPhotos(store, [first, second, third]);
    setPhotoStackMainImage(store, second);
    expect([first, second, third].map((photoId) => store.getSource(photoId).mainImageId)).toEqual([
      second,
      null,
      second,
    ]);
    expect(getDescriptions([first, second, third])).toEqual(["", "Der Zaun", ""]);
    expect(getStartPlainDateTimeMs(first)).toBe(FIRST_PLAIN_DATE_TIME_MS + 60_000);
  });

  it("keeps an image on top whose time someone entered", () => {
    const [first, second] = addPhotos("", "") as [string, string];
    stackPhotos(store, [first, second]);
    store.addEvidence({
      sourceId: first,
      evidenceKind: "manual",
      clock: "reference",
      uncertaintyMs: 0,
      detail: "",
      plainDateTimeMs: FIRST_PLAIN_DATE_TIME_MS,
    });
    expect(() => setPhotoStackMainImage(store, second)).toThrow("main/page-images.mainImageHasOwnTime");
    expect(store.getSource(second).mainImageId).toBe(first);
  });

  it("stays together with its description when the image on top is taken out of the session", () => {
    const [first, second, third] = addPhotos("Der Zaun", "", "") as [string, string, string];
    stackPhotos(store, [first, second, third]);
    removeSource(store, first);
    expect([second, third].map((photoId) => store.getSource(photoId).mainImageId)).toEqual([null, second]);
    expect(getDescriptions([second, third])).toEqual(["Der Zaun", ""]);
    removeSources(store, [second, third]);
    expect(store.listSources(sessionId)).toEqual([]);
  });

  it("stacks nothing but photos", () => {
    const [photoId] = addPhotos("") as [string];
    const page = store.addSource({
      sessionId,
      deviceId: null,
      sourceKind: "diary",
      fileName: "S01.jpg",
      originalPath: "/x/page",
      sizeBytes: 1,
      sha256: "f".repeat(64),
      durationMs: null,
    });
    expect(() => stackPhotos(store, [photoId, page.id])).toThrow("main/page-images.onlyPhotosStack");
  });
});

/** Photos of one camera, taken a minute apart, each with its description. */
function addPhotos(...imageDescriptions: string[]): string[] {
  const device = store.addDevice({ sessionId, label: "Kamera", isReference: true, offsetBasis: "reference" });
  return imageDescriptions.map((imageDescription, photoIndex) => {
    const photo = store.addSource({
      sessionId,
      deviceId: device.id,
      sourceKind: "photo",
      fileName: `IMG_${photoIndex + 1}.jpg`,
      originalPath: `/x/${photoIndex}`,
      sizeBytes: 1,
      sha256: (photoIndex + 1).toString(16).padStart(64, "0"),
      durationMs: null,
    });
    store.updateSource(photo.id, { imageDescription });
    store.addEvidence({
      sourceId: photo.id,
      evidenceKind: "metadata",
      clock: "device",
      uncertaintyMs: 1000,
      detail: "Metadaten",
      plainDateTimeMs: FIRST_PLAIN_DATE_TIME_MS + photoIndex * 60_000,
    });
    return photo.id;
  });
}

function getDescriptions(photoIds: readonly string[]) {
  return photoIds.map((photoId) => store.getSource(photoId).imageDescription);
}
function getStartPlainDateTimeMs(photoId: string) {
  return getSessionView(store, sessionId).sources.find((source) => source.id === photoId)!.startPlainDateTimeMs;
}
