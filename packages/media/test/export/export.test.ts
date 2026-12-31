/**
 * Export step from start to end (`packages/media/src/export/export.ts`): a field day generated with FFmpeg is
 * collected, aligned and exported; the files in the session's export folder are checked. The larger part runs only
 * if ffmpeg is available.
 */
import { getDeviceTracks } from "../../src/montage/montage-shots.ts";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ReusableFileKeys, toPlainTimeString, ProjectStore } from "@feldspur/core";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { analyzeSession } from "../../src/analysis/analyze.ts";
import { exportSession } from "../../src/export/export.ts";
import { getMontagePreview } from "../../src/montage/montage-preview.ts";
import { applyImport, scanPaths } from "../../src/import/import.ts";
import { createSessionTranscript } from "../../src/session-transcript/session-transcript.ts";
import { unzip } from "./documents/xlsx.test.ts";
import { hasFFmpeg, makeDiaryPage, makePhoto, makeSyncDay, makeSyncVideo, SMALL } from "../fixtures.ts";
import { formatEntryText, formatTimeMark } from "../../src/session-transcript/session-transcript-model.shared.ts";

describe("Time marks", () => {
  it.each`
    videoTimeMs  | mark
    ${0}         | ${"#00:00:00-0#"}
    ${86_000}    | ${"#00:01:26-0#"}
    ${192_940}   | ${"#00:03:12-9#"}
    ${3_723_450} | ${"#01:02:03-5#"}
  `("$videoTimeMs ms becomes $mark (MAXQDA, with tenth of a second)", ({ videoTimeMs, mark }) => {
    expect(formatTimeMark(videoTimeMs)).toBe(mark);
  });
});

describe.skipIf(!hasFFmpeg())("Export of a generated field day", () => {
  let folder: string;
  let store: ProjectStore;
  let sessionId: string;
  const findSource = (fileName: string) => store.listSources(sessionId).find((source) => source.fileName === fileName)!;

  // Given: an aligned market day with diary entry (10:12), photo, second video and a transcription line
  beforeAll(async () => {
    folder = mkdtempSync(join(tmpdir(), "feldspur-export-"));
    const rawFolder = join(folder, "roh");
    makeSyncDay(rawFolder);
    makeDiaryPage(join(rawFolder, "Tagebuch_S01.jpg"), 1);
    makePhoto(join(rawFolder, "IMG_20260914_101630.jpg"), "0x8a4fbf");
    // Second camera (phone) runs at the same time as the first camera clip: time of day from the file name.
    makeSyncVideo(join(rawFolder, "VID_20260914_101605.mp4"), { seconds: 15 });
    store = ProjectStore.open(":memory:");
    sessionId = store.addSession({ title: "Testmarkt", date: "2026-09-14", extra: { DOI: "10.0000/beispiel" } }).id;
    applyImport(store, sessionId, await scanPaths([rawFolder]));
    store.setReferenceDevice(findSource("ZOOM0001.m4a").deviceId!);
    await analyzeSession(store, sessionId);
    for (const anchor of store.listAnchors(sessionId).filter((proposedAnchor) => proposedAnchor.proposed))
      store.confirmAnchor(anchor.id);
    // Diary: entry noted at 10:12 (before the first recording), lookback 15 min before.
    store.addDiaryEntry({
      sessionId,
      frames: [{ sourceId: findSource("Tagebuch_S01.jpg").id, scanPageIndex: 0, x: 0, y: 0, width: 1, height: 0.5 }],
      notedAtPlainDateTimeMs: Date.UTC(2026, 8, 14, 10, 12),
      diaryEntryMode: "short",
      shortText: "Ankunft, Stände bauen auf",
    });
    store.addTranscriptLine({
      sourceId: findSource("ZOOM0001.m4a").id,
      atMediaMs: 10_000,
      speaker: "B1",
      text: "Wie lange schon?",
    });
  });
  afterAll(() => {
    store?.close();
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  it("orders card, episodes, transcription and photos by time of day", () => {
    // When: the session transcript is built by episodes
    const sessionTranscript = createSessionTranscript(store, sessionId, { montageMode: "episodes" });
    // Then: card with diary at the front, transcription and photo at their time of day in the episode
    expect(sessionTranscript.episodes).toBe(true);
    const lines = sessionTranscript.entries.map(formatEntryText);
    // Diary before the first recording: its own card at the very front.
    expect(lines[0]).toMatch(/^#00:00:00-0# Uhrzeit .*Zwischentafel/);
    expect(lines.find((textLine) => textLine.includes("Tagebuch"))).toMatch(
      /^#00:00:00-0# Uhrzeit 10:12 \(notiert, bezieht sich auf ca\. 09:57–10:12\)/,
    );
    const episode = sessionTranscript.plan.segments.find((segment) => segment.kind === "episode")!;
    expect(toPlainTimeString(episode.startPlainDateTimeMs)).toBe("10:15:00");
    const line = sessionTranscript.entries.find((entry) => entry.kind === "line")!;
    expect(line.montageMs).toBe(episode.montageStartMs + 10_000);
    expect(formatEntryText(line)).toContain("Uhrzeit 10:15:10 · B1: Wie lange schon?");
    // Photo in the middle of the episode at its time of day.
    const photo = sessionTranscript.entries.find((entry) => entry.kind === "photo")!;
    expect(photo.montageMs).toBe(episode.montageStartMs + 90_000);
    expect(sessionTranscript.entries.at(-1)!.montageMs).toBe(sessionTranscript.plan.durationMs);
  });

  it("runs in real time without any request and names no episodes", () => {
    // When: the session transcript is built without any request
    const sessionTranscript = createSessionTranscript(store, sessionId);
    // Then: real time without episodes, video time follows the time of day
    expect(sessionTranscript.plan.montageMode).toBe("realtime");
    expect(sessionTranscript.episodes).toBe(false);
    expect(sessionTranscript.header.montageModeLabel).toBe("Echtzeit");
    const lines = sessionTranscript.entries.map(formatEntryText);
    expect(lines.some((textLine) => /Episode|Zwischentafel|Zwischenzeit/.test(textLine))).toBe(false);
    // Video time = time of day from the first event (diary 10:12, noted).
    const line = sessionTranscript.entries.find((entry) => entry.kind === "line")!;
    const first = sessionTranscript.plan.segments[0]!.startPlainDateTimeMs;
    expect(formatEntryText(line)).toContain("Uhrzeit 10:15:10 · B1: Wie lange schon?");
    expect(sessionTranscript.plan.toMontageMs(first + 60_000)).toBe(60_000);
    // When: episodes are named, then the real-time montage stays the same length, only with episode lines
    const named = createSessionTranscript(store, sessionId, { episodes: true });
    expect(named.plan.durationMs).toBe(sessionTranscript.plan.durationMs);
    expect(named.entries.some((entry) => entry.kind === "episode")).toBe(true);
    expect(named.header.montageId).not.toBe(sessionTranscript.header.montageId);
  });

  it("writes video, session transcript and companion log", { timeout: 180_000 }, async () => {
    // When: exported with device tracks
    const out = join(folder, "export");
    const result = await exportSession(store, sessionId, out, { deviceTracks: true, format: SMALL });
    // Then: four files; image and audio the same length; mix and one audio track per device; .docx, variables and log
    // readable
    expect(result.files).toEqual([
      "2026-09-14_Testmarkt.docx",
      "2026-09-14_Testmarkt_Variablen.xlsx",
      "2026-09-14_Testmarkt_Begleitprotokoll.csv",
      "2026-09-14_Testmarkt.mp4",
    ]);
    const probe = JSON.parse(
      execFileSync("ffprobe", [
        "-v",
        "error",
        "-show_entries",
        "format=duration:stream=codec_type,duration",
        "-show_chapters",
        "-of",
        "json",
        join(out, result.files[3]!),
      ]).toString(),
    ) as { format: { duration: string }; streams: { codec_type: string; duration: string }[]; chapters: unknown[] };
    const probedDurationMs = Number(probe.format.duration) * 1000;
    expect(Math.abs(probedDurationMs - result.durationMs)).toBeLessThan(120);
    const [videoDurationMs, audioDurationMs] = ["video", "audio"].map(
      (codecType) => Number(probe.streams.find((stream) => stream.codec_type === codecType)!.duration) * 1000,
    );
    // Image and audio stay in line.
    expect(Math.abs(videoDurationMs! - audioDurationMs!)).toBeLessThan(80);
    // Real time without episodes: no chapters.
    expect(probe.chapters.length).toBe(0);
    // Audio tracks: first the mix as default, then one track per device, all as long as the image.
    // MP4 stores the track name as handler_name; VLC and editing programs show it.
    const tracks = JSON.parse(
      execFileSync("ffprobe", [
        "-v",
        "error",
        "-select_streams",
        "a",
        "-show_entries",
        "stream=duration:stream_tags=title,handler_name:stream_disposition=default",
        "-of",
        "json",
        join(out, result.files[3]!),
      ]).toString(),
    ) as { streams: { duration: string; tags: { handler_name?: string }; disposition: { default: number } }[] };
    const devices = getDeviceTracks(createSessionTranscript(store, sessionId));
    expect(devices.length).toBeGreaterThanOrEqual(2);
    expect(devices[0]!.title).toBe(store.listDevices(sessionId).find((device) => device.isReference)!.label);
    expect(tracks.streams.map((stream) => stream.tags.handler_name)).toEqual([
      "Mischung aller Geräte",
      ...devices.map((device) => device.title),
    ]);
    expect(tracks.streams.map((stream) => stream.disposition.default)).toEqual([1, ...devices.map(() => 0)]);
    for (const stream of tracks.streams)
      expect(Math.abs(Number(stream.duration) * 1000 - videoDurationMs!)).toBeLessThan(80);
    const docx = readFileSync(join(out, result.files[0]!));
    expect(docx.subarray(0, 2).toString()).toBe("PK");
    const variablesSheetXml = unzip(readFileSync(join(out, result.files[1]!)))["xl/worksheets/sheet1.xml"]!;
    expect(variablesSheetXml).toContain(">Dokumentname<");
    expect(variablesSheetXml).toContain(">2026-09-14_Testmarkt<");
    const csv = readFileSync(join(out, result.files[2]!), "utf8");
    expect(csv.split("\r\n")[0]).toContain("Kurzzeichen;Art;Datei");
    expect(csv).toContain("ZOOM0001.m4a");
  });

  it("clears away video, viewer and edit list of an earlier export if they are missing this time (#227)", async () => {
    // Given: the folder contains video, viewer and edit list of an earlier export and a foreign file
    const out = join(folder, "without-video");
    mkdirSync(out, { recursive: true });
    const earlierExportFiles = [
      "2026-09-14_Testmarkt.mp4",
      "2026-09-14_Testmarkt.html",
      "2026-09-14_Testmarkt_Resolve.fcpxml",
    ];
    for (const fileName of [...earlierExportFiles, "eigene-notiz.txt"]) writeFileSync(join(out, fileName), "alt");
    // When: exported without video and without edit list
    const result = await exportSession(store, sessionId, out, {
      video: false,
      previousExport: { files: earlierExportFiles, reusableFileKeys: ReusableFileKeys.parse({}), fileStamps: {} },
    });
    // Then: only the new files and the foreign file are in the folder
    expect(readdirSync(out).sort()).toEqual([...result.files, "eigene-notiz.txt"].sort());
  });

  it(
    "writes the forms of diary entries as the room “Transkription” says they appear",
    { timeout: 180_000 },
    async () => {
      // Given: one entry of each form with a scan, one noted without a time
      const frame = {
        sourceId: findSource("Tagebuch_S01.jpg").id,
        scanPageIndex: 0,
        x: 0,
        y: 0.5,
        width: 1,
        height: 0.2,
      } as const;
      const notedAtPlainDateTimeMs = Date.UTC(2026, 8, 14, 10, 13);
      const texts = { shortText: "Die Kurzfassung", fullText: "Der ganze Wortlaut" };
      const added = [
        { diaryEntryMode: "scan", notedAtPlainDateTimeMs },
        { diaryEntryMode: "short", notedAtPlainDateTimeMs },
        { diaryEntryMode: "full", notedAtPlainDateTimeMs },
        { diaryEntryMode: "full", notedAtPlainDateTimeMs: null, fullText: "Nie notiert, wann" },
      ] as const;
      const diaryEntries = added.map((entry) =>
        store.addDiaryEntry({ sessionId, frames: [frame], ...texts, ...entry }),
      );
      const countImages = (xml: string) => xml.match(/<pic:pic\b/g)?.length ?? 0;
      const out = join(folder, "formen");
      const readDocx = (files: readonly string[]) =>
        unzip(
          readFileSync(
            join(
              out,
              files.find((file) => file.endsWith(".docx"))!,
            ),
          ),
        )["word/document.xml"]!;
      // When: exported as .docx and as viewer
      const { files } = await exportSession(store, sessionId, out, { format: SMALL, viewer: true });
      const docx = readDocx(files);
      const html = readFileSync(
        join(
          out,
          files.find((file) => file.endsWith("Testmarkt.html"))!,
        ),
        "utf8",
      );
      for (const diaryEntry of diaryEntries) store.deleteDiaryEntry(diaryEntry.id);
      const docxWithoutThem = readDocx((await exportSession(store, sessionId, out, { video: false })).files);
      // Then: “Nur Scan” writes no text, even one typed earlier; the other two their text; each has its scan
      for (const document of [docx, html]) {
        expect(document).toContain("nur Scan");
        expect(document.split("Kurzform: Die Kurzfassung")).toHaveLength(2);
        expect(document.split("Volltext: Der ganze Wortlaut")).toHaveLength(2);
        // An entry without a time does not appear at all.
        expect(document).not.toContain("Nie notiert, wann");
      }
      expect(countImages(docx) - countImages(docxWithoutThem)).toBe(3);
    },
  );

  it("reports the files in order, done only once they are in the folder (#199)", async () => {
    const out = join(folder, "liste");
    const seen: { name: string; state: string; there: boolean }[][] = [];
    // When: exported with montage video, LIESMICH and checksum list
    const result = await exportSession(store, sessionId, out, {
      format: SMALL,
      readme: true,
      manifest: true,
      onFiles: (list) => seen.push(list.map((file) => ({ ...file, there: existsSync(join(out, file.name)) }))),
    });
    // Then: at the start everything is pending, at the end everything is done, in the same order as the result
    expect(seen[0]!.every((file) => file.state === "pending")).toBe(true);
    expect(seen.at(-1)!.map((file) => file.name)).toEqual(result.files);
    expect(seen.at(-1)!.every((file) => file.state === "done")).toBe(true);
    // And: every file reported as done was already in the folder by then, and at most one is created at a time
    for (const list of seen) {
      expect(list.filter((file) => file.state === "done").every((file) => file.there)).toBe(true);
      expect(list.filter((file) => file.state === "active").length).toBeLessThanOrEqual(1);
    }
  });

  it("cancels with a abortSignal aborted beforehand, without writing anything", async () => {
    // When: exported with an already aborted signal
    const out = join(folder, "abgebrochen");
    await expect(exportSession(store, sessionId, out, { abortSignal: AbortSignal.abort() })).rejects.toMatchObject({
      name: "AbortError",
    });
    // Then: cancellation, and the folder is not created at all
    expect(existsSync(out)).toBe(false);
  });

  it("terminates ffmpeg on cancellation and keeps finished segments", { timeout: 180_000 }, async () => {
    const out = join(folder, "mittendrin");
    const cacheFolder = join(folder, "zwischenspeicher");
    const controller = new AbortController();
    const chunk = /^[0-9a-f]{40}\.mp4$/;
    // When: cancelled as soon as the first segment is done
    const cancelledExport = exportSession(store, sessionId, out, {
      cacheFolder,
      abortSignal: controller.signal,
      // Cancel as soon as the first segment is done in the cache (the others are then still rendering).
      onProgress: (step) => {
        if (
          step === "montageVideo" &&
          existsSync(cacheFolder) &&
          readdirSync(cacheFolder).some((fileName) => chunk.test(fileName))
        )
          controller.abort();
      },
    });
    // Then: cancellation, the files finished before are whole, nothing of the video, finished segments in the cache
    await expect(cancelledExport).rejects.toMatchObject({ name: "AbortError" });
    expect(readdirSync(out).sort()).toEqual([
      "2026-09-14_Testmarkt.docx",
      "2026-09-14_Testmarkt_Begleitprotokoll.csv",
      "2026-09-14_Testmarkt_Variablen.xlsx",
    ]);
    expect(readdirSync(cacheFolder).filter((fileName) => chunk.test(fileName)).length).toBeGreaterThan(0);
  });

  it("shows simultaneous videos side by side and mixes the audio of all devices", () => {
    // When: the montage is planned
    const sessionTranscript = createSessionTranscript(store, sessionId);
    const twoVideoShot = getMontagePreview(sessionTranscript).shots.find((shot) => shot.videos.length === 2)!;
    // Then: two simultaneous videos side by side, audio from three devices, reference first
    expect(twoVideoShot.videos.map((video) => video.label).join(" | ")).toMatch(/V-0\d .* \| V-0\d /);
    // Main audio first (reference device), then the cameras.
    expect(twoVideoShot.audios[0]!.sourceId).toBe(findSource("ZOOM0001.m4a").id);
    expect(twoVideoShot.audios.length).toBe(3);
  });

  it("plans the montage for viewing in the app like the video", () => {
    // When: the montage is planned for viewing in the app
    const sessionTranscript = createSessionTranscript(store, sessionId);
    const preview = getMontagePreview(sessionTranscript);
    // Then: as long as the video, without gaps, with audio from real sources and a montage ID
    expect(preview.durationMs).toBeCloseTo(sessionTranscript.plan.durationMs, -2);
    let expectedFromMs = 0;
    for (const shot of preview.shots) {
      expect(shot.fromMontageMs).toBeCloseTo(expectedFromMs, 6);
      expectedFromMs = shot.toMontageMs;
    }
    const episodeShot = preview.shots.find((shot) => shot.kind === "episode" && shot.audios.length)!;
    expect(
      sessionTranscript.timelineInput.sources.some((source) => source.id === episodeShot.audios[0]!.sourceId),
    ).toBe(true);
    expect(preview.header.montageId).toMatch(/^FS-[2-9A-Z]{4}-[2-9A-Z]{4}$/);
    // The video carries the first two blocks, the session transcript all three.
    expect(sessionTranscript.header.montageId).toMatch(/^FS-[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{4}$/);
    expect(sessionTranscript.header.montageId.startsWith(`${preview.header.montageId}-`)).toBe(true);
  });

  it("writes an edit list for DaVinci Resolve", async () => {
    // When: only the edit list for Resolve is exported by episodes
    const out = join(folder, "resolve");
    const result = await exportSession(store, sessionId, out, { video: false, resolve: true, montageMode: "episodes" });
    // Then: gapless main track, transcription as markers, episodes as chapters, no stills
    expect(result.files).toContain("2026-09-14_Testmarkt_Episoden.docx");
    const name = result.files.find((file) => file.endsWith(".fcpxml"))!;
    const xml = readFileSync(join(out, name), "utf8");
    if (process.env.FELDSPUR_FCPXML_KEEP) writeFileSync(process.env.FELDSPUR_FCPXML_KEEP, xml);
    expect(xml).toContain('<fcpxml version="1.9">');
    // Gapless: every element of the main track begins where the previous one ends.
    const spine = [...xml.matchAll(/^ {8}<(?:asset-clip|gap) [^>]*offset="([^"]+)"[^>]*duration="([^"]+)"/gm)];
    const toFrames = (duration: string) => (duration === "0s" ? 0 : Number(duration.replace("/25s", "")));
    let expectedFrame = 0;
    for (const [, offset, duration] of spine) {
      expect(toFrames(offset!)).toBe(expectedFrame);
      expectedFrame += toFrames(duration!);
    }
    expect(expectedFrame).toBe(Math.round(result.durationMs / 40));
    expect(xml).toContain('srcEnable="video"');
    expect(xml).toMatch(/<marker [^>]*value="[^"]*B1: Wie lange schon\?"/);
    expect(xml).toMatch(/<chapter-marker [^>]*Episode 1/);
    // No more stills: photos and scans are in the session transcript.
    expect(xml).not.toMatch(/\.jpg"/);
  });

  it.each`
    height  | frames | format
    ${720}  | ${25}  | ${'<format id="r1" name="FFVideoFormat720p25" frameDuration="1/25s" width="1280" height="720"/>'}
    ${1080} | ${30}  | ${'<format id="r1" name="FFVideoFormat1080p30" frameDuration="1/30s" width="1920" height="1080"/>'}
    ${360}  | ${10}  | ${'<format id="r1" frameDuration="1/10s" width="640" height="360"/>'}
  `(
    "edit list at $height p with $frames frames/s: sequence in the same format, times in these frames",
    async ({ height, frames, format }: { height: number; frames: number; format: string }) => {
      const out = join(folder, `resolve-${height}`);
      const result = await exportSession(store, sessionId, out, {
        video: false,
        resolve: true,
        format: { height, fps: frames, quality: "balanced" },
      });
      const xml = readFileSync(
        join(
          out,
          result.files.find((file) => file.endsWith(".fcpxml"))!,
        ),
        "utf8",
      );
      expect(xml).toContain(format);
      const spine = [...xml.matchAll(/^ {8}<(?:asset-clip|gap) [^>]*duration="([^"]+)"/gm)];
      const total = spine.reduce(
        (frameSum, [, len]) => frameSum + (len === "0s" ? 0 : Number(len!.replace(`/${frames}s`, ""))),
        0,
      );
      expect(total).toBe(Math.round((result.durationMs * frames) / 1000));
    },
  );
  // This is how the handbook puts it (section “Montage-ID”): blocks 1 and 2 depend on the time structure, block 3 on
  // the text.
  it("montage ID: text changes only the third block, position and sources also the first two", () => {
    const getHeader = (montageMode?: "episodes") => createSessionTranscript(store, sessionId, { montageMode }).header;
    // Given: the session's ID, it stays the same when computed again
    const before = getHeader();
    expect(getHeader().montageId).toBe(before.montageId);
    expect(before.montageId.slice(0, 12)).toBe(before.montageVideoId);
    const getText = (id: string) => id.slice(13);

    // When: transcription, diary text and details are changed, then each time a new text block, the montage stays
    const seen = new Set([before.montageId]);
    const getChanged = () => {
      const transcriptHeader = getHeader();
      expect(transcriptHeader.montageVideoId).toBe(before.montageVideoId);
      expect(seen.has(transcriptHeader.montageId)).toBe(false);
      seen.add(transcriptHeader.montageId);
    };
    const line = store.addTranscriptLine({
      sourceId: findSource("ZOOM0001.m4a").id,
      atMediaMs: 12_000,
      text: "Seit sieben.",
    });
    getChanged();
    const diaryEntry = store.listDiaryEntries(sessionId)[0]!;
    store.updateDiaryEntry(diaryEntry.id, { shortText: "Ankunft, die Stände bauen auf" });
    getChanged();
    const session = store.getSession(sessionId);
    store.updateSession(sessionId, { extra: { DOI: "10.0000/anders" } });
    getChanged();
    // When: everything is reset, then exactly the old ID applies again
    store.deleteTranscriptLine(line.id);
    store.updateDiaryEntry(diaryEntry.id, { shortText: diaryEntry.shortText });
    store.updateSession(sessionId, { extra: session.extra });
    expect(getHeader().montageId).toBe(before.montageId);

    // When: a photo lies one second later, then the first two blocks change (and the text with them)
    const photo = findSource("IMG_20260914_101630.jpg");
    const evidences = store.listEvidence(sessionId).filter((evidence) => evidence.sourceId === photo.id);
    expect(evidences.length).toBeGreaterThan(0);
    for (const evidence of evidences) store.updateEvidenceTime(evidence.id, evidence.plainDateTimeMs + 1_000);
    expect(getHeader().montageVideoId).not.toBe(before.montageVideoId);
    expect(getText(getHeader().montageId)).not.toBe(getText(before.montageId));
    for (const evidence of evidences) store.updateEvidenceTime(evidence.id, evidence.plainDateTimeMs);
    expect(getHeader().montageId).toBe(before.montageId);

    // When: montaged by episodes instead of in real time, then the montage is new as well
    expect(getHeader("episodes").montageVideoId).not.toBe(before.montageVideoId);
  });
});
