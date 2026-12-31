/** Room “Transkription”, the order in which photo subjects are described. */
import { describe, expect, it } from "vite-plus/test";
import {
  DESCRIBED_PHOTO_ID,
  STACKED_PHOTO_IDS,
  PHOTO_VIEW,
  UNDESCRIBED_PHOTO_ID,
  VIEW_WITH_STACKED_PHOTOS,
} from "../../../../src/renderer/gallery/transcription/transcription-photo-fixture.ts";
import {
  findPhotoPlace,
  getPhotoSubjectNeighbours,
  getPhotoSubjects,
} from "../../../../src/renderer/rooms/transcription/photo/photoSubjectOrder.ts";

describe("order of describing photos", () => {
  it("counts a stack as one subject and leads on to the next one", () => {
    const photoSubjects = getPhotoSubjects(VIEW_WITH_STACKED_PHOTOS);
    const stackIndex = photoSubjects.findIndex((photoSubject) => photoSubject.id === UNDESCRIBED_PHOTO_ID);
    expect(photoSubjects).toHaveLength(14);
    expect(findPhotoPlace(VIEW_WITH_STACKED_PHOTOS, STACKED_PHOTO_IDS[1])).toMatchObject({
      photoSubject: { id: UNDESCRIBED_PHOTO_ID },
      photoSubjectNumber: stackIndex + 1,
      photoSubjectCount: 14,
      photoNumber: 3,
      photoCount: 3,
    });
    expect(STACKED_PHOTO_IDS).not.toContain(
      getPhotoSubjectNeighbours(photoSubjects, UNDESCRIBED_PHOTO_ID).nextPhotoSubject!.id,
    );
  });

  it("ends at the first and the last subject", () => {
    const photoSubjects = getPhotoSubjects(PHOTO_VIEW);
    expect(getPhotoSubjectNeighbours(photoSubjects, photoSubjects[0]!.id).previousPhotoSubject).toBeNull();
    expect(getPhotoSubjectNeighbours(photoSubjects, photoSubjects.at(-1)!.id).nextPhotoSubject).toBeNull();
  });

  it("finds the next one without a description, from the end back at the start", () => {
    const photoSubjects = getPhotoSubjects(PHOTO_VIEW);
    expect(getPhotoSubjectNeighbours(photoSubjects, DESCRIBED_PHOTO_ID).nextPhotoSubjectWithoutDescription!.id).toBe(
      UNDESCRIBED_PHOTO_ID,
    );
    const firstWithoutDescription = photoSubjects.find((photoSubject) => photoSubject.imageDescription === "")!;
    expect(getPhotoSubjectNeighbours(photoSubjects, photoSubjects.at(-1)!.id).nextPhotoSubjectWithoutDescription).toBe(
      firstWithoutDescription,
    );
  });
});
