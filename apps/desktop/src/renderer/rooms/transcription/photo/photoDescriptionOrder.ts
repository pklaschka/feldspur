/**
 * The photos of the room “Transkription” in the order of the list and of “Nächstes Foto”, and what each is called in
 * it. Pure, tested in `apps/desktop/test/room-transcription-photo-order.test.ts`.
 */
import type { SessionView, SourceView } from "../../../../shared/api.ts";

/** Whether an image has a description in words. */
export const hasImageDescription = (image: Pick<SourceView, "imageDescription">) => image.imageDescription !== "";

/**
 * The photos the room lists, by the time they were taken, those without a time last. Further images of a photo are no
 * photos of their own, and a photo kept as context stands under “Kontext”.
 */
export function getPhotos(sessionView: Pick<SessionView, "sources" | "context">): SourceView[] {
  const contextSourceIds = new Set(sessionView.context.map((context) => context.sourceId));
  return sessionView.sources
    .filter((source) => source.kind === "photo" && source.partOf === null && !contextSourceIds.has(source.id))
    .toSorted(
      (a, b) =>
        (a.startPlainDateTimeMs ?? Number.POSITIVE_INFINITY) - (b.startPlainDateTimeMs ?? Number.POSITIVE_INFINITY) ||
        a.label.localeCompare(b.label, undefined, { numeric: true }),
    );
}

/**
 * A photo with its further images, itself first: a stack (= „Stapel“) of images that show the same. The stack has one
 * description, that of the photo on top.
 */
export const getPhotoImages = (sessionView: Pick<SessionView, "sources">, photo: SourceView): SourceView[] => [
  photo,
  ...sessionView.sources.filter((source) => source.partOf === photo.id),
];

/** Where an image stands: its photo among the photos, and itself among the images of that photo. */
export interface PhotoImagePlace {
  photo: SourceView;
  image: SourceView;
  /** From 1. */
  photoNumber: number;
  photoCount: number;
  /** From 1; the first lies on top. */
  imageNumber: number;
  imageCount: number;
}

/** The place of an image one can describe on the photo sheet; `undefined` for any other file. */
export function findPhotoImagePlace(
  sessionView: Pick<SessionView, "sources" | "context">,
  imageId: string,
): PhotoImagePlace | undefined {
  const photos = getPhotos(sessionView);
  const image = sessionView.sources.find((source) => source.id === imageId);
  const photoIndex = photos.findIndex((photo) => photo.id === (image?.partOf ?? imageId));
  const photo = photos[photoIndex];
  if (!image || !photo) return undefined;
  const images = getPhotoImages(sessionView, photo);
  return {
    photo,
    image,
    photoNumber: photoIndex + 1,
    photoCount: photos.length,
    imageNumber: images.indexOf(image) + 1,
    imageCount: images.length,
  };
}

/** The photos around the open one, each `null` where there is none. */
export interface PhotoNeighbors {
  previousPhoto: SourceView | null;
  nextPhoto: SourceView | null;
  /** The first photo without a description after the open one; none after it: the first before it. */
  nextPhotoWithoutDescription: SourceView | null;
}

/** What stands before and after a photo in the order of describing. */
export function getPhotoNeighbors(photos: readonly SourceView[], photoId: string): PhotoNeighbors {
  const openIndex = photos.findIndex((photo) => photo.id === photoId);
  const photosFromOpen = [...photos.slice(openIndex + 1), ...photos.slice(0, Math.max(openIndex, 0))];
  return {
    previousPhoto: photos[openIndex - 1] ?? null,
    nextPhoto: photos[openIndex + 1] ?? null,
    nextPhotoWithoutDescription: photosFromOpen.find((photo) => !hasImageDescription(photo)) ?? null,
  };
}
