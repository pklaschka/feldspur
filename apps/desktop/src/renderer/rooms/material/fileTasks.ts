/**
 * What can be done with one file of the session, worked out from the session's view: which files it can hang on and
 * what several chosen files can become together. Pure functions; the menu (`FileMenu.tsx`) and the dialogs
 * (`FileDialogs.tsx`) only show what these return. What the room “Zeitachse” asks of a file as well (may it leave the
 * chronology, does it take a time by hand) lives in `files`.
 */
import type { SourceKind } from "@feldspur/core";
import type { SessionView, SourceView } from "../../../shared/api.ts";
import { isRecording } from "../../files/index.ts";
import { hasLargePicture } from "../../session/index.ts";
import type { FileDialogRequest } from "./store.ts";

/**
 * The kinds of images, each with the kind several chosen images can be switched to together (`getKindToSwitchAllTo`).
 */
const IMAGE_KIND_SWITCHES = {
  /** A photo becomes a scanned diary page. */
  photo: "diary",
  /** A scanned diary page becomes a photo. */
  diary: "photo",
} as const satisfies Record<string, SourceKind>;

/** A kind of image: a photo or a scanned diary page. */
type ImageKind = keyof typeof IMAGE_KIND_SWITCHES;

/** Whether a file is an image: a photo or a scanned diary page. Only images join to pages. */
export function isImage(source: SourceView) {
  return Object.hasOwn(IMAGE_KIND_SWITCHES, source.sourceKind);
}

/** Whether the original can be read right now, so that its picture can be shown. */
export function canReadOriginal({ file }: SourceView) {
  return file !== "missing" && file !== "unreadable";
}

/**
 * Which dialog shows a file large (“Groß ansehen”): that of its picture, or that of a video with its playback.
 *
 * @returns `null` for a file with neither, such as a sound recording.
 */
export function getLargeViewDialogKind(source: SourceView): FileDialogRequest["kind"] | null {
  if (hasLargePicture(source)) return "largePictureDialog";
  return source.sourceKind === "video" ? "largeVideoDialog" : null;
}

/**
 * The dialog that shows the chosen file large (key F).
 *
 * @returns `null` unless exactly one file is chosen that has a large view and whose original can be read.
 */
export function getLargeViewDialogOfChosenFile(chosenFiles: readonly SourceView[]): FileDialogRequest | null {
  const [chosenFile] = chosenFiles;
  if (!chosenFile || chosenFiles.length > 1 || !canReadOriginal(chosenFile)) return null;
  const largeViewDialogKind = getLargeViewDialogKind(chosenFile);
  return largeViewDialogKind && { kind: largeViewDialogKind, sourceIds: [chosenFile.id] };
}

/** The pages an image can be a further image of: other diary pages that are not themselves a further image. */
export function getPages(source: SourceView, sessionView: SessionView): SourceView[] {
  return sessionView.sources.filter(
    (other) => other.id !== source.id && other.sourceKind === "diary" && !other.mainImageId,
  );
}

/** The photos a photo can be stacked onto: all others that are not themselves a further image of a stack. */
export function getPhotosToStackOnto(source: SourceView, sessionView: SessionView): SourceView[] {
  return sessionView.sources.filter(
    (other) => other.id !== source.id && other.sourceKind === "photo" && !other.mainImageId,
  );
}

/**
 * The chosen files as a stack of photos that show the same, the one to lie on top first: the earliest one that is not
 * below another already (without a time: the first in the list). `null` unless at least two photos and nothing else are
 * chosen, or when they are one stack already.
 */
export function getChosenPhotoStack(sources: readonly SourceView[]): SourceView[] | null {
  if (sources.length < 2 || !sources.every((source) => source.sourceKind === "photo")) return null;
  const getStartOrLast = (source: SourceView) => source.startPlainDateTimeMs ?? Number.POSITIVE_INFINITY;
  const [mainImage] = sources
    .filter((source) => !source.mainImageId)
    .toSorted((a, b) => (getStartOrLast(a) < getStartOrLast(b) ? -1 : Number(getStartOrLast(a) > getStartOrLast(b))));
  const otherPhotos = sources.filter((source) => source !== mainImage);
  if (!mainImage || otherPhotos.every((source) => source.mainImageId === mainImage.id)) return null;
  return [mainImage, ...otherPhotos];
}

/**
 * The recordings a recording can continue: those of known length that nothing continues yet, the ones of the same
 * device first (a recorder splits its own files).
 */
export function getPredecessors(source: SourceView, sessionView: SessionView): SourceView[] {
  const continuedSourceIds = new Set(sessionView.sources.map((other) => other.continuesSourceId));
  return sessionView.sources
    .filter(
      (other) =>
        other.id !== source.id && isRecording(other) && other.durationMs !== null && !continuedSourceIds.has(other.id),
    )
    .toSorted((a, b) => Number(b.deviceId === source.deviceId) - Number(a.deviceId === source.deviceId));
}

/** The chosen files that are still in the session, in the order of the list. */
export function getChosenSources(sessionView: SessionView, chosenSourceIds: readonly string[]): SourceView[] {
  const chosenIdSet = new Set(chosenSourceIds);
  return sessionView.sources.filter((source) => chosenIdSet.has(source.id));
}

/**
 * The kind several chosen files can be switched to together: “diary” when all are photos, “photo” when all are diary
 * pages, null when they are mixed or not images. Further images of a page follow their page and do not count.
 */
export function getKindToSwitchAllTo(sources: readonly SourceView[]): ImageKind | null {
  const pageSources = sources.filter((source) => !source.mainImageId);
  const firstSourceKind = pageSources[0]?.sourceKind;
  if (!firstSourceKind || !Object.hasOwn(IMAGE_KIND_SWITCHES, firstSourceKind)) return null;
  if (!pageSources.every((source) => source.sourceKind === firstSourceKind)) return null;
  return IMAGE_KIND_SWITCHES[firstSourceKind as ImageKind];
}
