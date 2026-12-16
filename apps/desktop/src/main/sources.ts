/**
 * Maintain sources and devices: remove, reassign, merge devices, join images into pages and recordings into follow-up
 * recordings.
 *
 * Part of tidying up after collecting: called from `ipc/sessions.ts` (channels `source:…`, `device:merge`), operated
 * via the menu on a file in the room “Material” (`src/renderer/rooms/material/FileMenu.tsx`). The device matters
 * because every device has its own clock with its own offset: reassigning a source changes which offset applies to it.
 */
import { contextKey, getEffectivePlainDateTimeMs, type Device, type ProjectStore, type Source } from "@feldspur/core";
import { dropRefsTo } from "./context.ts";
import { guessDevice, getEvidenceFromExif, getEvidenceFromFilename, type ImageExif } from "@feldspur/media";
import { defineErrors, type ErrorsOf, input, state } from "@feldspur/core/errors";
import { toMilliseconds } from "@feldspur/core/time";
import { IMAGE_KINDS, type ImageKind } from "../shared/api.ts";

/** Whether `source` is an image, which can be switched between photo and diary page. */
const isImage = (source: Source) => Object.hasOwn(IMAGE_KINDS, source.kind);

const E = defineErrors("main/sources", {
  deviceOtherSession: state(),
  deviceNameMissing: input(),
  mergeWithSelf: input(),
  devicesOtherSessions: state(),
  partOfSelf: input(),
  imagesOtherSessions: state(),
  onlyImagesJoin: state(),
  nothingChosen: input(),
  filesOtherSessions: state(),
  onlyImagesSwitch: state(),
  kindFromMainPage: state(),
  hasDiaryEntries: state<{ label: string; count: number }>(),
  recordingsOtherSessions: state(),
  onlyAvFollow: state(),
  lengthUnknown: state<{ label: string }>(),
  followCycle: state(),
  alreadyFollowed: state<{ taken: string; prev: string }>(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type SourcesErrors = ErrorsOf<typeof E>;

/** Remove a source from the project; the original file stays where it is. Returns the session id. */
export function removeSource(store: ProjectStore, sourceId: string): string {
  const source = store.getSource(sourceId);
  store.transaction(() => {
    // Entries lying only on this page go with it; references to them and to the source are dropped.
    const gone = store
      .listDiaryEntries(source.sessionId)
      .filter(
        (diaryEntry) => diaryEntry.regions.length && diaryEntry.regions.every((region) => region.sourceId === sourceId),
      )
      .map((diaryEntry) => contextKey.entry(diaryEntry.id));
    store.deleteSource(sourceId);
    dropRefsTo(store, source.sessionId, [contextKey.source(sourceId), ...gone]);
  });
  return source.sessionId;
}

/**
 * Assign a source to another device. target = device id, or { newLabel } for a new device. A device left empty
 * disappears; if it was the reference clock, the target device becomes the reference.
 */
export function moveSource(store: ProjectStore, sourceId: string, target: string | { newLabel: string }): string {
  const source = store.getSource(sourceId);
  const from = source.deviceId ? store.getDevice(source.deviceId) : null;
  store.transaction(() => {
    let deviceId: string;
    if (typeof target === "string") {
      const to = store.getDevice(target);
      if (to.sessionId !== source.sessionId) throw E.deviceOtherSession();
      deviceId = to.id;
    } else {
      const label = target.newLabel.trim();
      if (!label) throw E.deviceNameMissing();
      deviceId = store.addDevice({ sessionId: source.sessionId, label, matchKey: `manuell:${label}` }).id;
    }
    if (deviceId === source.deviceId) return;
    store.updateSource(sourceId, { deviceId });
    if (from && store.deleteDeviceIfEmpty(from.id) && from.isReference) store.setReferenceDevice(deviceId);
  });
  return source.sessionId;
}

/**
 * The session several chosen files belong to. One step acts on one session: files of several, or none at all, are
 * refused.
 */
export function getSessionOfSources(store: ProjectStore, sourceIds: readonly string[]): string {
  const sessions = new Set(sourceIds.map((id) => store.getSource(id).sessionId));
  if (sessions.size === 0) throw E.nothingChosen();
  if (sessions.size > 1) throw E.filesOtherSessions();
  return [...sessions][0]!;
}

/**
 * Take several files out of the session at once; the originals stay where they are. A further image of a page that
 * goes too is taken with its page.
 *
 * @returns The session id.
 */
export function removeSources(store: ProjectStore, sourceIds: readonly string[]): string {
  const sessionId = getSessionOfSources(store, sourceIds);
  store.transaction(() => {
    // Parts first: removing their page before them would leave them without one for a moment.
    const sources = sourceIds.map((id) => store.getSource(id));
    for (const source of sources.toSorted((a, b) => Number(Boolean(b.partOf)) - Number(Boolean(a.partOf)))) {
      removeSource(store, source.id);
    }
  });
  return sessionId;
}

/**
 * Put several files under another device at once. `target` is a device id, or `{ newLabel }` for one new device that
 * takes them all. Devices left empty disappear.
 *
 * @returns The session id.
 */
export function moveSources(
  store: ProjectStore,
  sourceIds: readonly string[],
  target: string | { newLabel: string },
): string {
  const sessionId = getSessionOfSources(store, sourceIds);
  store.transaction(() => {
    let to = target;
    for (const id of sourceIds) {
      moveSource(store, id, to);
      // The first file creates the new device; the others follow it there.
      if (typeof to !== "string") to = store.getSource(id).deviceId!;
    }
  });
  return sessionId;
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

/**
 * Move all sources from fromId to intoId and delete fromId. The clock offset of intoId then applies to all; if fromId
 * was the reference, intoId becomes the reference.
 */
export function mergeDevices(store: ProjectStore, fromId: string, intoId: string): string {
  if (fromId === intoId) throw E.mergeWithSelf();
  const from = store.getDevice(fromId);
  const into = store.getDevice(intoId);
  if (from.sessionId !== into.sessionId) throw E.devicesOtherSessions();
  store.transaction(() => {
    for (const source of store.listSources(from.sessionId).filter((candidate) => candidate.deviceId === fromId)) {
      store.updateSource(source.id, { deviceId: intoId });
    }
    store.deleteDeviceIfEmpty(fromId);
    if (from.isReference) store.setReferenceDevice(intoId);
  });
  return from.sessionId;
}

/**
 * Take a device out of the session together with all its files; the original files stay where they are.
 *
 * @returns The session id.
 */
export function removeDevice(store: ProjectStore, deviceId: string): string {
  const device = store.getDevice(deviceId);
  store.transaction(() => {
    const own = store.listSources(device.sessionId).filter((source) => source.deviceId === deviceId);
    // Parts go with their page; removing the page first would leave them without one for a moment.
    for (const source of own.toSorted((a, b) => Number(Boolean(b.partOf)) - Number(Boolean(a.partOf)))) {
      removeSource(store, source.id);
    }
    // A device without files is not removed by its last file.
    store.deleteDeviceIfEmpty(deviceId);
  });
  return device.sessionId;
}

/**
 * Name the researcher who carried a device, or nobody (`null`).
 *
 * @returns The session id.
 * @throws `core/db.notFound` if the person does not exist.
 */
export function setDevicePerson(store: ProjectStore, deviceId: string, personId: string | null): string {
  if (personId) store.getPerson(personId);
  return store.updateDevice(deviceId, { personId }).sessionId;
}

const AV_KINDS = new Set(["audio", "video"]);

/**
 * Attach an image as a further part of a page to a main source (mainId), or detach it (null). If the image itself
 * already has parts, they move along to the new main source.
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
  store.transaction(() => {
    for (const child of store.listSources(source.sessionId).filter((candidate) => candidate.partOf === sourceId)) {
      store.updateSource(child.id, { partOf: main.id });
    }
    // If the kind changes (photo to diary page), the short label changes too: F-… becomes T-…
    const label = source.kind === main.kind ? source.label : store.nextLabel(source.sessionId, main.kind);
    store.updateSource(sourceId, { partOf: main.id, kind: main.kind, deviceId: main.deviceId, label });
    if (source.deviceId && source.deviceId !== main.deviceId) store.deleteDeviceIfEmpty(source.deviceId);
  });
  return source.sessionId;
}

/**
 * Treat an image as a diary page or as a photo. The assessment during collecting depends on the file name and camera
 * EXIF; photographed notebook pages therefore often end up among the photos. New short label; further images of the
 * page follow. The device is chosen as during collecting: diary for pages, for photos by model or file name family. A
 * device left empty disappears. Time evidence is kept (a diary page is still positioned only by its margin notes); if a
 * new photo lacks some, it comes from EXIF and file names.
 */
export function setSourceKind(store: ProjectStore, sourceId: string, kind: ImageKind): string {
  const source = store.getSource(sourceId);
  if (!isImage(source)) throw E.onlyImagesSwitch();
  if (source.partOf) throw E.kindFromMainPage();
  if (source.kind === kind) return source.sessionId;
  const parts = store.listSources(source.sessionId).filter((candidate) => candidate.partOf === sourceId);
  if (kind === "photo") {
    const ids = new Set([sourceId, ...parts.map((part) => part.id)]);
    const diaryEntryCountOnPage = store
      .listDiaryEntries(source.sessionId)
      .filter((diaryEntry) => diaryEntry.regions.some((region) => ids.has(region.sourceId))).length;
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

/** Set a follow-up recording: sourceId seamlessly continues prevId (null = detach). */
export function setFollows(store: ProjectStore, sourceId: string, prevId: string | null): string {
  const source = store.getSource(sourceId);
  if (prevId === null) {
    store.updateSource(sourceId, { continuesSourceId: null });
    return source.sessionId;
  }
  const previous = store.getSource(prevId);
  if (previous.sessionId !== source.sessionId) throw E.recordingsOtherSessions();
  if (!AV_KINDS.has(source.kind) || !AV_KINDS.has(previous.kind)) {
    throw E.onlyAvFollow();
  }
  if (previous.durationMs === null) throw E.lengthUnknown({ label: previous.label });
  // No cycles: prev must not (indirectly) follow sourceId.
  const byId = new Map(store.listSources(source.sessionId).map((sessionSource) => [sessionSource.id, sessionSource]));
  for (
    let current: string | null = prevId, steps = 0;
    current && steps < byId.size + 1;
    current = byId.get(current)?.continuesSourceId ?? null, steps++
  ) {
    if (current === sourceId) throw E.followCycle();
  }
  const taken = [...byId.values()].find(
    (sessionSource) => sessionSource.continuesSourceId === prevId && sessionSource.id !== sourceId,
  );
  if (taken) throw E.alreadyFollowed({ taken: taken.label, prev: previous.label });
  store.updateSource(sourceId, { continuesSourceId: prevId });
  return source.sessionId;
}

/** Up to this gap between end and next start, a file counts as a continuation. */
const FOLLOW_GAP_DURATION_MS = toMilliseconds({ seconds: 3 });

/**
 * Detect follow-up recordings after collecting: same device, same kind, and
 * (a) the metadata time of the next file lies at the end of the previous one, or
 * (b) GoPro chapters (GX01xxxx → GX02xxxx). Sets only where nothing is set yet.
 * Returns the number of newly chained files.
 */
export function linkFollowUps(store: ProjectStore, sessionId: string): number {
  const sources = store
    .listSources(sessionId)
    .filter((sessionSource) => AV_KINDS.has(sessionSource.kind) && sessionSource.deviceId && !sessionSource.partOf);
  const evidence = store.listEvidence(sessionId);
  const devices = new Map(store.listDevices(sessionId).map((device) => [device.id, device]));
  const timeZone = store.getSession(sessionId).timeZone;
  const deviceOf = new Map(
    sources.map((recording) => [recording.id, recording.deviceId ? devices.get(recording.deviceId) : undefined]),
  );
  const findMetadataStart = (id: string) =>
    evidence
      .filter(
        (evidence) =>
          evidence.sourceId === id &&
          evidence.enabled &&
          (evidence.kind === "metadata" || evidence.kind === "filename"),
      )
      .sort((a, b) => a.uncertaintyMs - b.uncertaintyMs)
      .map((evidence) => getEffectivePlainDateTimeMs(evidence, deviceOf.get(id), timeZone) - evidence.atMediaMs)[0];
  const followed = new Set(sources.map((recording) => recording.continuesSourceId).filter(Boolean));
  let linked = 0;
  for (const candidate of sources) {
    if (candidate.continuesSourceId) continue;
    const peers = sources.filter(
      (peer) => peer.id !== candidate.id && peer.deviceId === candidate.deviceId && peer.kind === candidate.kind,
    );
    const previous =
      peers.find((peer) => guessNextGoproChapter(peer.fileName) === candidate.fileName.toUpperCase()) ??
      peers.find((peer) => {
        const peerStartPlainDateTimeMs = findMetadataStart(peer.id);
        const candidateStartPlainDateTimeMs = findMetadataStart(candidate.id);
        if (
          peerStartPlainDateTimeMs === undefined ||
          candidateStartPlainDateTimeMs === undefined ||
          peer.durationMs === null
        )
          return false;
        return (
          Math.abs(peerStartPlainDateTimeMs + peer.durationMs - candidateStartPlainDateTimeMs) <= FOLLOW_GAP_DURATION_MS
        );
      });
    if (!previous || followed.has(previous.id) || previous.continuesSourceId === candidate.id) continue;
    store.updateSource(candidate.id, { continuesSourceId: previous.id });
    followed.add(previous.id);
    linked++;
  }
  return linked;
}

/** GoPro chapters: GX010123.MP4 → GX020123.MP4 (also GH/GL). */
function guessNextGoproChapter(fileName: string): string | null {
  const match = /^(G[HXL])(\d{2})(\d{4})(\.\w+)$/i.exec(fileName);
  if (!match) return null;
  const next = Number(match[2]) + 1;
  if (next > 99) return null;
  return `${match[1]}${String(next).padStart(2, "0")}${match[3]}${match[4]}`.toUpperCase();
}
