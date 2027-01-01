/**
 * What can be done with one file of the session, worked out from the session's view: which files it can hang on and
 * what several chosen files can become together. Pure functions; the menu (`FileMenu.tsx`) and the dialogs
 * (`FileDialogs.tsx`) only show what these return. What the room “Zeitachse” asks of a file as well (may it leave the
 * chronology, does it take a time by hand) lives in `renderer/model`.
 */
import type { SourceKind } from "@feldspur/core";
import type { SessionView, SourceView } from "../../../../shared/api/index.ts";
import { hasLightboxPicture, isRecording } from "../../../model/index.ts";
import type { FileDialogRequest } from "./fileDialogRequest.ts";

/** The keys of the two dialogs that open a file in the lightbox: its picture, or a video with its playback. */
// union: picks two of the dialog keys of `FileDialogRequest`
type LightboxDialogKey = Extract<FileDialogRequest["kind"], "pictureLightboxDialog" | "videoLightboxDialog">;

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

/**
 * Whether a file's name can show a larger preview: a photo or an image scan the browser can draw, whose original is
 * there. A PDF scan would need its page drawn first and a video a frame; the scan has “Groß ansehen” in its menu, both
 * have it on the timeline.
 */
export function canShowPicturePreview(source: SourceView) {
  return (
    source.previewable &&
    !source.isPDF &&
    (source.sourceKind === "photo" || source.sourceKind === "diary") &&
    canReadOriginal(source)
  );
}

/** Whether a file is an image: a photo or a scanned diary page. Only images join to pages. */
export function isImage(source: SourceView) {
  return Object.hasOwn(IMAGE_KIND_SWITCHES, source.sourceKind);
}

/**
 * The key of the dialog that opens a file in the lightbox (“Groß ansehen”): that of its picture, or that of a video with its
 * playback.
 *
 * @returns `null` for a file with neither, such as a sound recording.
 */
export function findLightboxDialogKey(source: SourceView): LightboxDialogKey | null {
  if (hasLightboxPicture(source)) return "pictureLightboxDialog";
  return source.sourceKind === "video" ? "videoLightboxDialog" : null;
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
 * The chosen files as a stack of photos that show the same, the one to go on top first: the earliest one that is not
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

/** The files with the given ids, in the order of the ids; an id without a file is left out. */
export function getSourcesByIds(sources: readonly SourceView[], sourceIds: readonly string[]): SourceView[] {
  const sourceById = new Map(sources.map((source) => [source.id, source]));
  return sourceIds.flatMap((sourceId) => sourceById.get(sourceId) ?? []);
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

/** The ids from `fromId` to `toId` in `order`, both included; only `toId` if either is not in it. */
export function getIdsInRange(order: readonly string[], fromId: string | null, toId: string): readonly string[] {
  const [from, to] = [order.indexOf(fromId ?? toId), order.indexOf(toId)];
  if (from < 0 || to < 0) return [toId];
  return order.slice(Math.min(from, to), Math.max(from, to) + 1);
}

/** Whether the original can be read right now, so that its picture can be shown. */
function canReadOriginal({ file }: SourceView) {
  return file !== "missing" && file !== "unreadable";
}
