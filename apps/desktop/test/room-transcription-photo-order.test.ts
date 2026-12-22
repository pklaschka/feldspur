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
  findPhotoImagePlace,
  getPhotoNeighbors,
  getPhotos,
} from "../src/renderer/rooms/transcription/photo/photoDescriptionOrder.ts";

describe("order of describing photos", () => {
  it("counts a stack as one photo and leads on to the next photo", () => {
    const photos = getPhotos(VIEW_WITH_FURTHER_IMAGES);
    const stackIndex = photos.findIndex((photo) => photo.id === UNDESCRIBED_PHOTO_ID);
    expect(photos).toHaveLength(14);
    expect(findPhotoImagePlace(VIEW_WITH_FURTHER_IMAGES, FURTHER_IMAGE_IDS[1])).toMatchObject({
      photo: { id: UNDESCRIBED_PHOTO_ID },
      photoNumber: stackIndex + 1,
      photoCount: 14,
      imageNumber: 3,
      imageCount: 3,
    });
    expect(FURTHER_IMAGE_IDS).not.toContain(getPhotoNeighbors(photos, UNDESCRIBED_PHOTO_ID).nextPhoto!.id);
  });

  it("ends at the first and the last photo", () => {
    const photos = getPhotos(PHOTO_VIEW);
    expect(getPhotoNeighbors(photos, photos[0]!.id).previousPhoto).toBeNull();
    expect(getPhotoNeighbors(photos, photos.at(-1)!.id).nextPhoto).toBeNull();
  });

  it("finds the next one without a description, from the end back at the start", () => {
    const photos = getPhotos(PHOTO_VIEW);
    expect(getPhotoNeighbors(photos, DESCRIBED_PHOTO_ID).nextPhotoWithoutDescription!.id).toBe(UNDESCRIBED_PHOTO_ID);
    const firstWithoutDescription = photos.find((photo) => photo.imageDescription === "")!;
    expect(getPhotoNeighbors(photos, photos.at(-1)!.id).nextPhotoWithoutDescription).toBe(firstWithoutDescription);
  });
});
