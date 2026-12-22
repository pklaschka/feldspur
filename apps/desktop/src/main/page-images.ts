/**
 * Images as pages and stacks: treat an image as a diary page or as a photo, and join further images to a main image: to
 * a page of the diary, or to a photo that shows the same (a photo stack, “Stapel”, its main image lies on top). Joined
 * images share the time, the device and the description of their main image.
 *
 * Called from `ipc/sessions.ts` (channels `source:…`), operated via the menu on a file and the bar of chosen files in the
 * room “Material”, and on the photo sheet of the room “Transkription”.
 * Collecting judges by file name and camera EXIF, so photographed notebook pages often end up among the photos; this
 * is where that is put right.
 */
import type { Device, EvidenceKind, ProjectStore, Source } from "@feldspur/core";
import { guessDevice, getEvidenceFromExif, getEvidenceFromFilename, type ImageExif } from "@feldspur/media";
import { defineErrors, type ErrorsOf, input, state } from "@feldspur/core/errors";
import { IMAGE_KINDS, type ImageKind } from "../shared/api.ts";
import { getSessionOfSources } from "./sources.ts";

/** Whether `source` is an image, which can be switched between photo and diary page. */
const isImage = (source: Source) => Object.hasOwn(IMAGE_KINDS, source.kind);

const E = defineErrors("main/page-images", {
  partOfSelf: input(),
  imagesOtherSessions: state(),
  onlyImagesJoin: state(),
  onlyImagesSwitch: state(),
  kindFromMainPage: state(),
  hasDiaryEntries: state<{ label: string; count: number }>(),
  framedImageAsFurtherImage: state<{ label: string; count: number }>(),
  framedPhotoInStack: state<{ label: string; count: number }>(),
  onlyPhotosStack: state(),
  topImageHasOwnTime: state<{ label: string }>(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type PageImagesErrors = ErrorsOf<typeof E>;

/** How many diary entries have a frame on one of the images. */
const countDiaryEntriesOnImages = (store: ProjectStore, sessionId: string, imageIds: ReadonlySet<string>) =>
  store
    .listDiaryEntries(sessionId)
    .filter((diaryEntry) => diaryEntry.frames.some((frame) => imageIds.has(frame.sourceId))).length;

/**
 * The descriptions of images that become one page or stack as one text: each once, a blank line between them, so nothing
 * that was written gets lost.
 */
const joinImageDescriptions = (images: readonly Source[]) =>
  [...new Set(images.map((image) => image.imageDescription).filter(Boolean))].join("\n\n");

/**
 * Attach an image as a further part of a page or photo to a main source (mainId), or detach it (null). If the image
 * itself already has parts, they move along to the new main source. What was written about the images joins the
 * description of the main source and stays there when one is detached.
 *
 * An image with framed diary entries, on itself or on its parts, cannot be attached: the time axis shows only the main
 * image of a page, so the frames could no longer be seen or moved there.
 */
export function setPartOf(store: ProjectStore, sourceId: string, mainId: string | null): string {
  const source = store.getSource(sourceId);
  if (mainId === null) {
    store.updateSource(sourceId, { partOf: null });
    return source.sessionId;
  }
  if (mainId === sourceId) throw E.partOfSelf();
  let main = store.getSource(mainId);
  if (main.partOf) main = store.getSource(main.partOf);
  if (main.id === sourceId) throw E.partOfSelf();
  if (main.sessionId !== source.sessionId) throw E.imagesOtherSessions();
  if (!isImage(source) || !isImage(main)) {
    throw E.onlyImagesJoin();
  }
  const children = store.listSources(source.sessionId).filter((candidate) => candidate.partOf === sourceId);
  const diaryEntryCount = countDiaryEntriesOnImages(
    store,
    source.sessionId,
    new Set([sourceId, ...children.map((child) => child.id)]),
  );
  if (diaryEntryCount) {
    const framed = { label: source.label, count: diaryEntryCount };
    throw source.kind === "photo" && main.kind === "photo"
      ? E.framedPhotoInStack(framed)
      : E.framedImageAsFurtherImage(framed);
  }
  store.transaction(() => {
    store.updateSource(main.id, { imageDescription: joinImageDescriptions([main, source, ...children]) });
    for (const child of children) {
      store.updateSource(child.id, { partOf: main.id, imageDescription: "" });
    }
    // If the kind changes (photo to diary page), the short label changes too: F-… becomes T-…
    const label = source.kind === main.kind ? source.label : store.nextLabel(source.sessionId, main.kind);
    store.updateSource(sourceId, {
      partOf: main.id,
      kind: main.kind,
      deviceId: main.deviceId,
      label,
      imageDescription: "",
    });
    if (source.deviceId && source.deviceId !== main.deviceId) store.deleteDeviceIfEmpty(source.deviceId);
  });
  return source.sessionId;
}

/**
 * Stack photos that show the same: the first lies on top, the others become its further images (`setPartOf`).
 *
 * @returns The session id.
 */
export function stackPhotos(store: ProjectStore, sourceIdsTopFirst: readonly string[]): string {
  const sessionId = getSessionOfSources(store, sourceIdsTopFirst);
  if (sourceIdsTopFirst.some((sourceId) => store.getSource(sourceId).kind !== "photo")) throw E.onlyPhotosStack();
  const [topImageId, ...furtherImageIds] = sourceIdsTopFirst;
  store.transaction(() => {
    for (const furtherImageId of furtherImageIds) {
      if (store.getSource(furtherImageId).partOf !== topImageId) setPartOf(store, furtherImageId, topImageId!);
    }
  });
  return sessionId;
}

/** Kinds of time evidence a person gave a photo by hand or by a decision; it would not count within a stack. */
const OWN_TIME_EVIDENCE_KINDS: ReadonlySet<string> = new Set<EvidenceKind>(["spoken", "anchor", "manual", "checked"]);

/**
 * Put another image on top of its photo stack: the stack then has that image's time and short label, and keeps its
 * description. Refused while the image on top so far has a time someone gave it, which would stop counting unnoticed.
 *
 * @param sourceId A further image of a photo; the image already on top changes nothing.
 * @returns The session id.
 */
export function setPhotoStackTopImage(store: ProjectStore, sourceId: string): string {
  const source = store.getSource(sourceId);
  const { sessionId } = source;
  if (source.kind !== "photo") throw E.onlyPhotosStack();
  if (!source.partOf) return sessionId;
  const topImage = store.getSource(source.partOf);
  const diaryEntryCount = countDiaryEntriesOnImages(store, sessionId, new Set([topImage.id]));
  if (diaryEntryCount) throw E.framedPhotoInStack({ label: topImage.label, count: diaryEntryCount });
  const hasOwnTime =
    store
      .listEvidence(sessionId)
      .some((evidence) => evidence.sourceId === topImage.id && OWN_TIME_EVIDENCE_KINDS.has(evidence.kind)) ||
    store.listAnchors(sessionId).some((anchor) => [anchor.a.sourceId, anchor.b.sourceId].includes(topImage.id));
  if (hasOwnTime) throw E.topImageHasOwnTime({ label: topImage.label });
  const { imageDescription, title, role, contextOrder, contextMade } = topImage;
  store.transaction(() => {
    store.updateSource(sourceId, { partOf: null, imageDescription, title, role, contextOrder, contextMade });
    store.updateSource(topImage.id, {
      imageDescription: "",
      title: "",
      role: "timeline",
      contextOrder: null,
      contextMade: "",
    });
    for (const image of store.listSources(sessionId)) {
      if (image.id === topImage.id || image.partOf === topImage.id) store.updateSource(image.id, { partOf: sourceId });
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
export function setSourceKind(store: ProjectStore, sourceId: string, kind: ImageKind): string {
  const source = store.getSource(sourceId);
  if (!isImage(source)) throw E.onlyImagesSwitch();
  if (source.partOf) throw E.kindFromMainPage();
  if (source.kind === kind) return source.sessionId;
  const parts = store.listSources(source.sessionId).filter((candidate) => candidate.partOf === sourceId);
  if (kind === "photo") {
    const ids = new Set([sourceId, ...parts.map((part) => part.id)]);
    const diaryEntryCountOnPage = countDiaryEntriesOnImages(store, source.sessionId, ids);
    if (diaryEntryCountOnPage) {
      throw E.hasDiaryEntries({ label: source.label, count: diaryEntryCountOnPage });
    }
  }
  store.transaction(() => {
    const from = source.deviceId ? store.getDevice(source.deviceId) : null;
    const to = chooseTargetDevice(store, source, kind, from);
    for (const movedSource of [source, ...parts]) {
      store.updateSource(movedSource.id, { kind, label: store.nextLabel(source.sessionId, kind), deviceId: to.id });
      if (
        kind === "photo" &&
        !store.listEvidence(source.sessionId).some((evidence) => evidence.sourceId === movedSource.id)
      ) {
        const exif = (movedSource.metadata.exif ?? null) as ImageExif | null;
        for (const draft of [...getEvidenceFromExif(exif), ...getEvidenceFromFilename(movedSource.fileName)]) {
          store.addEvidence({ ...draft, sourceId: movedSource.id });
        }
      }
    }
    for (const id of new Set([source.deviceId, ...parts.map((part) => part.deviceId)])) {
      if (!id || id === to.id) continue;
      const wasReference = id === from?.id && from.isReference;
      if (store.deleteDeviceIfEmpty(id) && wasReference && kind === "photo") store.setReferenceDevice(to.id);
    }
  });
  return source.sessionId;
}

/** Device for a reclassified image: an existing matching device, otherwise a new one as during collecting. */
function chooseTargetDevice(store: ProjectStore, source: Source, kind: ImageKind, from: Device | null): Device {
  const exif = (source.metadata.exif ?? null) as ImageExif | null;
  const guess = guessDevice(source.fileName, kind, exif, null);
  const devices = store.listDevices(source.sessionId);
  const sources = store.listSources(source.sessionId);
  const holdsOnlyDiary = (device: Device) => {
    const own = sources.filter(
      (candidate) => candidate.deviceId === device.id && candidate.id !== source.id && candidate.partOf !== source.id,
    );
    return own.length > 0 && own.every((ownSource) => ownSource.kind === "diary");
  };
  const found =
    devices.find((candidateDevice) => candidateDevice.matchKey === guess.key) ??
    (kind === "diary" ? devices.find(holdsOnlyDiary) : undefined);
  if (found) return found;
  return store.addDevice({
    sessionId: source.sessionId,
    label: guess.label,
    matchKey: guess.key,
    personId: from?.personId ?? null,
  });
}

/**
 * Treat several images as diary pages or as photos at once (`setSourceKind`). Further images of a page follow their
 * page and are skipped when chosen along with it.
 *
 * @returns The session id.
 */
export function setSourcesKind(store: ProjectStore, sourceIds: readonly string[], kind: ImageKind): string {
  const sessionId = getSessionOfSources(store, sourceIds);
  store.transaction(() => {
    for (const id of sourceIds) {
      if (!store.getSource(id).partOf) setSourceKind(store, id, kind);
    }
  });
  return sessionId;
}

/** Say in words what an image shows (= „Bildbeschreibung“); spaces around the text go, empty removes it. */
export function setImageDescription(store: ProjectStore, sourceId: string, imageDescription: string): string {
  return store.updateSource(sourceId, { imageDescription: imageDescription.trim() }).sessionId;
}
