/**
 * Original files (`apps/desktop/src/main/originals/originals.ts`): find moved originals again and relink only with a matching
 * checksum, plus the check before the export.
 */
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectStore } from "@feldspur/core";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { getSessionView } from "../../src/main/view/view.ts";
import {
  checkOriginals,
  findUnreachableSourcesForAnalysis,
  relinkDuplicates,
  relinkFile,
  searchOriginals,
} from "../../src/main/originals/originals.ts";

let folder: string;
let store: ProjectStore;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "feldspur-orig-"));
  store = ProjectStore.create(join(folder, "t.feldspur"), { projectName: "Test" });
});
afterEach(() => {
  store.close();
  rmSync(folder, { recursive: true, force: true });
});

describe("relinking originals", () => {
  it("detects a moved folder and relinks it without collecting again", async () => {
    const { session, audio, photo } = seed();
    // Given: the folder with audio and photo was renamed
    renameSync(join(folder, "alt"), join(folder, "new"));

    // Then: both are missing, the export is blocked and the analysis cannot get at the audio
    const sessionView = getSessionView(store, session.id);
    expect(sessionView.sources.map((source) => source.file)).toEqual(["missing", "missing"]);
    expect((await checkOriginals(store, session.id, { video: false })).blocking).toEqual([photo.id]);
    expect((await checkOriginals(store, session.id, { video: true })).blocking).toHaveLength(2);
    expect(findUnreachableSourcesForAnalysis(store, session.id).has(audio.id)).toBe(true);

    // When: searching the new folder, both are relinked
    const searchResult = await searchOriginals(store, session.id, join(folder, "new"));
    expect(searchResult.relinked).toHaveLength(2);
    expect(store.getSource(audio.id).originalPath).toBe(join(folder, "new", "ZOOM0001.WAV"));
    expect(store.getSource(photo.id).originalPath).toBe(join(folder, "new", "IMG_1.jpg"));
    // Then: the search has already computed the checksums, the view shows “unverändert” (unchanged)
    expect(getSessionView(store, session.id).sources.map((source) => source.file)).toEqual(["ok", "ok"]);
    expect((await checkOriginals(store, session.id, { video: true })).blocking).toEqual([]);

    // Then: it is one step in the change log, with old and new path
    const step = store.history.getChangeLog({ limit: 1 })[0]!;
    expect(step.label).toBe("Originaldateien neu verknüpft: 2");
    expect(step.changes[0]!.before?.original_path).toMatch(/alt/);
    expect(step.changes[0]!.after?.original_path).toMatch(/new/);
    // When: undone, the audio points to the old folder again
    store.history.undo();
    expect(store.getSource(audio.id).originalPath).toBe(join(folder, "alt", "ZOOM0001.WAV"));
  });

  it("does not accept a file with the same name but a different checksum", async () => {
    const { session, audio } = seed();
    // Given: the audio is missing, and elsewhere there is a file with the same name but different content
    rmSync(join(folder, "alt", "ZOOM0001.WAV"));
    mkdirSync(join(folder, "fremd"));
    writeFileSync(join(folder, "fremd", "ZOOM0001.WAV"), "TON"); // same size, different content

    // When: it is chosen individually or via search, the app rejects it and the audio stays open
    await expect(relinkFile(store, audio.id, join(folder, "fremd", "ZOOM0001.WAV"))).rejects.toMatchObject({
      code: "main/originals.notTheOriginal",
      params: { label: audio.label, reason: "checksum", code: "" },
    });
    const searchResult = await searchOriginals(store, session.id, join(folder, "fremd"));
    expect(searchResult.relinked).toEqual([]);
    expect(searchResult.rejected).toEqual([
      { label: audio.label, path: join(folder, "fremd", "ZOOM0001.WAV"), reason: { kind: "checksum" } },
    ]);
    expect(searchResult.stillMissing).toEqual([audio.label]);
    expect(store.getSource(audio.id).originalPath).toBe(join(folder, "alt", "ZOOM0001.WAV"));
  });

  it("links an individually chosen file with a matching checksum", async () => {
    const { audio } = seed();
    // Given: the audio is on a USB stick under another name
    mkdirSync(join(folder, "usb"));
    renameSync(join(folder, "alt", "ZOOM0001.WAV"), join(folder, "usb", "renamed.wav"));
    // When: exactly this file is chosen, it counts as the original
    await relinkFile(store, audio.id, join(folder, "usb", "renamed.wav"));
    expect(store.getSource(audio.id).originalPath).toBe(join(folder, "usb", "renamed.wav"));
    // Then: the file name in the source citation stays the one from collecting
    expect(store.getSource(audio.id).fileName).toBe("ZOOM0001.WAV");
    expect(store.history.getState().undo).toBe("Originaldateien neu verknüpft: 1");
  });

  it("collecting again relinks missing originals and leaves existing ones alone", () => {
    const { audio, photo } = seed();
    // Given: the audio is missing, the photo is there
    rmSync(join(folder, "alt", "ZOOM0001.WAV"));
    // When: copies of both are collected, only the audio is relinked
    const relinkedCount = relinkDuplicates(store, [
      { path: join(folder, "kopie", "ZOOM0001.WAV"), existing: store.getSource(audio.id) },
      { path: join(folder, "kopie", "IMG_1.jpg"), existing: store.getSource(photo.id) },
    ]);
    expect(relinkedCount).toBe(1);
    expect(store.getSource(audio.id).originalPath).toBe(join(folder, "kopie", "ZOOM0001.WAV"));
    expect(store.getSource(photo.id).originalPath).toBe(join(folder, "alt", "IMG_1.jpg"));
  });
});

describe("check before the export", () => {
  it("detects a changed file by its checksum and does not block the export", async () => {
    const { session, audio, photo } = seed();
    // Given: the photo has the same size but different content
    writeFileSync(join(folder, "alt", "IMG_1.jpg"), "BILD"); // same size: only the checksum gives it away
    expect(getSessionView(store, session.id).sources.find((source) => source.id === photo.id)?.file).toBe("unchecked");
    // When: checked before the export, the photo counts as changed, but that does not block
    const checkResult = await checkOriginals(store, session.id, { video: true });
    expect(checkResult.checks.find((check) => check.sourceId === photo.id)?.state).toBe("changed");
    expect(checkResult.checks.find((check) => check.sourceId === audio.id)?.state).toBe("ok");
    expect(checkResult.blocking).toEqual([]);
    expect(checkResult.warnings).toEqual([photo.id]);
    expect(getSessionView(store, session.id).sources.find((sourceView) => sourceView.id === photo.id)?.file).toBe(
      "changed",
    );
  });
});

/** Made-up session: one audio recording and one photo, both as real (small) files. */
function seed() {
  const session = store.addSession({ title: "Testmarkt", date: "2026-09-14", place: "", extra: {} });
  mkdirSync(join(folder, "alt"));
  const add = (fileName: string, content: string, sourceKind: "audio" | "photo") => {
    const originalPath = join(folder, "alt", fileName);
    writeFileSync(originalPath, content);
    return store.addSource({
      sessionId: session.id,
      deviceId: null,
      sourceKind,
      fileName,
      originalPath,
      sizeBytes: Buffer.byteLength(content),
      sha256: createHash("sha256").update(content).digest("hex"),
      durationMs: sourceKind === "audio" ? 1000 : null,
      metadata: {},
    });
  };
  return { session, audio: add("ZOOM0001.WAV", "ton", "audio"), photo: add("IMG_1.jpg", "bild", "photo") };
}
