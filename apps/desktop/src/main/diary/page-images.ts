/**
 * Images as pages and stacks: treat an image as a diary page or as a photo, and join further images to a main image: to
 * a page of the diary, or to a photo that shows the same (a photo stack, “Stapel”, its main image lies on top). Joined
 * images share the time, the device and the description of their main image.
 *
 * Called from `ipc/sessions.ts` (channels `source:…`), operated via the menu on a file and the bar of chosen files in
 * the room “Material”, and on the photo subject sheet of the room “Transkription”. Collecting judges by file name and
 * camera EXIF, so photographed notebook pages often end up among the photos; this is where that is put right.
 */
import type { Device, EvidenceKind, ProjectStore, Source } from "@feldspur/core";
import { guessDevice, getEvidenceFromExif, getEvidenceFromFilename, type ImageExif } from "@feldspur/media";
import { defineErrors, type ErrorsOf, defineInputError, defineStateError } from "@feldspur/core/errors";
import { IMAGE_KINDS, type ImageKind } from "../../shared/api.ts";
import { changeWithDateFromMaterial } from "../time-evidence/material-date.ts";
import { getSessionOfSources } from "../material/sources.ts";

const E = defineErrors("main/page-images", {
  mainImageOfSelf: defineInputError(),
  imagesOtherSessions: defineStateError(),
  onlyImagesJoin: defineStateError(),
  onlyImagesSwitch: defineStateError(),
  kindFromMainImage: defineStateError(),
  hasDiaryEntries: defineStateError<{ label: string; count: number }>(),
  framedImageAsFurtherImage: defineStateError<{ label: string; count: number }>(),
  framedPhotoInStack: defineStateError<{ label: string; count: number }>(),
  onlyPhotosStack: defineStateError(),
  mainImageHasOwnTime: defineStateError<{ label: string }>(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type PageImagesErrors = ErrorsOf<typeof E>;

/** Kinds of time evidence a person gave a photo by hand or by a decision; it would not count within a stack. */
const OWN_TIME_EVIDENCE_KINDS: ReadonlySet<string> = new Set<EvidenceKind>(["spoken", "anchor", "manual", "checked"]);

/**
 * Give an image its main image: it becomes a further image of that page or photo, or stands for itself again (null). If
 * the image itself already has further images, they move along to the new main image. What was written about the images
 * joins the description of the main image and stays there when one is detached.
 *
 * An image with framed diary entries, on itself or on its further images, cannot be attached: the time axis shows only
 * the main image of a page, so the frames could no longer be seen or moved there.
 */
export function setMainImage(store: ProjectStore, sourceId: string, mainImageId: string | null): string {
  const source = store.getSource(sourceId);
  if (mainImageId === null) {
    store.updateSource(sourceId, { mainImageId: null });
    return source.sessionId;
  }
  if (mainImageId === sourceId) throw E.mainImageOfSelf();
  let mainImage = store.getSource(mainImageId);
  if (mainImage.mainImageId) mainImage = store.getSource(mainImage.mainImageId);
  if (mainImage.id === sourceId) throw E.mainImageOfSelf();
  if (mainImage.sessionId !== source.sessionId) throw E.imagesOtherSessions();
  if (!isImage(source) || !isImage(mainImage)) {
    throw E.onlyImagesJoin();
  }
  const furtherImages = store.listSources(source.sessionId).filter((candidate) => candidate.mainImageId === sourceId);
  const diaryEntryCount = countDiaryEntriesOnImages(
    store,
    source.sessionId,
    new Set([sourceId, ...furtherImages.map((furtherImage) => furtherImage.id)]),
  );
  if (diaryEntryCount) {
    const framed = { label: source.label, count: diaryEntryCount };
    throw source.sourceKind === "photo" && mainImage.sourceKind === "photo"
      ? E.framedPhotoInStack(framed)
      : E.framedImageAsFurtherImage(framed);
  }
  store.transaction(() => {
    store.updateSource(mainImage.id, {
      imageDescription: joinImageDescriptions([mainImage, source, ...furtherImages]),
    });
    for (const furtherImage of furtherImages) {
      store.updateSource(furtherImage.id, { mainImageId: mainImage.id, imageDescription: "" });
    }
    // If the kind changes (photo to diary page), the short label changes too: F-… becomes T-…
    const label =
      source.sourceKind === mainImage.sourceKind
        ? source.label
        : store.nextLabel(source.sessionId, mainImage.sourceKind);
    store.updateSource(sourceId, {
      mainImageId: mainImage.id,
      sourceKind: mainImage.sourceKind,
      deviceId: mainImage.deviceId,
      label,
      imageDescription: "",
    });
    if (source.deviceId && source.deviceId !== mainImage.deviceId) store.deleteDeviceIfEmpty(source.deviceId);
  });
  return source.sessionId;
}

/**
 * Stack photos that show the same: the first lies on top, the others become its further images (`setMainImage`).
 *
 * @returns The session id.
 */
export function stackPhotos(store: ProjectStore, sourceIdsTopFirst: readonly string[]): string {
  const sessionId = getSessionOfSources(store, sourceIdsTopFirst);
  if (sourceIdsTopFirst.some((sourceId) => store.getSource(sourceId).sourceKind !== "photo")) throw E.onlyPhotosStack();
  const [mainImageId, ...furtherImageIds] = sourceIdsTopFirst;
  store.transaction(() => {
    for (const furtherImageId of furtherImageIds) {
      if (store.getSource(furtherImageId).mainImageId !== mainImageId)
        setMainImage(store, furtherImageId, mainImageId!);
    }
  });
  return sessionId;
}

/**
 * Make another image the main image of its photo stack, so that it lies on top: the stack then has that image's time
 * and short label, and keeps its description. Refused while the main image so far has a time someone gave it, which
 * would stop counting unnoticed.
 *
 * @param sourceId A further image of a photo; the image already on top changes nothing.
 * @returns The session id.
 */
export function setPhotoStackMainImage(store: ProjectStore, sourceId: string): string {
  const source = store.getSource(sourceId);
  const { sessionId } = source;
  if (source.sourceKind !== "photo") throw E.onlyPhotosStack();
  if (!source.mainImageId) return sessionId;
  const mainImage = store.getSource(source.mainImageId);
  const diaryEntryCount = countDiaryEntriesOnImages(store, sessionId, new Set([mainImage.id]));
  if (diaryEntryCount) throw E.framedPhotoInStack({ label: mainImage.label, count: diaryEntryCount });
  const hasOwnTime =
    store
      .listEvidence(sessionId)
      .some((evidence) => evidence.sourceId === mainImage.id && OWN_TIME_EVIDENCE_KINDS.has(evidence.evidenceKind)) ||
    store.listAnchors(sessionId).some((anchor) => [anchor.a.sourceId, anchor.b.sourceId].includes(mainImage.id));
  if (hasOwnTime) throw E.mainImageHasOwnTime({ label: mainImage.label });
  const { imageDescription, title, role, contextOrder, contextMade } = mainImage;
  store.transaction(() => {
    store.updateSource(sourceId, { mainImageId: null, imageDescription, title, role, contextOrder, contextMade });
    store.updateSource(mainImage.id, {
      imageDescription: "",
      title: "",
      role: "timeline",
      contextOrder: null,
      contextMade: "",
    });
    for (const image of store.listSources(sessionId)) {
      if (image.id === mainImage.id || image.mainImageId === mainImage.id)
        store.updateSource(image.id, { mainImageId: sourceId });
    }
  });
  return sessionId;
}

/**
 * Treat an image as a diary page or as a photo. The assessment during collecting depends on the file name and camera
 * EXIF; photographed notebook pages therefore often end up among the photos. New short label; further images of the
 * page follow. The device is chosen as during collecting: diary for pages, for photos by model or file name family. A
 * device left empty disappears. Time evidence is kept (a diary page is still positioned only by the noted-at times of
 * its entries); if a new photo lacks some, it comes from EXIF and file names.
 */
export function setSourceKind(store: ProjectStore, sourceId: string, sourceKind: ImageKind): string {
  const source = store.getSource(sourceId);
  if (!isImage(source)) throw E.onlyImagesSwitch();
  if (source.mainImageId) throw E.kindFromMainImage();
  if (source.sourceKind === sourceKind) return source.sessionId;
  const furtherImages = store.listSources(source.sessionId).filter((candidate) => candidate.mainImageId === sourceId);
  if (sourceKind === "photo") {
    const ids = new Set([sourceId, ...furtherImages.map((furtherImage) => furtherImage.id)]);
    const diaryEntryCountOnPage = countDiaryEntriesOnImages(store, source.sessionId, ids);
    if (diaryEntryCountOnPage) {
      throw E.hasDiaryEntries({ label: source.label, count: diaryEntryCountOnPage });
    }
  }
  store.transaction(() => {
    const from = source.deviceId ? store.getDevice(source.deviceId) : null;
    const to = chooseTargetDevice(store, source, sourceKind, from);
    for (const movedSource of [source, ...furtherImages]) {
      store.updateSource(movedSource.id, {
        sourceKind,
        label: store.nextLabel(source.sessionId, sourceKind),
        deviceId: to.id,
      });
      if (
        sourceKind === "photo" &&
        !store.listEvidence(source.sessionId).some((evidence) => evidence.sourceId === movedSource.id)
      ) {
        const exif = (movedSource.metadata.exif ?? null) as ImageExif | null;
        for (const draft of [...getEvidenceFromExif(exif), ...getEvidenceFromFilename(movedSource.fileName)]) {
          store.addEvidence({ ...draft, sourceId: movedSource.id });
        }
      }
    }
    for (const id of new Set([source.deviceId, ...furtherImages.map((furtherImage) => furtherImage.deviceId)])) {
      if (!id || id === to.id) continue;
      const wasReference = id === from?.id && from.isReference;
      if (store.deleteDeviceIfEmpty(id) && wasReference && sourceKind === "photo") store.setReferenceDevice(to.id);
    }
  });
  return source.sessionId;
}

/**
 * Treat several images as diary pages or as photos at once (`setSourceKind`). Further images of a page follow their
 * page and are skipped when chosen along with it.
 *
 * @returns The session id.
 */
export function setSourcesKind(store: ProjectStore, sourceIds: readonly string[], sourceKind: ImageKind): string {
  const sessionId = getSessionOfSources(store, sourceIds);
  store.transaction(() =>
    // A scan that becomes a photo can be the first recording with a place.
    changeWithDateFromMaterial(store, sessionId, () => {
      for (const id of sourceIds) {
        if (!store.getSource(id).mainImageId) setSourceKind(store, id, sourceKind);
      }
    }),
  );
  return sessionId;
}

/** Say in words what an image shows (= „Bildbeschreibung“); spaces around the text go, empty removes it. */
export function setImageDescription(store: ProjectStore, sourceId: string, imageDescription: string): string {
  return store.updateSource(sourceId, { imageDescription: imageDescription.trim() }).sessionId;
}

/** Whether `source` is an image, which can be switched between photo and diary page. */
function isImage(source: Source) {
  return Object.hasOwn(IMAGE_KINDS, source.sourceKind);
}

/** How many diary entries have a frame on one of the images. */
function countDiaryEntriesOnImages(store: ProjectStore, sessionId: string, imageIds: ReadonlySet<string>) {
  return store
    .listDiaryEntries(sessionId)
    .filter((diaryEntry) => diaryEntry.frames.some((frame) => imageIds.has(frame.sourceId))).length;
}

/**
 * The descriptions of images that become one page or stack as one text: each once, a blank line between them, so
 * nothing that was written gets lost.
 */
function joinImageDescriptions(images: readonly Source[]) {
  return [...new Set(images.map((image) => image.imageDescription).filter(Boolean))].join("\n\n");
}

/** Device for a reclassified image: an existing matching device, otherwise a new one as during collecting. */
function chooseTargetDevice(store: ProjectStore, source: Source, sourceKind: ImageKind, from: Device | null): Device {
  const exif = (source.metadata.exif ?? null) as ImageExif | null;
  const guess = guessDevice(source.fileName, sourceKind, exif, null);
  const devices = store.listDevices(source.sessionId);
  const sources = store.listSources(source.sessionId);
  const holdsOnlyDiary = (device: Device) => {
    const own = sources.filter(
      (candidate) =>
        candidate.deviceId === device.id && candidate.id !== source.id && candidate.mainImageId !== source.id,
    );
    return own.length > 0 && own.every((ownSource) => ownSource.sourceKind === "diary");
  };
  const found =
    devices.find((candidateDevice) => candidateDevice.matchKey === guess.key) ??
    (sourceKind === "diary" ? devices.find(holdsOnlyDiary) : undefined);
  if (found) return found;
  return store.addDevice({
    sessionId: source.sessionId,
    label: guess.label,
    matchKey: guess.key,
    personId: from?.personId ?? null,
  });
}
