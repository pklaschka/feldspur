/**
 * What can be done with one file of the session, worked out from the session's view: which files it can hang on, and
 * whether it can leave the chronology. Pure functions; the menu (`FileMenu.tsx`) and the dialogs (`FileDialogs.tsx`)
 * only show what these return.
 */
import type { SessionView, SourceView } from "../../../shared/api.ts";

/**
 * The kinds of images, each with the kind several chosen images can be switched to together (`getKindToSwitchAllTo`).
 */
const IMAGE_KIND_SWITCHES = {
  /** A photo becomes a scanned diary page. */
  photo: "diary",
  /** A scanned diary page becomes a photo. */
  diary: "photo",
} as const satisfies Record<string, SourceView["kind"]>;

/** A kind of image: a photo or a scanned diary page. */
type ImageKind = keyof typeof IMAGE_KIND_SWITCHES;

/** The kinds of recordings: sound and video. */
const RECORDING_KINDS: ReadonlySet<SourceView["kind"]> = new Set(["audio", "video"]);

/** Whether a file is an image: a photo or a scanned diary page. Only images join to pages. */
export const isImage = (source: SourceView) => Object.hasOwn(IMAGE_KIND_SWITCHES, source.kind);

/** Whether a file is a recording: sound or video. Only recordings continue one another. */
export const isRecording = (source: SourceView) => RECORDING_KINDS.has(source.kind);

/** The pages an image can be a further image of: other images that are not themselves a further image. */
export function getPages(source: SourceView, sessionView: SessionView): SourceView[] {
  return sessionView.sources.filter((other) => other.id !== source.id && isImage(other) && !other.partOf);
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

/** Which choice about context (= „Kontext“) the menu of a file offers, by how the file stands to the chronology. */
export const CONTEXT_CHOICE = {
  /** It is context now and can come back. */
  back: "back",
  /** It can be kept as context. */
  offer: "offer",
  /** A recording: it goes into the montage video and needs its time of day. */
  recording: "recording",
  /** A diary page with dated entries: only single entries can become context, while typing the page. */
  dated: "dated",
  /** A further image of a page: it goes where its page goes. */
  none: "none",
} as const satisfies Record<string, string>;

/** Which choice about context the menu of `source` offers: one of the keys of `CONTEXT_CHOICE`. */
export function getContextChoice(source: SourceView, sessionView: SessionView): keyof typeof CONTEXT_CHOICE {
  if (source.partOf) return "none";
  if (source.status === "context") return "back";
  if (isRecording(source)) return "recording";
  const hasDatedEntries =
    source.kind === "diary" &&
    sessionView.diaryEntries.some(
      (entry) =>
        entry.role === "timeline" &&
        entry.notedAtPlainTimeString &&
        entry.regions.some((region) => region.sourceId === source.id),
    );
  return hasDatedEntries ? "dated" : "offer";
}

/** Whether a file takes a time of day typed by hand as evidence: not a diary page, whose time is the noted-at time of its entries. */
export const acceptsTimeEvidence = (source: SourceView) => source.kind !== "diary" && !source.partOf;

/** File names in the order a device numbers them: “IMG_9” before “IMG_10”. */
const FILE_NAME_ORDER = new Intl.Collator(undefined, { numeric: true });

/**
 * The files of the same device that stand right before and after a file by name and have a time of day. A camera
 * numbers its files in the order it took them, so the two times frame when a file without one was taken. Either is
 * null when the device has no such file on that side.
 */
export function getTimedNeighbours(
  source: SourceView,
  sessionView: SessionView,
): { before: SourceView | null; after: SourceView | null } {
  const hasTime = (other: SourceView) => other.startPlainDateTimeMs !== null && other.status !== "context";
  const sameDeviceFiles = sessionView.sources
    .filter((other) => other.deviceId === source.deviceId && (other.id === source.id || hasTime(other)))
    .toSorted((a, b) => FILE_NAME_ORDER.compare(a.fileName, b.fileName));
  const ownIndex = sameDeviceFiles.findIndex((other) => other.id === source.id);
  return { before: sameDeviceFiles[ownIndex - 1] ?? null, after: sameDeviceFiles[ownIndex + 1] ?? null };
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
  const pageSources = sources.filter((source) => !source.partOf);
  const firstKind = pageSources[0]?.kind;
  if (!firstKind || !Object.hasOwn(IMAGE_KIND_SWITCHES, firstKind)) return null;
  if (!pageSources.every((source) => source.kind === firstKind)) return null;
  return IMAGE_KIND_SWITCHES[firstKind as ImageKind];
}
