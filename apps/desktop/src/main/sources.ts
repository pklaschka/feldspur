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
export function removeSource(s: ProjectStore, sourceId: string): string {
  const src = s.getSource(sourceId);
  s.transaction(() => {
    // Entries lying only on this page go with it; references to them and to the source are dropped.
    const gone = s
      .listDiaryEntries(src.sessionId)
      .filter((e) => e.regions.length && e.regions.every((r) => r.sourceId === sourceId))
      .map((e) => contextKey.entry(e.id));
    s.deleteSource(sourceId);
    dropRefsTo(s, src.sessionId, [contextKey.source(sourceId), ...gone]);
  });
  return src.sessionId;
}

/**
 * Assign a source to another device. target = device id, or { newLabel } for a new device. A device left empty
 * disappears; if it was the reference clock, the target device becomes the reference.
 */
export function moveSource(s: ProjectStore, sourceId: string, target: string | { newLabel: string }): string {
  const src = s.getSource(sourceId);
  const from = src.deviceId ? s.getDevice(src.deviceId) : null;
  s.transaction(() => {
    let deviceId: string;
    if (typeof target === "string") {
      const to = s.getDevice(target);
      if (to.sessionId !== src.sessionId) throw E.deviceOtherSession();
      deviceId = to.id;
    } else {
      const label = target.newLabel.trim();
      if (!label) throw E.deviceNameMissing();
      deviceId = s.addDevice({ sessionId: src.sessionId, label, matchKey: `manuell:${label}` }).id;
    }
    if (deviceId === src.deviceId) return;
    s.updateSource(sourceId, { deviceId });
    if (from && s.deleteDeviceIfEmpty(from.id) && from.isReference) s.setReferenceDevice(deviceId);
  });
  return src.sessionId;
}

/**
 * The session several chosen files belong to. One step acts on one session: files of several, or none at all, are
 * refused.
 */
export function sessionOfSources(s: ProjectStore, sourceIds: readonly string[]): string {
  const sessions = new Set(sourceIds.map((id) => s.getSource(id).sessionId));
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
export function removeSources(s: ProjectStore, sourceIds: readonly string[]): string {
  const sessionId = sessionOfSources(s, sourceIds);
  s.transaction(() => {
    // Parts first: removing their page before them would leave them without one for a moment.
    const sources = sourceIds.map((id) => s.getSource(id));
    for (const source of sources.toSorted((a, b) => Number(Boolean(b.partOf)) - Number(Boolean(a.partOf)))) {
      removeSource(s, source.id);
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
  s: ProjectStore,
  sourceIds: readonly string[],
  target: string | { newLabel: string },
): string {
  const sessionId = sessionOfSources(s, sourceIds);
  s.transaction(() => {
    let to = target;
    for (const id of sourceIds) {
      moveSource(s, id, to);
      // The first file creates the new device; the others follow it there.
      if (typeof to !== "string") to = s.getSource(id).deviceId!;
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
export function setSourcesKind(s: ProjectStore, sourceIds: readonly string[], kind: "diary" | "photo"): string {
  const sessionId = sessionOfSources(s, sourceIds);
  s.transaction(() => {
    for (const id of sourceIds) {
      if (!s.getSource(id).partOf) setSourceKind(s, id, kind);
    }
  });
  return sessionId;
}

/**
 * Move all sources from fromId to intoId and delete fromId. The clock offset of intoId then applies to all; if fromId
 * was the reference, intoId becomes the reference.
 */
export function mergeDevices(s: ProjectStore, fromId: string, intoId: string): string {
  if (fromId === intoId) throw E.mergeWithSelf();
  const from = s.getDevice(fromId);
  const into = s.getDevice(intoId);
  if (from.sessionId !== into.sessionId) throw E.devicesOtherSessions();
  s.transaction(() => {
    for (const src of s.listSources(from.sessionId).filter((x) => x.deviceId === fromId)) {
      s.updateSource(src.id, { deviceId: intoId });
    }
    s.deleteDeviceIfEmpty(fromId);
    if (from.isReference) s.setReferenceDevice(intoId);
  });
  return from.sessionId;
}

/**
 * Take a device out of the session together with all its files; the original files stay where they are.
 *
 * @returns The session id.
 */
export function removeDevice(s: ProjectStore, deviceId: string): string {
  const device = s.getDevice(deviceId);
  s.transaction(() => {
    const own = s.listSources(device.sessionId).filter((source) => source.deviceId === deviceId);
    // Parts go with their page; removing the page first would leave them without one for a moment.
    for (const source of own.toSorted((a, b) => Number(Boolean(b.partOf)) - Number(Boolean(a.partOf)))) {
      removeSource(s, source.id);
    }
    // A device without files is not removed by its last file.
    s.deleteDeviceIfEmpty(deviceId);
  });
  return device.sessionId;
}

/**
 * Name the researcher who carried a device, or nobody (`null`).
 *
 * @returns The session id.
 * @throws `core/db.notFound` if the person does not exist.
 */
export function setDevicePerson(s: ProjectStore, deviceId: string, personId: string | null): string {
  if (personId) s.getPerson(personId);
  return s.updateDevice(deviceId, { personId }).sessionId;
}

const IMAGE_KINDS = new Set(["photo", "diary"]);
const AV_KINDS = new Set(["audio", "video"]);

/**
 * Attach an image as a further part of a page to a main source (mainId), or detach it (null). If the image itself
 * already has parts, they move along to the new main source.
 */
export function setPartOf(s: ProjectStore, sourceId: string, mainId: string | null): string {
  const src = s.getSource(sourceId);
  if (mainId === null) {
    s.updateSource(sourceId, { partOf: null });
    return src.sessionId;
  }
  if (mainId === sourceId) throw E.partOfSelf();
  let main = s.getSource(mainId);
  if (main.partOf) main = s.getSource(main.partOf);
  if (main.id === sourceId) throw E.partOfSelf();
  if (main.sessionId !== src.sessionId) throw E.imagesOtherSessions();
  if (!IMAGE_KINDS.has(src.kind) || !IMAGE_KINDS.has(main.kind)) {
    throw E.onlyImagesJoin();
  }
  s.transaction(() => {
    for (const child of s.listSources(src.sessionId).filter((x) => x.partOf === sourceId)) {
      s.updateSource(child.id, { partOf: main.id });
    }
    // If the kind changes (photo to diary page), the short label changes too: F-… becomes T-…
    const label = src.kind === main.kind ? src.label : s.nextLabel(src.sessionId, main.kind);
    s.updateSource(sourceId, { partOf: main.id, kind: main.kind, deviceId: main.deviceId, label });
    if (src.deviceId && src.deviceId !== main.deviceId) s.deleteDeviceIfEmpty(src.deviceId);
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
export function setSourceKind(s: ProjectStore, sourceId: string, kind: "diary" | "photo"): string {
  const src = s.getSource(sourceId);
  if (!IMAGE_KINDS.has(src.kind)) throw E.onlyImagesSwitch();
  if (src.partOf) throw E.kindFromMainPage();
  if (src.kind === kind) return src.sessionId;
  const parts = s.listSources(src.sessionId).filter((x) => x.partOf === sourceId);
  if (kind === "photo") {
    const ids = new Set([sourceId, ...parts.map((x) => x.id)]);
    const n = s.listDiaryEntries(src.sessionId).filter((e) => e.regions.some((r) => ids.has(r.sourceId))).length;
    if (n) {
      throw E.hasDiaryEntries({ label: src.label, count: n });
    }
  }
  s.transaction(() => {
    const from = src.deviceId ? s.getDevice(src.deviceId) : null;
    const to = targetDevice(s, src, kind, from);
    for (const x of [src, ...parts]) {
      s.updateSource(x.id, { kind, label: s.nextLabel(src.sessionId, kind), deviceId: to.id });
      if (kind === "photo" && !s.listEvidence(src.sessionId).some((e) => e.sourceId === x.id)) {
        const exif = (x.metadata.exif ?? null) as ImageExif | null;
        for (const e of [...evidenceFromExif(exif), ...evidenceFromFilename(x.fileName)]) {
          s.addEvidence({ ...e, sourceId: x.id });
        }
      }
    }
    for (const id of new Set([src.deviceId, ...parts.map((x) => x.deviceId)])) {
      if (!id || id === to.id) continue;
      const wasReference = id === from?.id && from.isReference;
      if (s.deleteDeviceIfEmpty(id) && wasReference && kind === "photo") s.setReferenceDevice(to.id);
    }
  });
  return src.sessionId;
}

/** Device for a reclassified image: an existing matching device, otherwise a new one as during collecting. */
function targetDevice(s: ProjectStore, src: Source, kind: "diary" | "photo", from: Device | null): Device {
  const exif = (src.metadata.exif ?? null) as ImageExif | null;
  const guess = deviceGuess(src.fileName, kind, exif, null);
  const devices = s.listDevices(src.sessionId);
  const sources = s.listSources(src.sessionId);
  const onlyDiary = (d: Device) => {
    const own = sources.filter((x) => x.deviceId === d.id && x.id !== src.id && x.partOf !== src.id);
    return own.length > 0 && own.every((x) => x.kind === "diary");
  };
  const found =
    devices.find((d) => d.matchKey === guess.key) ?? (kind === "diary" ? devices.find(onlyDiary) : undefined);
  if (found) return found;
  return s.addDevice({
    sessionId: src.sessionId,
    label: guess.label,
    matchKey: guess.key,
    personId: from?.personId ?? null,
  });
}

/** Set a follow-up recording: sourceId seamlessly continues prevId (null = detach). */
export function setFollows(s: ProjectStore, sourceId: string, prevId: string | null): string {
  const src = s.getSource(sourceId);
  if (prevId === null) {
    s.updateSource(sourceId, { follows: null });
    return src.sessionId;
  }
  const prev = s.getSource(prevId);
  if (prev.sessionId !== src.sessionId) throw E.recordingsOtherSessions();
  if (!AV_KINDS.has(src.kind) || !AV_KINDS.has(prev.kind)) {
    throw E.onlyAvFollow();
  }
  if (prev.durationMs === null) throw E.lengthUnknown({ label: prev.label });
  // No cycles: prev must not (indirectly) follow sourceId.
  const byId = new Map(s.listSources(src.sessionId).map((x) => [x.id, x]));
  for (let cur: string | null = prevId, n = 0; cur && n < byId.size + 1; cur = byId.get(cur)?.follows ?? null, n++) {
    if (cur === sourceId) throw E.followCycle();
  }
  const taken = [...byId.values()].find((x) => x.follows === prevId && x.id !== sourceId);
  if (taken) throw E.alreadyFollowed({ taken: taken.label, prev: prev.label });
  s.updateSource(sourceId, { follows: prevId });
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
export function linkFollowUps(s: ProjectStore, sessionId: string): number {
  const sources = s.listSources(sessionId).filter((x) => AV_KINDS.has(x.kind) && x.deviceId && !x.partOf);
  const evidence = s.listEvidence(sessionId);
  const devices = new Map(s.listDevices(sessionId).map((d) => [d.id, d]));
  const tz = s.getSession(sessionId).timeZone;
  const deviceOf = new Map(sources.map((x) => [x.id, x.deviceId ? devices.get(x.deviceId) : undefined]));
  const metaStart = (id: string) =>
    evidence
      .filter((e) => e.sourceId === id && e.enabled && (e.kind === "metadata" || e.kind === "filename"))
      .sort((a, b) => a.uncertaintyMs - b.uncertaintyMs)
      .map((e) => effectiveLocal(e, deviceOf.get(id), tz) - e.atMediaMs)[0];
  const followed = new Set(sources.map((x) => x.follows).filter(Boolean));
  let linked = 0;
  for (const b of sources) {
    if (b.follows) continue;
    const peers = sources.filter((a) => a.id !== b.id && a.deviceId === b.deviceId && a.kind === b.kind);
    const prev =
      peers.find((a) => goproNext(a.fileName) === b.fileName.toUpperCase()) ??
      peers.find((a) => {
        const sa = metaStart(a.id);
        const sb = metaStart(b.id);
        if (sa === undefined || sb === undefined || a.durationMs === null) return false;
        return Math.abs(sa + a.durationMs - sb) <= FOLLOW_GAP_MS;
      });
    if (!prev || followed.has(prev.id) || prev.follows === b.id) continue;
    s.updateSource(b.id, { follows: prev.id });
    followed.add(prev.id);
    linked++;
  }
  return linked;
}

/** GoPro chapters: GX010123.MP4 → GX020123.MP4 (also GH/GL). */
function goproNext(fileName: string): string | null {
  const m = /^(G[HXL])(\d{2})(\d{4})(\.\w+)$/i.exec(fileName);
  if (!m) return null;
  const next = Number(m[2]) + 1;
  if (next > 99) return null;
  return `${m[1]}${String(next).padStart(2, "0")}${m[3]}${m[4]}`.toUpperCase();
}
