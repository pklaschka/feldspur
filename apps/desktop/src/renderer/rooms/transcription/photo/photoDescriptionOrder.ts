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

/** A photo with its further images, itself first. */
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
  /** From 1. */
  imageNumber: number;
  imageCount: number;
}

/** Every image one can describe on the photo sheet, photo after photo, each photo with its further images. */
export function getPhotoImagePlaces(sessionView: Pick<SessionView, "sources" | "context">): PhotoImagePlace[] {
  const photos = getPhotos(sessionView);
  return photos.flatMap((photo, photoIndex) => {
    const images = getPhotoImages(sessionView, photo);
    return images.map((image, imageIndex) => ({
      photo,
      image,
      photoNumber: photoIndex + 1,
      photoCount: photos.length,
      imageNumber: imageIndex + 1,
      imageCount: images.length,
    }));
  });
}

/** The places around the open image, each `null` where there is none. */
export interface PhotoImageNeighbors {
  previousPlace: PhotoImagePlace | null;
  nextPlace: PhotoImagePlace | null;
  /** The first image without a description after the open one; none after it: the first before it. */
  nextPlaceWithoutDescription: PhotoImagePlace | null;
}

/** What stands before and after an image in the order of describing. */
export function getPhotoImageNeighbors(places: readonly PhotoImagePlace[], imageId: string): PhotoImageNeighbors {
  const openIndex = places.findIndex((place) => place.image.id === imageId);
  const placesFromOpen = [...places.slice(openIndex + 1), ...places.slice(0, Math.max(openIndex, 0))];
  return {
    previousPlace: places[openIndex - 1] ?? null,
    nextPlace: places[openIndex + 1] ?? null,
    nextPlaceWithoutDescription: placesFromOpen.find((place) => !hasImageDescription(place.image)) ?? null,
  };
}
