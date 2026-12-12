/**
 * Maintain sources and devices: remove, reassign, merge devices, join images into pages and recordings into follow-up
 * recordings.
 *
 * Part of tidying up after collecting: called from `ipc/sessions.ts` (channels `source:…`, `device:merge`), operated
 * via the menu on a source (`src/renderer/SourceMenu.tsx`). The device matters because every device has its own clock
 * with its own offset: reassigning a source changes which offset applies to it.
 */
import { contextKey, effectiveLocal, type Device, type ProjectStore, type Source } from "@feldspur/core";
import { dropRefsTo } from "./context.ts";
import { deviceGuess, evidenceFromExif, evidenceFromFilename, type ImageExif } from "@feldspur/media";
import { defineErrors, type ErrorsOf, input, state } from "@feldspur/core/errors";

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
  const src = store.getSource(sourceId);
  store.transaction(() => {
    // Entries lying only on this page go with it; references to them and to the source are dropped.
    const gone = store
      .listDiaryEntries(src.sessionId)
      .filter((e) => e.regions.length && e.regions.every((r) => r.sourceId === sourceId))
      .map((e) => contextKey.entry(e.id));
    store.deleteSource(sourceId);
    dropRefsTo(store, src.sessionId, [contextKey.source(sourceId), ...gone]);
  });
  return src.sessionId;
}

/**
 * Assign a source to another device. target = device id, or { newLabel } for a new device. A device left empty
 * disappears; if it was the reference clock, the target device becomes the reference.
 */
export function moveSource(store: ProjectStore, sourceId: string, target: string | { newLabel: string }): string {
  const src = store.getSource(sourceId);
  const from = src.deviceId ? store.getDevice(src.deviceId) : null;
  store.transaction(() => {
    let deviceId: string;
    if (typeof target === "string") {
      const to = store.getDevice(target);
      if (to.sessionId !== src.sessionId) throw E.deviceOtherSession();
      deviceId = to.id;
    } else {
      const label = target.newLabel.trim();
      if (!label) throw E.deviceNameMissing();
      deviceId = store.addDevice({ sessionId: src.sessionId, label, matchKey: `manuell:${label}` }).id;
    }
    if (deviceId === src.deviceId) return;
    store.updateSource(sourceId, { deviceId });
    if (from && store.deleteDeviceIfEmpty(from.id) && from.isReference) store.setReferenceDevice(deviceId);
  });
  return src.sessionId;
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
export function setSourcesKind(store: ProjectStore, sourceIds: readonly string[], kind: "diary" | "photo"): string {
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
    for (const src of store.listSources(from.sessionId).filter((x) => x.deviceId === fromId)) {
      store.updateSource(src.id, { deviceId: intoId });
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

const IMAGE_KINDS = new Set(["photo", "diary"]);
const AV_KINDS = new Set(["audio", "video"]);

/**
 * Attach an image as a further part of a page to a main source (mainId), or detach it (null). If the image itself
 * already has parts, they move along to the new main source.
 */
export function setPartOf(store: ProjectStore, sourceId: string, mainId: string | null): string {
  const src = store.getSource(sourceId);
  if (mainId === null) {
    store.updateSource(sourceId, { partOf: null });
    return src.sessionId;
  }
  if (mainId === sourceId) throw E.partOfSelf();
  let main = store.getSource(mainId);
  if (main.partOf) main = store.getSource(main.partOf);
  if (main.id === sourceId) throw E.partOfSelf();
  if (main.sessionId !== src.sessionId) throw E.imagesOtherSessions();
  if (!IMAGE_KINDS.has(src.kind) || !IMAGE_KINDS.has(main.kind)) {
    throw E.onlyImagesJoin();
  }
  store.transaction(() => {
    for (const child of store.listSources(src.sessionId).filter((x) => x.partOf === sourceId)) {
      store.updateSource(child.id, { partOf: main.id });
    }
    // If the kind changes (photo to diary page), the short label changes too: F-… becomes T-…
    const label = src.kind === main.kind ? src.label : store.nextLabel(src.sessionId, main.kind);
    store.updateSource(sourceId, { partOf: main.id, kind: main.kind, deviceId: main.deviceId, label });
    if (src.deviceId && src.deviceId !== main.deviceId) store.deleteDeviceIfEmpty(src.deviceId);
  });
  return src.sessionId;
}

/**
 * Treat an image as a diary page or as a photo. The assessment during collecting depends on the file name and camera
 * EXIF; photographed notebook pages therefore often end up among the photos. New short label; further images of the
 * page follow. The device is chosen as during collecting: diary for pages, for photos by model or file name family. A
 * device left empty disappears. Time evidence is kept (a diary page is still positioned only by its margin notes); if a
 * new photo lacks some, it comes from EXIF and file names.
 */
export function setSourceKind(store: ProjectStore, sourceId: string, kind: "diary" | "photo"): string {
  const src = store.getSource(sourceId);
  if (!IMAGE_KINDS.has(src.kind)) throw E.onlyImagesSwitch();
  if (src.partOf) throw E.kindFromMainPage();
  if (src.kind === kind) return src.sessionId;
  const parts = store.listSources(src.sessionId).filter((x) => x.partOf === sourceId);
  if (kind === "photo") {
    const ids = new Set([sourceId, ...parts.map((x) => x.id)]);
    const diaryEntryCountOnPage = store
      .listDiaryEntries(src.sessionId)
      .filter((e) => e.regions.some((r) => ids.has(r.sourceId))).length;
    if (diaryEntryCountOnPage) {
      throw E.hasDiaryEntries({ label: src.label, count: diaryEntryCountOnPage });
    }
  }
  store.transaction(() => {
    const from = src.deviceId ? store.getDevice(src.deviceId) : null;
    const to = chooseTargetDevice(store, src, kind, from);
    for (const x of [src, ...parts]) {
      store.updateSource(x.id, { kind, label: store.nextLabel(src.sessionId, kind), deviceId: to.id });
      if (kind === "photo" && !store.listEvidence(src.sessionId).some((e) => e.sourceId === x.id)) {
        const exif = (x.metadata.exif ?? null) as ImageExif | null;
        for (const draft of [...evidenceFromExif(exif), ...evidenceFromFilename(x.fileName)]) {
          store.addEvidence({ ...draft, sourceId: x.id });
        }
      }
    }
    for (const id of new Set([src.deviceId, ...parts.map((x) => x.deviceId)])) {
      if (!id || id === to.id) continue;
      const wasReference = id === from?.id && from.isReference;
      if (store.deleteDeviceIfEmpty(id) && wasReference && kind === "photo") store.setReferenceDevice(to.id);
    }
  });
  return src.sessionId;
}

/** Device for a reclassified image: an existing matching device, otherwise a new one as during collecting. */
function chooseTargetDevice(store: ProjectStore, src: Source, kind: "diary" | "photo", from: Device | null): Device {
  const exif = (src.metadata.exif ?? null) as ImageExif | null;
  const guess = deviceGuess(src.fileName, kind, exif, null);
  const devices = store.listDevices(src.sessionId);
  const sources = store.listSources(src.sessionId);
  const holdsOnlyDiary = (device: Device) => {
    const own = sources.filter((x) => x.deviceId === device.id && x.id !== src.id && x.partOf !== src.id);
    return own.length > 0 && own.every((x) => x.kind === "diary");
  };
  const found =
    devices.find((d) => d.matchKey === guess.key) ?? (kind === "diary" ? devices.find(holdsOnlyDiary) : undefined);
  if (found) return found;
  return store.addDevice({
    sessionId: src.sessionId,
    label: guess.label,
    matchKey: guess.key,
    personId: from?.personId ?? null,
  });
}

/** Set a follow-up recording: sourceId seamlessly continues prevId (null = detach). */
export function setFollows(store: ProjectStore, sourceId: string, prevId: string | null): string {
  const src = store.getSource(sourceId);
  if (prevId === null) {
    store.updateSource(sourceId, { follows: null });
    return src.sessionId;
  }
  const prev = store.getSource(prevId);
  if (prev.sessionId !== src.sessionId) throw E.recordingsOtherSessions();
  if (!AV_KINDS.has(src.kind) || !AV_KINDS.has(prev.kind)) {
    throw E.onlyAvFollow();
  }
  if (prev.durationMs === null) throw E.lengthUnknown({ label: prev.label });
  // No cycles: prev must not (indirectly) follow sourceId.
  const byId = new Map(store.listSources(src.sessionId).map((x) => [x.id, x]));
  for (
    let cur: string | null = prevId, steps = 0;
    cur && steps < byId.size + 1;
    cur = byId.get(cur)?.follows ?? null, steps++
  ) {
    if (cur === sourceId) throw E.followCycle();
  }
  const taken = [...byId.values()].find((x) => x.follows === prevId && x.id !== sourceId);
  if (taken) throw E.alreadyFollowed({ taken: taken.label, prev: prev.label });
  store.updateSource(sourceId, { follows: prevId });
  return src.sessionId;
}

/** Up to this gap (ms) between end and next start, a file counts as a continuation. */
const FOLLOW_GAP_MS = 3_000;

/**
 * Detect follow-up recordings after collecting: same device, same kind, and
 * (a) the metadata time of the next file lies at the end of the previous one, or
 * (b) GoPro chapters (GX01xxxx → GX02xxxx). Sets only where nothing is set yet.
 * Returns the number of newly chained files.
 */
export function linkFollowUps(store: ProjectStore, sessionId: string): number {
  const sources = store.listSources(sessionId).filter((x) => AV_KINDS.has(x.kind) && x.deviceId && !x.partOf);
  const evidence = store.listEvidence(sessionId);
  const devices = new Map(store.listDevices(sessionId).map((d) => [d.id, d]));
  const timeZone = store.getSession(sessionId).timeZone;
  const deviceOf = new Map(sources.map((x) => [x.id, x.deviceId ? devices.get(x.deviceId) : undefined]));
  const findMetadataStart = (id: string) =>
    evidence
      .filter((e) => e.sourceId === id && e.enabled && (e.kind === "metadata" || e.kind === "filename"))
      .sort((a, b) => a.uncertaintyMs - b.uncertaintyMs)
      .map((e) => effectiveLocal(e, deviceOf.get(id), timeZone) - e.atMediaMs)[0];
  const followed = new Set(sources.map((x) => x.follows).filter(Boolean));
  let linked = 0;
  for (const candidate of sources) {
    if (candidate.follows) continue;
    const peers = sources.filter(
      (a) => a.id !== candidate.id && a.deviceId === candidate.deviceId && a.kind === candidate.kind,
    );
    const prev =
      peers.find((a) => guessNextGoproChapter(a.fileName) === candidate.fileName.toUpperCase()) ??
      peers.find((peer) => {
        const peerStartMs = findMetadataStart(peer.id);
        const candidateStartMs = findMetadataStart(candidate.id);
        if (peerStartMs === undefined || candidateStartMs === undefined || peer.durationMs === null) return false;
        return Math.abs(peerStartMs + peer.durationMs - candidateStartMs) <= FOLLOW_GAP_MS;
      });
    if (!prev || followed.has(prev.id) || prev.follows === candidate.id) continue;
    store.updateSource(candidate.id, { follows: prev.id });
    followed.add(prev.id);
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
