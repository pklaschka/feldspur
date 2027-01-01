/**
 * Maintaining sources and devices (`apps/desktop/src/main/material/sources.ts`, `devices.ts`, `page-images.ts`,
 * `follow-ups.ts`): remove, assign to another device, merge devices, join images into a page, detect follow-up
 * recordings. Checked against the main process, without UI.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectStore } from "@feldspur/core";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { createDiaryEntry, patchDiaryEntry } from "../../src/main/diary/diary.ts";
import { mergeDevices, removeDevice, setDevicePerson } from "../../src/main/material/devices.ts";
import { linkFollowUps, setFollows } from "../../src/main/project/follow-ups.ts";
import { setMainImage, setSourceKind, setSourcesKind } from "../../src/main/diary/page-images.ts";
import { moveSource, moveSources, removeSource, removeSources } from "../../src/main/material/sources.ts";
import { getSessionView } from "../../src/main/view/view.ts";

let folder: string;
let store: ProjectStore;
let shaCount = 0;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "feldspur-src-"));
  store = ProjectStore.create(join(folder, "t.feldspur"), { projectName: "Test" });
});
afterEach(() => {
  store.close();
  rmSync(folder, { recursive: true, force: true });
});

describe("Maintaining sources", () => {
  it("tells the UI what each position rests on as a kind", () => {
    const { session, a1, a2, p1, g1 } = seed();
    setFollows(store, a2.id, a1.id);
    // When: the view is built
    const basisOf = Object.fromEntries(
      getSessionView(store, session.id).sources.map((source) => [source.id, source.placementBasisKind]),
    );
    // Then: evidence gives its kind, a follow-up recording says so, and what has no position has no basis
    expect(basisOf[a1.id]).toBe("metadata");
    expect(basisOf[a2.id]).toBe("follows");
    expect(basisOf[p1.id]).toBeNull();
    expect(basisOf[g1.id]).toBeNull();
  });

  it("removes a source and the device that is then empty", () => {
    const { session, p1b, diaryB } = seed();
    // When: the only page of a diary is removed, the diary is gone too
    removeSource(store, p1b.id);
    expect(store.listSources(session.id).some((source) => source.id === p1b.id)).toBe(false);
    expect(store.listDevices(session.id).some((device) => device.id === diaryB.id)).toBe(false);
  });

  it("moves a source into another or a new device", () => {
    const { session, p1b, diaryA } = seed();
    // When: the page is moved into another diary, it belongs there
    moveSource(store, p1b.id, diaryA.id);
    expect(store.getSource(p1b.id).deviceId).toBe(diaryA.id);
    // When: it is moved into a new device, the device carries the name
    moveSource(store, p1b.id, { newLabel: "Feldnotizen" });
    const dev = store.getDevice(store.getSource(p1b.id).deviceId!);
    expect(dev.label).toBe("Feldnotizen");
    // When: the name is empty, the app rejects it
    expect(() => moveSource(store, p1b.id, { newLabel: "  " })).toThrow("main/sources.deviceNameMissing");
    // Then: the empty old diary is gone
    expect(
      store
        .listDevices(session.id)
        .map((device) => device.label)
        .sort(),
    ).toEqual(["Feldnotizen", "GoPro", "Rekorder", "Tagebuch"]);
  });

  it("takes several files out as one step, and undo brings them all back", () => {
    // Given: the recorder's three files
    const { session, rec, a1, a2, a3 } = seed();

    // When: all three go at once
    store.history.record("Dateien aus dem Einsatz genommen: 3", () => removeSources(store, [a1.id, a2.id, a3.id]));

    // Then: they and their empty device are gone
    expect(store.listSources(session.id).filter((source) => source.deviceId === rec.id)).toHaveLength(0);
    expect(store.listDevices(session.id).some((device) => device.id === rec.id)).toBe(false);

    // When: undone once, everything is back
    store.history.undo();
    expect(store.listSources(session.id).filter((source) => source.deviceId === rec.id)).toHaveLength(3);
  });

  it("puts several files under one new device, or an existing one", () => {
    const { session, g1, g2, rec, a3 } = seed();

    // When: both videos and a recording go to a new device, it is created once and takes all three
    moveSources(store, [g1.id, g2.id, a3.id], { newLabel: "Leihkamera" });
    const devices = store.listDevices(session.id).filter((device) => device.label === "Leihkamera");
    expect(devices).toHaveLength(1);
    for (const id of [g1.id, g2.id, a3.id]) expect(store.getSource(id).deviceId).toBe(devices[0]!.id);
    // Then: the GoPro, left empty, is gone
    expect(store.listDevices(session.id).some((device) => device.label === "GoPro")).toBe(false);

    // When: they are moved to the recorder, they belong to it
    moveSources(store, [g1.id, g2.id], rec.id);
    expect(store.getSource(g2.id).deviceId).toBe(rec.id);

    // When: nothing is chosen, the app says so
    expect(() => moveSources(store, [], rec.id)).toThrow("main/sources.nothingChosen");
  });

  it("merges devices and passes on the reference", () => {
    const { session, rec, gopro, g1 } = seed();
    // When: the recorder is merged into the GoPro, all sources belong to the GoPro, and it becomes the reference clock
    mergeDevices(store, rec.id, gopro.id);
    expect(store.getSource(g1.id).deviceId).toBe(gopro.id);
    expect(store.listSources(session.id).filter((source) => source.deviceId === gopro.id)).toHaveLength(5);
    expect(store.getDevice(gopro.id).isReference).toBe(true);
    // When: a device is to be merged with itself, the app rejects it
    expect(() => mergeDevices(store, gopro.id, gopro.id)).toThrow();
  });

  it("takes a device out of the session with all its files, and undo brings both back", () => {
    // Given: the recorder with three files, among four devices
    const { session, rec } = seed();
    // When: the recorder is taken out in one step
    store.history.record("Gerät aus dem Einsatz genommen", () => removeDevice(store, rec.id));
    // Then: the device and its files are gone, the others stay
    expect(store.listDevices(session.id).map((device) => device.label)).toEqual(["Tagebuch", "Scan", "GoPro"]);
    expect(store.listSources(session.id).map((source) => source.fileName)).not.toContain("REC001.WAV");
    // When: undone
    store.history.undo();
    // Then: both are back
    expect(store.listDevices(session.id).map((device) => device.label)).toContain("Rekorder");
    expect(store.listSources(session.id).filter((source) => source.deviceId === rec.id)).toHaveLength(3);
  });

  it("takes out a device whose page has further images", () => {
    // Given: a second image of the diary page, on the same device
    const { session, diaryA, p1 } = seed();
    const extra = store.addSource({
      sessionId: session.id,
      deviceId: diaryA.id,
      sourceKind: "diary",
      fileName: "S01b.jpg",
      originalPath: "/x",
      sizeBytes: 1,
      sha256: createNextSha256(),
      durationMs: null,
      metadata: {},
    });
    setMainImage(store, extra.id, p1.id);
    // When
    removeDevice(store, diaryA.id);
    // Then
    expect(store.listDevices(session.id).map((device) => device.label)).toEqual(["Rekorder", "Scan", "GoPro"]);
  });

  it("names who carried a device, with the short label for the room", () => {
    // Given: a researcher without a short label of their own
    const { session, gopro } = seed();
    const person = store.addPerson({ name: "Testperson B" });
    // When: the GoPro is theirs
    setDevicePerson(store, gopro.id, person.id);
    // Then: the view names them with their initials
    const getDeviceView = () => getSessionView(store, session.id).allDevices.find((device) => device.id === gopro.id)!;
    expect(getDeviceView()).toMatchObject({ personId: person.id, personName: "Testperson B", personShort: "TB" });
    // When: nobody carries it
    setDevicePerson(store, gopro.id, null);
    // Then
    expect(getDeviceView()).toMatchObject({ personId: null, personName: "", personShort: "" });
    // A person who does not exist cannot be named.
    expect(() => setDevicePerson(store, gopro.id, "nobody")).toThrow("core/db.notFound");
  });

  it("joins images into a page", () => {
    const { p1, p1b, a1, diaryA } = seed();
    // When: an image is attached to a page, it becomes a diary and goes into the same device
    setMainImage(store, p1b.id, p1.id);
    expect(store.getSource(p1b.id)).toMatchObject({ mainImageId: p1.id, deviceId: diaryA.id, sourceKind: "diary" });
    // When: a page is to be attached to itself or audio to a page, the app rejects it
    expect(() => setMainImage(store, p1.id, p1b.id)).toThrow("main/page-images.mainImageOfSelf");
    expect(() => setMainImage(store, a1.id, p1.id)).toThrow("main/page-images.onlyImagesJoin");
    // When: the link is undone, the image stands alone again
    setMainImage(store, p1b.id, null);
    expect(store.getSource(p1b.id).mainImageId).toBeNull();
  });

  it("keeps an image with a framed diary entry from becoming a further image, but lets others join it", () => {
    // Given: an entry framed on the page p1b
    const { p1, p1b, session } = seed();
    const rect = { x: 0, y: 0, width: 1, height: 0.2 };
    store.addDiaryEntry({
      sessionId: session.id,
      notedAtPlainDateTimeMs: null,
      frames: [{ sourceId: p1b.id, scanPageIndex: 0, ...rect }],
    });
    // When: it is attached to another page, the app rejects it and changes nothing
    expect(() => setMainImage(store, p1b.id, p1.id)).toThrow("main/page-images.framedImageAsFurtherImage");
    expect(store.getSource(p1b.id).mainImageId).toBeNull();
    // When: an image without frames joins the framed page, that works
    setMainImage(store, p1.id, p1b.id);
    expect(store.getSource(p1.id).mainImageId).toBe(p1b.id);
  });

  it("keeps a page from becoming a further image when an entry is framed on one of its further images", () => {
    // Given: p1b shows the page p1 as well, and an entry framed on it before the app rejected that
    const { p1, p1b, diaryA, session } = seed();
    setMainImage(store, p1b.id, p1.id);
    const rect = { x: 0, y: 0, width: 1, height: 0.2 };
    store.addDiaryEntry({
      sessionId: session.id,
      notedAtPlainDateTimeMs: null,
      frames: [{ sourceId: p1b.id, scanPageIndex: 0, ...rect }],
    });
    const otherPage = store.addSource({
      sessionId: session.id,
      deviceId: diaryA.id,
      sourceKind: "diary",
      fileName: "S02.jpg",
      originalPath: "/x",
      sizeBytes: 1,
      sha256: createNextSha256(),
      durationMs: null,
      metadata: {},
    });
    // When, Then
    expect(() => setMainImage(store, p1.id, otherPage.id)).toThrow("main/page-images.framedImageAsFurtherImage");
    // Then: detaching the framed image is still possible
    setMainImage(store, p1b.id, null);
    expect(store.getSource(p1b.id).mainImageId).toBeNull();
  });

  it("an attached photo becomes a diary page with a T short label", () => {
    const { p1, session } = seed();
    // Given: a photo F-001 alone on the device Fotos
    const photos = store.addDevice({ sessionId: session.id, label: "Fotos" });
    const file = store.addSource({
      sessionId: session.id,
      deviceId: photos.id,
      sourceKind: "photo",
      originalPath: "/x",
      fileName: "IMG_0001.jpg",
      sizeBytes: 1,
      sha256: createNextSha256(),
      durationMs: null,
      metadata: {},
    });
    expect(file.label).toBe("F-001");
    // When: it is attached to a diary page, it is called T-03 and the empty device is gone
    setMainImage(store, file.id, p1.id);
    expect(store.getSource(file.id)).toMatchObject({ sourceKind: "diary", label: "T-03" });
    expect(store.listDevices(session.id).some((device) => device.id === photos.id)).toBe(false);
  });

  it("detects follow-up recordings by time and by GoPro name, but not across a gap", () => {
    const { session, a1, a2, a3, g1, g2 } = seed();
    // When: follow-up recordings are searched, a2 and g2 count as continuations, a3 after the gap does not
    expect(linkFollowUps(store, session.id)).toBe(2);
    expect(store.getSource(a2.id).continuesSourceId).toBe(a1.id);
    expect(store.getSource(a3.id).continuesSourceId).toBeNull();
    expect(store.getSource(g2.id).continuesSourceId).toBe(g1.id);
    // When: searched again, nothing is added
    expect(linkFollowUps(store, session.id)).toBe(0);
  });

  it("follow-up recordings can be set by hand, without cycles and duplicates", () => {
    const { a1, a2, a3, p1 } = seed();
    // Given: a2 continues a1, a3 continues a2
    setFollows(store, a2.id, a1.id);
    setFollows(store, a3.id, a2.id);
    // When: this would create a cycle, a second continuation or a photo, the app rejects it
    expect(() => setFollows(store, a1.id, a3.id)).toThrow("main/follow-ups.followCycle");
    expect(() => setFollows(store, a3.id, a1.id)).toThrow("main/follow-ups.alreadyFollowed");
    expect(() => setFollows(store, p1.id, a1.id)).toThrow("main/follow-ups.onlyAvFollow");
    // When: the continuation is undone, a3 stands alone
    setFollows(store, a3.id, null);
    expect(store.getSource(a3.id).continuesSourceId).toBeNull();
  });
});

describe("treating an image as a diary page or a photo", () => {
  const exif = { make: "Fairphone", model: "FP5", dateTimeOriginal: "2026:09:14 10:12:34" };

  /** A photographed notebook: phone photo with EXIF, plus another image of the same page. */
  function seedPhoto() {
    const session = store.addSession({ title: "Testmarkt", date: "2026-09-14", place: "", extra: {} });
    const phone = store.addDevice({
      sessionId: session.id,
      label: "Fairphone FP5",
      matchKey: "model:fairphone fp5",
      isReference: true,
      offsetBasis: "reference",
    });
    const base = { sessionId: session.id, originalPath: "/x", sizeBytes: 1, durationMs: null, metadata: { exif } };
    const photo = store.addSource({
      ...base,
      deviceId: phone.id,
      sourceKind: "photo",
      fileName: "IMG_1.jpg",
      sha256: createNextSha256(),
    });
    store.addEvidence({
      sourceId: photo.id,
      evidenceKind: "metadata",
      clock: "device",
      plainDateTimeMs: Date.UTC(2026, 8, 14, 10, 12, 34),
      uncertaintyMs: 1000,
      detail: "EXIF",
    });
    const part = store.addSource({
      ...base,
      deviceId: phone.id,
      sourceKind: "photo",
      fileName: "IMG_2.jpg",
      sha256: createNextSha256(),
    });
    setMainImage(store, part.id, photo.id);
    return { session, phone, photo, part };
  }

  it("a photo becomes a diary page: short label F→T, device diary, empty old device gone, can be undone", () => {
    const { session, phone, photo, part } = seedPhoto();
    expect(store.getSource(photo.id).label).toBe("F-001");
    // When: the photo with the additional image becomes a diary page
    store.history.record("Bildart geändert", () => setSourceKind(store, photo.id, "diary"));
    const page = store.getSource(photo.id);
    // Then: both are called T, are in the new diary, and the empty phone device is gone
    const devices = store.listDevices(session.id);
    expect(devices).toHaveLength(1);
    expect(devices[0]).toMatchObject({ label: "Tagebuch", matchKey: "diary" });
    expect(page).toMatchObject({ sourceKind: "diary", label: "T-01", deviceId: devices[0]!.id });
    expect(store.getSource(part.id)).toMatchObject({ sourceKind: "diary", label: "T-02", deviceId: devices[0]!.id });
    // When: only the additional image is to become a photo, the app rejects it
    expect(() => setSourceKind(store, part.id, "photo")).toThrow("main/page-images.kindFromMainImage");

    // When: undone, everything is as before, the phone is the reference clock again
    expect(store.history.undo()).toBe("Bildart geändert");
    expect(store.getSource(photo.id)).toMatchObject({ sourceKind: "photo", label: "F-001", deviceId: phone.id });
    expect(store.getSource(part.id)).toMatchObject({ sourceKind: "photo", deviceId: phone.id });
    expect(store.getDevice(phone.id).isReference).toBe(true);
  });

  it("several images become diary pages at once; a further image chosen with its page follows it", () => {
    const { session, phone, photo, part } = seedPhoto();
    const base = { sessionId: session.id, originalPath: "/x", sizeBytes: 1, durationMs: null, metadata: {} };
    const other = store.addSource({
      ...base,
      deviceId: phone.id,
      sourceKind: "photo",
      fileName: "IMG_3.jpg",
      sha256: createNextSha256(),
    });

    // When: the page, its further image and another photo are switched together
    setSourcesKind(store, [photo.id, part.id, other.id], "diary");

    // Then: all three are diary pages
    for (const id of [photo.id, part.id, other.id]) expect(store.getSource(id).sourceKind).toBe("diary");
  });

  it("uses an existing diary device", () => {
    const { session, photo } = seedPhoto();
    // Given: there already is a diary device
    const diary = store.addDevice({ sessionId: session.id, label: "Tagebuch", matchKey: "diary" });
    // When: the photo becomes a diary page, it goes there
    setSourceKind(store, photo.id, "diary");
    expect(store.getSource(photo.id).deviceId).toBe(diary.id);
  });

  it("a diary page is positioned only by the noted-at times of its diary entries; as a photo by EXIF again", () => {
    const { session, photo } = seedPhoto();
    const getSourceView = () => getSessionView(store, session.id).sources.find((source) => source.id === photo.id)!;
    // Given: the photo is positioned by its EXIF data
    expect(getSourceView().startPlainDateTimeMs).toBe(Date.UTC(2026, 8, 14, 10, 12, 34));
    // When: it becomes a diary page
    setSourceKind(store, photo.id, "diary");
    // Then: the page stays without a position, because the photo's capture time is not a noted-at time
    expect(getSourceView().startPlainDateTimeMs).toBeNull();
    expect(store.listEvidence(session.id).filter((evidence) => evidence.sourceId === photo.id)).toHaveLength(1);
    // When: an entry with a noted-at time is added, the page is positioned by it and can no longer become a photo
    const diaryEntry = createDiaryEntry(store, photo.id, { x: 0, y: 0, width: 1, height: 1 }).diaryEntry;
    patchDiaryEntry(store, diaryEntry.id, { notedAtPlainTimeString: "14:30" });
    expect(getSourceView().startPlainDateTimeMs).toBe(Date.UTC(2026, 8, 14, 14, 30));
    expect(() => setSourceKind(store, photo.id, "photo")).toThrow(
      expect.objectContaining({
        code: "main/page-images.hasDiaryEntries",
        params: expect.objectContaining({ count: 1 }),
      }),
    );

    // When: the note is deleted and the page becomes a photo again
    store.deleteDiaryEntry(diaryEntry.id);
    setSourceKind(store, photo.id, "photo");
    // Then: it is called F-001 again and is positioned by EXIF
    const back = store.getSource(photo.id);
    expect(back).toMatchObject({ sourceKind: "photo", label: "F-001" }); // F-001 is free again
    // Then: like when collecting, it goes to the device named after the model from the EXIF data
    expect(store.getDevice(back.deviceId!)).toMatchObject({ matchKey: "model:fairphone fp5", label: "Fairphone FP5" });
    expect(getSourceView().startPlainDateTimeMs).toBe(Date.UTC(2026, 8, 14, 10, 12, 34));
  });

  it("a file collected as a diary gets its time evidence back as a photo", () => {
    const { session, diaryA } = seed();
    // Given: an image with a time of day in its name was collected as a diary page
    const scan = store.addSource({
      sessionId: session.id,
      deviceId: diaryA.id,
      sourceKind: "diary",
      originalPath: "/x",
      fileName: "pics_20260914_101500.png",
      sizeBytes: 1,
      sha256: createNextSha256(),
      durationMs: null,
      metadata: {},
    });
    // When: it becomes a photo
    setSourceKind(store, scan.id, "photo");
    // Then: it is called F-001, is with the photos, and the time from the name counts as evidence
    const source = store.getSource(scan.id);
    expect(source.label).toBe("F-001");
    expect(store.getDevice(source.deviceId!).label).toMatch(/^Fotos/);
    expect(store.getDevice(diaryA.id).id).toBe(diaryA.id); // still has S01.jpg
    const evidences = store.listEvidence(session.id).filter((evidence) => evidence.sourceId === scan.id);
    expect(evidences.map((evidence) => evidence.evidenceKind)).toEqual(["filename"]);
  });

  it("only photos and diary pages can be switched", () => {
    const { a1 } = seed();
    expect(() => setSourceKind(store, a1.id, "diary")).toThrow("main/page-images.onlyImagesSwitch");
  });
});

/** Made-up session: recorder with three split files, two diaries, a GoPro. */
function seed() {
  const session = store.addSession({ title: "Testmarkt", date: "2026-09-14", place: "", extra: {} });
  const rec = store.addDevice({
    sessionId: session.id,
    label: "Rekorder",
    isReference: true,
    offsetBasis: "reference",
  });
  const diaryA = store.addDevice({ sessionId: session.id, label: "Tagebuch" });
  const diaryB = store.addDevice({ sessionId: session.id, label: "Scan" });
  const gopro = store.addDevice({ sessionId: session.id, label: "GoPro" });
  const base = { sessionId: session.id, originalPath: "/x", sizeBytes: 1, metadata: {} };
  const addAudio = (fileName: string, durationMs: number) =>
    store.addSource({
      ...base,
      deviceId: rec.id,
      sourceKind: "audio",
      fileName,
      sha256: createNextSha256(),
      durationMs,
    });
  const a1 = addAudio("REC001.WAV", 3_600_000);
  const a2 = addAudio("REC002.WAV", 3_600_000);
  const a3 = addAudio("REC003.WAV", 1_200_000);
  // The recorder writes the start of every file; a3 has a gap (restarted).
  for (const [src, hours] of [
    [a1, 9],
    [a2, 10],
    [a3, 11.5],
  ] as const) {
    store.addEvidence({
      sourceId: src.id,
      evidenceKind: "metadata",
      clock: "device",
      plainDateTimeMs: Date.UTC(2026, 8, 14, Math.floor(hours), (hours % 1) * 60),
      uncertaintyMs: 1000,
      detail: "Metadaten",
    });
  }
  const addPage = (fileName: string, deviceId: string) =>
    store.addSource({ ...base, deviceId, sourceKind: "diary", fileName, sha256: createNextSha256(), durationMs: null });
  const p1 = addPage("S01.jpg", diaryA.id);
  const p1b = addPage("Scan_0007.jpg", diaryB.id);
  const g1 = store.addSource({
    ...base,
    deviceId: gopro.id,
    sourceKind: "video",
    fileName: "GX010042.MP4",
    sha256: createNextSha256(),
    durationMs: 500_000,
  });
  const g2 = store.addSource({
    ...base,
    deviceId: gopro.id,
    sourceKind: "video",
    fileName: "GX020042.MP4",
    sha256: createNextSha256(),
    durationMs: 200_000,
  });
  return { session, rec, diaryA, diaryB, gopro, a1, a2, a3, p1, p1b, g1, g2 };
}

function createNextSha256() {
  return (++shaCount).toString(16).padStart(64, "0");
}
