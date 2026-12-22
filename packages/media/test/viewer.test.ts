/**
 * Viewer (.html) next to the montage video (`packages/media/src/viewer/html.ts`): the embedded script and the
 * finished file from a real export.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectStore } from "@feldspur/core";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { analyzeSession } from "../src/analyze.ts";
import { exportSession } from "../src/export.ts";
import { applyImport, scanPaths } from "../src/import.ts";
import { getDeviceTracks } from "../src/montage-video.ts";
import { createSessionTranscript, formatTimeMark } from "../src/session-transcript.ts";
import {
  getPlainDateTimeMsAtMontage,
  formatSessionTranscriptHtml,
  VIEWER_CSP,
  getViewerData,
  getViewerParts,
  getViewerScript,
} from "../src/viewer/html.ts";
import { readMp4Audio } from "../src/viewer/mp4-audio.ts";
import { hasFFmpeg, makeDiaryPage, makePhoto, makeSyncDay, makeSyncVideo, SMALL } from "./fixtures.ts";

describe("Viewer: script", () => {
  it("is valid JavaScript without references to the outside", () => {
    const viewerScript = getViewerScript();
    // Throws on a syntax error, e.g. if Function#toString returns something unexpected.
    expect(() => new Function(viewerScript)).not.toThrow();
    expect(viewerScript).not.toMatch(/\bimport\s*\(|\brequire\(|fetch\(|XMLHttpRequest|localStorage/);
    expect(viewerScript).not.toMatch(/<\/script/i);
  });
});

describe.skipIf(!hasFFmpeg())("Viewer next to the montage video", () => {
  let dir: string;
  let out: string;
  let store: ProjectStore;
  let sessionId: string;
  let files: string[];
  const findSource = (fileName: string) => store.listSources(sessionId).find((source) => source.fileName === fileName)!;

  // Given: an aligned market day with diary, photo, second video and a transcription line with HTML in it,
  // exported with device tracks and viewer
  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), "feldspur-viewer-"));
    const raw = join(dir, "roh");
    makeSyncDay(raw);
    makeDiaryPage(join(raw, "Tagebuch_S01.jpg"), 1);
    makePhoto(join(raw, "IMG_20260914_101630.jpg"), "0x8a4fbf");
    makeSyncVideo(join(raw, "VID_20260914_101605.mp4"), { seconds: 15 });
    store = ProjectStore.open(":memory:");
    sessionId = store.addSession({ title: "Testmarkt <&>", date: "2026-09-14", place: "Markt" }).id;
    applyImport(store, sessionId, await scanPaths([raw]));
    store.setReferenceDevice(findSource("ZOOM0001.m4a").deviceId!);
    await analyzeSession(store, sessionId);
    for (const anchor of store.listAnchors(sessionId).filter((proposedAnchor) => proposedAnchor.proposed))
      store.confirmAnchor(anchor.id);
    store.addDiaryEntry({
      sessionId,
      frames: [{ sourceId: findSource("Tagebuch_S01.jpg").id, scanPageIndex: 0, x: 0, y: 0, width: 1, height: 0.5 }],
      notedAtPlainDateTimeMs: Date.UTC(2026, 8, 14, 10, 16),
      mode: "short",
      shortText: "Ankunft, Stände bauen auf",
    });
    store.addTranscriptLine({
      sourceId: findSource("ZOOM0001.m4a").id,
      atMediaMs: 10_000,
      speaker: "B1",
      text: "Wie lange schon? </script><b>",
    });
    out = join(dir, "out");
    files = (await exportSession(store, sessionId, out, { deviceTracks: true, viewer: true, format: SMALL })).files;
  }, 240_000);
  afterAll(() => {
    store?.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  it("writes the HTML file next to video and session transcript", () => {
    const base = files[0]!.replace(/\.mp4$/, "");
    expect(files).toEqual(
      [".mp4", ".docx", ".html", "_Variablen.xlsx", "_Begleitprotokoll.csv"].map((suffix) => base + suffix),
    );
  });

  it("is self-contained: nothing from outside, everything escaped, every line as HTML", () => {
    const html = readFileSync(join(out, files[2]!), "utf8");
    expect(html).toContain(`content="${VIEWER_CSP}"`);
    expect(html).not.toMatch(/(src|href)="(https?:)?\/\//);
    expect(html).not.toMatch(/<script[^>]+src=/);
    expect(html).toContain(`<video id="video-element" src="${encodeURIComponent(files[0]!).replace(/&/g, "&amp;")}"`);
    // Transcription and title are escaped; a “</script>” in the text ends nothing.
    expect(html).toContain("Wie lange schon? &lt;/script&gt;&lt;b&gt;");
    expect(html).toContain("<h1>Testmarkt &lt;&amp;&gt;</h1>");
    const sessionTranscript = createSessionTranscript(store, sessionId);
    expect(html.match(/<li class="transcript-line kind-/g)?.length).toBe(sessionTranscript.entries.length);
    // Time marks as in the .docx.
    for (const entry of sessionTranscript.entries) expect(html).toContain(formatTimeMark(entry.montageMs));
    // Images embedded (photo and diary section).
    expect(html.match(/<img src="data:image\/jpeg;base64,/g)?.length).toBe(2);
    expect(html).toContain('<span class="speaker">B1: </span>');
    // Data for the script: readable, without raw “<”.
    const json = /<script type="application\/json" id="feldspur-daten">(.*?)<\/script>/s.exec(html)![1]!;
    expect(json).not.toContain("<");
    const data = JSON.parse(json) as ReturnType<typeof getViewerData>;
    const devices = getDeviceTracks(sessionTranscript);
    expect(data.audio).toEqual(["Mischung aller Geräte", ...devices.map((device) => device.title)]);
    expect(data.lanes.map((lane) => [lane.title, lane.audio])).toEqual(
      devices.map((device, index) => [device.title, index + 1]),
    );
    expect(data.lanes[0]!.ref).toBe(true);
    // Waveform per recording from the audio analysis: one byte per value, over the whole length.
    for (const clip of data.lanes.flatMap((lane) => lane.clips)) {
      expect(clip.ws).toBeGreaterThanOrEqual(250);
      expect(Buffer.from(clip.w!, "base64").length).toBe(Math.ceil((clip.m1 - clip.m0) / clip.ws!));
    }
    expect(Math.max(...Buffer.from(data.lanes[0]!.clips[0]!.w!, "base64"))).toBeGreaterThan(100);
    expect(data.durationMs).toBe(Math.round(sessionTranscript.plan.durationMs));
  });

  it("finds the audio tracks in the video and reads them packet by packet like ffmpeg", async () => {
    // When: the script reads the audio tracks in the montage video
    const mp4 = readFileSync(join(out, files[0]!));
    const info = await readMp4Audio(
      async (byteOffset, byteLength) => mp4.subarray(byteOffset, byteOffset + byteLength),
      mp4.length,
    );
    const titles = createSessionTranscript(store, sessionId);
    // Then: mix and one track per device, AAC at 48 kHz, packets up to the end
    expect(info.audio.map((mp4Track) => mp4Track.title)).toEqual([
      "Mischung aller Geräte",
      ...getDeviceTracks(titles).map((deviceTrack) => deviceTrack.title),
    ]);
    expect(info.trackCount).toBe(info.audio.length + 1);
    for (const mp4Track of info.audio) {
      expect(mp4Track.codec).toBe("mp4a.40.2");
      expect(mp4Track.sampleRate).toBe(48_000);
      expect(mp4Track.config?.length).toBeGreaterThanOrEqual(2);
      const last = mp4Track.offsets.length - 1;
      expect(mp4Track.times[last]! + mp4Track.durations[last]!).toBeCloseTo(info.durationSeconds, 0);
      // Edit list: the AAC priming lies before 0.
      expect(mp4Track.times[0]!).toBeLessThanOrEqual(0);
      expect(mp4Track.offsets[last]! + mp4Track.sizes[last]!).toBeLessThanOrEqual(mp4.length);
    }
    // Then: the same bytes as ffmpeg for track 2 (ADTS headers of 7 bytes subtracted)
    const adts = execFileSync(
      "ffmpeg",
      ["-v", "error", "-i", join(out, files[0]!), "-map", "0:a:1", "-c", "copy", "-f", "adts", "-"],
      {
        maxBuffer: 64 * 1024 * 1024,
      },
    );
    const audioTrack = info.audio[1]!;
    let position = 0;
    for (let index = 0; index < audioTrack.sizes.length; index++) {
      const length = ((adts[position + 3]! & 3) << 11) | (adts[position + 4]! << 3) | (adts[position + 5]! >> 5);
      const head = adts[position + 1]! & 1 ? 7 : 9;
      const fromMp4 = mp4.subarray(audioTrack.offsets[index]!, audioTrack.offsets[index]! + audioTrack.sizes[index]!);
      expect(Buffer.compare(adts.subarray(position + head, position + length), fromMp4)).toBe(0);
      position += length;
    }
    expect(position).toBe(adts.length);
  });

  it("computes time of day from video time like the script", () => {
    const sessionTranscript = createSessionTranscript(store, sessionId);
    const first = sessionTranscript.plan.segments[0]!;
    expect(getPlainDateTimeMsAtMontage(sessionTranscript.plan, 0)).toBe(first.startPlainDateTimeMs);
    expect(getPlainDateTimeMsAtMontage(sessionTranscript.plan, 61_000)).toBe(first.startPlainDateTimeMs + 61_000);
  });

  it("writes no track data without device tracks", () => {
    // When: the viewer is written without device tracks and without images
    const sessionTranscript = createSessionTranscript(store, sessionId);
    const html = formatSessionTranscriptHtml(sessionTranscript, { mediaFileName: "x.mp4", stills: new Map() });
    const data = JSON.parse(/id="feldspur-daten">(.*?)<\/script>/s.exec(html)![1]!) as ReturnType<typeof getViewerData>;
    // Then: only the mix, no track refers to audio, placeholder instead of image
    expect(data.audio).toHaveLength(1);
    expect(data.lanes.every((lane) => lane.audio === -1)).toBe(true);
    expect(html).toContain('<span class="no-image">');
  });

  describe("Version for the app (“Vorschau” (preview) step)", () => {
    const getAppParts = () => {
      const sessionTranscript = createSessionTranscript(store, sessionId);
      const tracks = [{ title: "Mischung" }, ...getDeviceTracks(sessionTranscript)];
      return {
        sessionTranscript,
        parts: getViewerParts(sessionTranscript, {
          app: true,
          mediaFileName: "",
          stills: new Map(),
          audioTracks: tracks,
        }),
      };
    };

    it("shows the same lines as the HTML file, but without video file and without “Stelle kopieren” (copy position)", () => {
      const { sessionTranscript, parts } = getAppParts();
      const file = formatSessionTranscriptHtml(sessionTranscript, { mediaFileName: "x.mp4", stills: new Map() });
      const getLines = (html: string) =>
        [...html.matchAll(/<li class="transcript-line kind-(\w+)" data-i="(\d+)" data-m="(\d+)"/g)].map(String);
      // Then: line by line the same kind at the same position
      expect(getLines(parts.body)).toEqual(getLines(file));
      // Then: instead of the video an empty stage that the app fills; copying only happens in the exported viewer
      expect(parts.body).toContain('<div id="video-element"></div>');
      expect(parts.body).not.toContain("<video");
      expect(parts.body).toMatch(/<button class="button icon" id="copy" type="button" hidden/);
      expect(parts.body).not.toContain("Mediendatei");
      expect(parts.body).toContain("Zitiert wird aus der Ausgabe");
      // Then: no script in the page (the app starts it itself), the device tracks are granted from the start
      expect(parts.body.match(/<script/g)).toHaveLength(1);
      expect(parts.body).toContain('data-track-control="free"');
    });

    it.each`
      line                         | kind        | button
      ${"Wie lange schon?"}        | ${"line"}   | ${"Mitschreiben"}
      ${"Ankunft, Stände bauen"}   | ${"diary"}  | ${"Tagebuch"}
      ${"IMG_20260914_101630.jpg"} | ${"source"} | ${"Durchsehen"}
      ${"Klatschen in"}            | ${"sync"}   | ${"Abgleichen"}
    `("“Bearbeiten” (edit) on “$line” leads to $button", ({ line, kind, button }) => {
      const { sessionTranscript, parts } = getAppParts();
      const lineIndex = sessionTranscript.entries.findIndex((entry) => entry.body.includes(line as string));
      const lineHtml = new RegExp(`<li class="transcript-line kind-\\w+" data-i="${lineIndex}" .*?</li>`, "s").exec(
        parts.body,
      )![0];
      // Then: the line carries the button with the target, and the app knows its origin
      expect(lineHtml).toMatch(
        new RegExp(`<button class="edit".*<span class="label">${button as string}</span></button>`),
      );
      expect(parts.origins[lineIndex]?.kind).toBe(kind);
    });

    it("knows recording and position for the transcription line, the entry for the diary entry", () => {
      const { sessionTranscript, parts } = getAppParts();
      const getOriginOf = (text: string) =>
        parts.origins[sessionTranscript.entries.findIndex((transcriptEntry) => transcriptEntry.body.includes(text))];
      expect(getOriginOf("Wie lange schon?")).toMatchObject({ id: findSource("ZOOM0001.m4a").id, atMediaMs: 10_000 });
      // The entry, not the source: only it says which page (e.g. of a PDF) should open
      const diaryEntry = store
        .listDiaryEntries(sessionId)
        .find((candidate) => candidate.shortText?.startsWith("Ankunft"))!;
      expect(getOriginOf("Ankunft, Stände bauen")).toMatchObject({ id: diaryEntry.id });
      // Then: cards and the end have nothing to edit
      expect(
        parts.origins[sessionTranscript.entries.findIndex((transcriptEntry) => transcriptEntry.kind === "end")],
      ).toBeNull();
    });

    it("embeds no images, but tells the app which ones it should load", () => {
      const { parts } = getAppParts();
      // Then: one empty slot with a number per image, in the order of the list
      const numbers = [...parts.body.matchAll(/<img data-img="(\d+)"/g)].map((match) => Number(match[1]));
      expect(numbers).toEqual(parts.images.map((_, index) => index));
      expect(parts.images.map((imageRef) => imageRef.sourceId)).toEqual(
        expect.arrayContaining([findSource("Tagebuch_S01.jpg").id, findSource("IMG_20260914_101630.jpg").id]),
      );
      expect(parts.body).not.toContain("data:image/jpeg");
    });

    it("leaves the HTML file untouched: there is neither “Bearbeiten” (edit) nor origin there", () => {
      const sessionTranscript = createSessionTranscript(store, sessionId);
      const file = getViewerParts(sessionTranscript, { mediaFileName: "x.mp4", stills: new Map() });
      expect(file.body).not.toContain('class="edit"');
      expect(file.body).not.toContain("data-img");
      expect(file.origins).toEqual([]);
      expect(file.css).not.toContain(".edit");
    });
  });
});
