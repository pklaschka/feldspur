/**
 * The photo subjects of the room “Transkription” in the order of the list and of “Nächstes Motiv”. A photo is one file;
 * a photo subject (= „Motiv“) is what counts once: a single photo, or a stack (= „Stapel“) of photos that show the
 * same. It is held by its photo on top, which has its time and its description. Pure, tested in
 * `apps/desktop/test/renderer/rooms/transcription/room-transcription-photo-order.test.ts`.
 */
import type { SessionView, SourceView } from "../../../../shared/api/index.ts";

/** The position of a photo: its subject among the photo subjects, and itself among the photos of that subject. */
export interface PhotoPlace {
  photoSubject: SourceView;
  photo: SourceView;
  /** From 1. */
  photoSubjectNumber: number;
  photoSubjectCount: number;
  /** From 1; the first is on top. */
  photoNumber: number;
  photoCount: number;
}

/** The photo subjects around the open one, each `null` where there is none. */
export interface PhotoSubjectNeighbours {
  previousPhotoSubject: SourceView | null;
  nextPhotoSubject: SourceView | null;
  /** The first one without a description after the open one; none after it: the first before it. */
  nextPhotoSubjectWithoutDescription: SourceView | null;
}

/** Whether an image has a description in words. */
export function hasImageDescription(photo: Pick<SourceView, "imageDescription">) {
  return photo.imageDescription !== "";
}

/**
 * The photo subjects the room lists, by the time they were taken, those without a time last. A photo below another one
 * in a stack is no subject of its own, and a photo kept as context is listed under “Kontext”.
 */
export function getPhotoSubjects(sessionView: Pick<SessionView, "sources" | "context">): SourceView[] {
  const contextSourceIds = new Set(sessionView.context.map((context) => context.sourceId));
  return sessionView.sources
    .filter(
      (source) => source.sourceKind === "photo" && source.mainImageId === null && !contextSourceIds.has(source.id),
    )
    .toSorted(
      (a, b) =>
        (a.startPlainDateTimeMs ?? Number.POSITIVE_INFINITY) - (b.startPlainDateTimeMs ?? Number.POSITIVE_INFINITY) ||
        a.label.localeCompare(b.label, undefined, { numeric: true }),
    );
}

/**
 * The photos of a subject, the one on top first; a single photo is the only one of its subject.
 */
export function getPhotosOfSubject(sessionView: Pick<SessionView, "sources">, photoSubject: SourceView): SourceView[] {
  return [photoSubject, ...sessionView.sources.filter((source) => source.mainImageId === photoSubject.id)];
}

/** The place of a photo one can describe on the photo subject sheet; `undefined` for any other file. */
export function findPhotoPlace(
  sessionView: Pick<SessionView, "sources" | "context">,
  photoId: string,
): PhotoPlace | undefined {
  const photoSubjects = getPhotoSubjects(sessionView);
  const photo = sessionView.sources.find((source) => source.id === photoId);
  const photoSubjectIndex = photoSubjects.findIndex(
    (photoSubject) => photoSubject.id === (photo?.mainImageId ?? photoId),
  );
  const photoSubject = photoSubjects[photoSubjectIndex];
  if (!photo || !photoSubject) return undefined;
  const photos = getPhotosOfSubject(sessionView, photoSubject);
  return {
    photoSubject,
    photo,
    photoSubjectNumber: photoSubjectIndex + 1,
    photoSubjectCount: photoSubjects.length,
    photoNumber: photos.indexOf(photo) + 1,
    photoCount: photos.length,
  };
}

/** What comes before and after a photo subject in the order of describing. */
export function getPhotoSubjectNeighbours(
  photoSubjects: readonly SourceView[],
  photoSubjectId: string,
): PhotoSubjectNeighbours {
  const openIndex = photoSubjects.findIndex((photoSubject) => photoSubject.id === photoSubjectId);
  const photoSubjectsFromOpen = [
    ...photoSubjects.slice(openIndex + 1),
    ...photoSubjects.slice(0, Math.max(openIndex, 0)),
  ];
  return {
    previousPhotoSubject: photoSubjects[openIndex - 1] ?? null,
    nextPhotoSubject: photoSubjects[openIndex + 1] ?? null,
    nextPhotoSubjectWithoutDescription:
      photoSubjectsFromOpen.find((photoSubject) => !hasImageDescription(photoSubject)) ?? null,
  };
}
