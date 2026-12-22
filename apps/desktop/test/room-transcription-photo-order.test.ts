/** Room “Transkription”, the order in which photos and their further images are described. */
import { describe, expect, it } from "vite-plus/test";
import {
  DESCRIBED_PHOTO_ID,
  FURTHER_IMAGE_IDS,
  PHOTO_VIEW,
  UNDESCRIBED_PHOTO_ID,
  VIEW_WITH_FURTHER_IMAGES,
} from "../src/renderer/gallery/transcription-photo-fixture.ts";
import {
  getPhotoImageNeighbors,
  getPhotoImagePlaces,
} from "../src/renderer/rooms/transcription/photo/photoDescriptionOrder.ts";

describe("order of describing photos", () => {
  it("goes through the further images of a photo before the next photo", () => {
    const places = getPhotoImagePlaces(VIEW_WITH_FURTHER_IMAGES);
    const photoIndex = places.findIndex((place) => place.image.id === UNDESCRIBED_PHOTO_ID);
    expect(places.slice(photoIndex, photoIndex + 3).map((place) => place.image.id)).toEqual([
      UNDESCRIBED_PHOTO_ID,
      ...FURTHER_IMAGE_IDS,
    ]);
    expect(places[photoIndex + 1]).toMatchObject({ photoCount: 14, imageNumber: 2, imageCount: 3 });
    expect(places[photoIndex + 3]!.photoNumber).toBe(places[photoIndex]!.photoNumber + 1);
  });

  it("ends at the first and the last photo", () => {
    const places = getPhotoImagePlaces(PHOTO_VIEW);
    expect(getPhotoImageNeighbors(places, places[0]!.image.id).previousPlace).toBeNull();
    expect(getPhotoImageNeighbors(places, places.at(-1)!.image.id).nextPlace).toBeNull();
  });

  it("finds the next one without a description, from the end back at the start", () => {
    const places = getPhotoImagePlaces(PHOTO_VIEW);
    const afterDescribed = getPhotoImageNeighbors(places, DESCRIBED_PHOTO_ID).nextPlaceWithoutDescription;
    expect(afterDescribed!.image.id).toBe(UNDESCRIBED_PHOTO_ID);
    const firstWithoutDescription = places.find((place) => place.image.imageDescription === "")!;
    expect(getPhotoImageNeighbors(places, places.at(-1)!.image.id).nextPlaceWithoutDescription).toBe(
      firstWithoutDescription,
    );
  });
});
