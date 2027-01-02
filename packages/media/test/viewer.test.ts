/**
 * Viewer (.html) next to the montage video (`packages/media/src/viewer/html.ts`): the embedded script and the
 * finished file from a real export.
 */
import { getDeviceTracks } from "../src/montage/montage-shots.ts";
import { getPlainDateTimeMsAtMontage, getViewerData } from "../src/viewer/viewer-data.ts";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectStore } from "@feldspur/core";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { analyzeSession } from "../src/analysis/analyze.ts";
import { exportSession } from "../src/export/export.ts";
import { applyImport, scanPaths } from "../src/import/import.ts";
import { createSessionTranscript } from "../src/session-transcript/session-transcript.ts";
import { formatSessionTranscriptHtml, VIEWER_CSP, getViewerParts, getViewerScript } from "../src/viewer/html.ts";
import { readMp4Audio } from "../src/viewer/mp4-audio.ts";
import { VIEWER_CSS, STANDALONE_VIEWER_TOKENS_CSS } from "../src/viewer/style.ts";
import { hasFFmpeg, makeDiaryPage, makePhoto, makeSyncDay, makeSyncVideo, SMALL } from "./fixtures.ts";
import { formatTimeMark } from "../src/session-transcript/session-transcript-model.shared.ts";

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
  let folder: string;
  let out: string;
  let store: ProjectStore;
  let sessionId: string;
  let files: string[];
  const findSource = (fileName: string) => store.listSources(sessionId).find((source) => source.fileName === fileName)!;

  // Given: an aligned market day with diary, photo, second video and a transcription line with HTML in it,
  // exported with device tracks and viewer
  beforeAll(async () => {
    folder = mkdtempSync(join(tmpdir(), "feldspur-viewer-"));
    const raw = join(folder, "roh");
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
      diaryEntryMode: "short",
      shortText: "Ankunft, Stände bauen auf",
    });
    store.addTranscriptLine({
      sourceId: findSource("ZOOM0001.m4a").id,
      atMediaMs: 10_000,
      speaker: "B1",
      text: "Wie lange schon? </script><b>",
    });
    out = join(folder, "out");
    files = (await exportSession(store, sessionId, out, { deviceTracks: true, viewer: true, format: SMALL })).files;
  }, 240_000);
  afterAll(() => {
    store?.close();
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  it("writes the HTML file next to video and session transcript", () => {
    const base = files[0]!.replace(/\.docx$/, "");
    expect(files).toEqual(
      [".docx", "_Variablen.xlsx", "_Begleitprotokoll.csv", ".mp4", ".html"].map((suffix) => base + suffix),
    );
  });

  it("is self-contained: nothing from outside, everything escaped, every line as HTML", () => {
    const html = readFileSync(join(out, files[4]!), "utf8");
    expect(html).toContain(`content="${VIEWER_CSP}"`);
    expect(html).not.toMatch(/(src|href)="(https?:)?\/\//);
    expect(html).not.toMatch(/<script[^>]+src=/);
    expect(html).toContain(`<video id="video-element" src="${encodeURIComponent(files[3]!).replace(/&/g, "&amp;")}"`);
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
    const mp4 = readFileSync(join(out, files[3]!));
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
    // And: the comment names the montage the video belongs to
    expect(info.comment).toMatch(
      new RegExp(`^Feldspur-Montage, Montage-ID ${titles.header.montageVideoId}\\. Quellen: `),
    );
    for (const mp4Track of info.audio) {
      expect(mp4Track.codec).toBe("mp4a.40.2");
      expect(mp4Track.sampleRate).toBe(48_000);
      expect(mp4Track.audioSpecificConfig?.length).toBeGreaterThanOrEqual(2);
      const last = mp4Track.offsets.length - 1;
      expect(mp4Track.times[last]! + mp4Track.durations[last]!).toBeCloseTo(info.durationSeconds, 0);
      // Edit list: the AAC priming comes before 0.
      expect(mp4Track.times[0]!).toBeLessThanOrEqual(0);
      expect(mp4Track.offsets[last]! + mp4Track.sizes[last]!).toBeLessThanOrEqual(mp4.length);
    }
    // Then: the same bytes as ffmpeg for track 2 (ADTS headers of 7 bytes subtracted)
    const adts = execFileSync(
      "ffmpeg",
      ["-v", "error", "-i", join(out, files[3]!), "-map", "0:a:1", "-c", "copy", "-f", "adts", "-"],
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
      line                         | kind        | hint
      ${"Wie lange schon?"}        | ${"line"}   | ${"Diese Zeile in der Transkription bearbeiten"}
      ${"Ankunft, Stände bauen"}   | ${"diary"}  | ${"Diesen Eintrag in der Transkription bearbeiten"}
      ${"IMG_20260914_101630.jpg"} | ${"source"} | ${"Dieses Foto in der Transkription öffnen"}
      ${"ZOOM0001.m4a"}            | ${"source"} | ${"Diese Aufnahme auf der Zeitachse zeigen"}
    `("the pencil on “$line” says: $hint", ({ line, kind, hint }) => {
      const { sessionTranscript, parts } = getAppParts();
      const lineIndex = sessionTranscript.entries.findIndex((entry) => entry.body.includes(line as string));
      const lineHtml = new RegExp(`<li class="transcript-line kind-\\w+" data-i="${lineIndex}" .*?</li>`, "s").exec(
        parts.body,
      )![0];
      // Then: the line carries the pencil without a text of its own, named by where it leads; the app knows its origin
      expect(lineHtml).toContain(
        `<button class="edit" type="button" title="${hint as string} (Taste E)" data-tooltip-parts="[&quot;${hint as string} &quot;,[&quot;E&quot;]]" aria-label="${hint as string}"><svg`,
      );
      expect(lineHtml).not.toContain('class="label"');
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

    it("writes the lines short, as the design does, and keeps within reach what that leaves out", () => {
      const sessionTranscript = createSessionTranscript(store, sessionId);
      const diaryEntryId = store.listDiaryEntries(sessionId)[0]!.id;
      const body = getViewerParts(sessionTranscript, {
        mediaFileName: "",
        stills: new Map(),
        app: true,
        diaryEntryLabelById: new Map([[diaryEntryId, "T-01 · 1"]]),
      }).body;
      // Then: the transcript line carries the short label of its recording, also with one transcribed recording
      expect(body).toMatch(
        /<span class="source source-audio" title="Mitschrift aus A-01 · [^"]+, ZOOM0001\.m4a">A-01<\/span> <span class="speaker">B1: <\/span>/,
      );
      // And: the photo names label and file; device, person and the basis of its time are tooltip and hidden text
      const photoDetails =
        /<span class="line-title" title="(IMG_20260914_101630\.jpg, [^"]*Zeit: [^"]+)"><span class="source source-photo">F-001<\/span> Foto IMG_20260914_101630\.jpg<\/span><span class="visually-hidden"> \(([^<]+)\) <\/span>/.exec(
          body,
        )!;
      expect(photoDetails[2]).toBe(photoDetails[1]);
      // And: the diary entry carries the app's label and its times in a few words
      expect(body).toMatch(
        /<span class="line-title" title="Tagebuch T-01[^"]*"><span class="source source-diary">T-01 · 1<\/span><\/span> <span class="inline-plain-time tabular-digits">notiert 10:16\u00a0Uhr, bezieht sich auf \d\d:\d\d – 10:16\u00a0Uhr<\/span>/,
      );
      // And: the start of a recording names its file
      expect(body).toMatch(/<span class="source source-audio">A-01<\/span> Ton ZOOM0001\.m4a beginnt<\/span>/);
      // And: the HTML file keeps the full wording of the session transcript
      const file = getViewerParts(sessionTranscript, { mediaFileName: "x.mp4", stills: new Map() }).body;
      expect(file).toContain('<span class="line-title">Foto F-001: </span>');
      expect(file).toMatch(
        /<span class="line-title">Tagebuch T-01[^<]*<\/span><span class="inline-plain-time tabular-digits"> · notiert, bezieht sich auf ca\. /,
      );
      expect(file).not.toContain("source-audio");
    });

    it("shows the keys of the HTML file in groups, with the one the script puts ⌘ into on a Mac", () => {
      const sessionTranscript = createSessionTranscript(store, sessionId);
      const { body } = getViewerParts(sessionTranscript, { mediaFileName: "x.mp4", stills: new Map() });
      const keyOverviewHtml = body.slice(body.indexOf('<dialog id="keyboard-shortcuts"'));
      const groupHeadings = [...keyOverviewHtml.matchAll(/<h3>(.*?)<\/h3>/g)].map(([, heading]) => heading);
      expect(groupHeadings).toEqual(["Abspielen und springen", "Ton", "Ansicht", "Text und Suche"]);
      expect(keyOverviewHtml).toContain('id="search-modifier-key"');
    });

    it("leaves the HTML file untouched: there is neither “Bearbeiten” (edit) nor origin there", () => {
      const sessionTranscript = createSessionTranscript(store, sessionId);
      const file = getViewerParts(sessionTranscript, { mediaFileName: "x.mp4", stills: new Map() });
      expect(file.body).not.toContain('class="edit"');
      expect(file.body).not.toContain("data-img");
      expect(file.origins).toEqual([]);
      // Then: nor what only the app can do; the file keeps its own dialog for the keys and its fonts
      for (const appOnly of ["all-keys-button", "uncertain-mark"]) expect(file.body).not.toContain(appOnly);
      expect(file.body).toContain('<dialog id="keyboard-shortcuts"');
      expect(file.css).toContain("@font-face");
    });

    it("gives the HTML file the look of the preview: the same rules, the app's tokens, a head of its own", () => {
      const sessionTranscript = createSessionTranscript(store, sessionId);
      const options = { mediaFileName: "x.mp4", stills: new Map() };
      const file = getViewerParts(sessionTranscript, options);
      const app = getViewerParts(sessionTranscript, { ...options, app: true });
      // Then: the rules of the app are the rules of the file, to the letter
      expect(app.css).toBe(VIEWER_CSS);
      expect(file.css.endsWith(VIEWER_CSS)).toBe(true);
      expect(VIEWER_CSS).toMatch(/^@layer skeleton, design;/);
      // And: the file carries the tokens itself, dark by the system or by the menu “Ansicht”, light on paper
      expect(file.css).toContain(STANDALONE_VIEWER_TOKENS_CSS);
      expect(STANDALONE_VIEWER_TOKENS_CSS).toContain(
        '@media (prefers-color-scheme: dark) {:root:not([data-theme="light"]) {',
      );
      expect(STANDALONE_VIEWER_TOKENS_CSS).toContain(':root[data-theme="dark"] {');
      expect(STANDALONE_VIEWER_TOKENS_CSS).toContain("@media print {:root:root {--panel:");
      // And: its fonts are the cuts it embeds, not the variable ones of the app
      expect(STANDALONE_VIEWER_TOKENS_CSS).toContain('--font-ui:"Source Sans 3",');
      expect(app.css).not.toContain("--font-ui:");
      // And: the bar of the session transcript and the context read as in the app
      for (const shared of ["sheet-heading", 'id="search-button"', "context-hint", "context-note"]) {
        expect(file.body).toContain(shared);
        expect(app.body).toContain(shared);
      }
      // And: only the file has a head, as it stands alone in a window
      expect(file.body).toMatch(/^<header class="title">/);
      expect(app.body).not.toContain('class="title"');
      expect(formatSessionTranscriptHtml(sessionTranscript, options)).toContain(
        '<html lang="de" data-viewer-variant="standalone">',
      );
    });

    it("carries the app's tokens unchanged, so that file and preview cannot drift apart", () => {
      const read = (path: string) => readFileSync(join(import.meta.dirname, path), "utf8");
      expect(read("../src/viewer/tokens.css")).toBe(read("../../../apps/desktop/src/renderer/styles/tokens.css"));
    });

    it("shows a click on the video with the same sign as the app: its rules differ only in layer and class name", () => {
      const getRules = (path: string) => {
        const css = readFileSync(join(import.meta.dirname, path), "utf8");
        return css.slice(css.indexOf("@layer"));
      };
      const appRules = getRules("../../../apps/desktop/src/renderer/session/video/PlaybackActionSign.module.css");
      expect(getRules("../src/viewer/style/playbackActionSign.css")).toBe(
        appRules.replace("@layer app", "@layer design").replace(".playbackActionSign", ".playback-action-sign"),
      );
    });

    it("loads nothing: no address in the look but embedded fonts", () => {
      const sessionTranscript = createSessionTranscript(store, sessionId);
      const { css } = getViewerParts(sessionTranscript, { mediaFileName: "x.mp4", stills: new Map() });
      expect(css.replace(/url\(data:font\/woff2;base64,[A-Za-z0-9+/=]+\)/g, "")).not.toMatch(/url\(|@import|https?:/);
    });

    it("leaves out or hides what the app shows itself, and brings no fonts", () => {
      const { parts } = getAppParts();
      expect(parts.css).not.toContain("@font-face");
      expect(parts.body).not.toContain('<dialog id="keyboard-shortcuts"');
      for (const hiddenId of ["fullscreen", "lanes-header", "search", "view-menu", "keyboard-shortcuts-button", "meta"])
        expect(parts.body).toMatch(new RegExp(`id="${hiddenId}"[^>]* hidden`));
      expect(parts.body).toContain('<h2 class="sheet-heading">Einsatztranskript</h2>');
      expect(parts.body).toContain(
        'id="all-keys-button" type="button"><span class="button-text">Alle Tasten</span> <kbd>F1</kbd></button>',
      );
      expect(parts.body).toContain("· im Bild stehen die ersten beiden Blöcke</dd>");
      // “Zu hören: …” is shown in the legend there, once
      expect(parts.body.match(/id="mix-state"/g)).toHaveLength(1);
      expect(parts.body).toMatch(/<span class="legend-mix"><span id="mix-state">/);
    });

    it("says “Lage unsicher” on the photo and start lines of files whose position is only assumed", () => {
      const sessionTranscript = createSessionTranscript(store, sessionId);
      const options = { mediaFileName: "", stills: new Map() };
      const uncertainPlacementSourceIds = new Set([
        findSource("IMG_20260914_101630.jpg").id,
        findSource("ZOOM0001.m4a").id,
      ]);
      const mark =
        '<span class="uncertain-mark">Lage unsicher</span> <button class="link-button" type="button" data-action="syncDeviceClock">Uhr abgleichen</button>';
      // When: the app names two uncertain files
      const body = getViewerParts(sessionTranscript, { ...options, app: true, uncertainPlacementSourceIds }).body;
      // Then: exactly their photo line and start line carry mark and button, right after the line's title
      const markedLines = [
        ...body.matchAll(/<li class="transcript-line kind-(\w+)"[^>]*>(?:(?!<\/li>).)*uncertain-mark/gs),
      ];
      expect(markedLines.map((match) => match[1]).toSorted()).toEqual(["photo", "start"]);
      expect(body).toMatch(
        new RegExp(
          `<span class="source source-photo">F-001</span> Foto IMG_20260914_101630\\.jpg</span><span class="visually-hidden">[^<]*</span> ${mark.replaceAll("/", "\\/")}`,
        ),
      );
      // Then: without the list nothing is marked, and the HTML file never says it
      expect(getViewerParts(sessionTranscript, { ...options, app: true }).body).not.toContain("uncertain-mark");
      expect(getViewerParts(sessionTranscript, { ...options, uncertainPlacementSourceIds }).body).not.toContain(
        "uncertain-mark",
      );
    });
  });

  describe("Skeleton that the HTML file and the app share", () => {
    const getFile = () => {
      const sessionTranscript = createSessionTranscript(store, sessionId);
      return {
        sessionTranscript,
        body: getViewerParts(sessionTranscript, { mediaFileName: "x.mp4", stills: new Map() }).body,
      };
    };

    it("explains in the file what people without Feldspur cannot know, once", () => {
      // Given: the HTML file of a session without episodes
      const { body, sessionTranscript } = getFile();
      const { montageId } = sessionTranscript.header;
      // Then: the facts below the time line and above the first line explain the montage ID and the kind of montage
      const montage = `${montageId} (im Bild stehen die ersten beiden Blöcke) · Echtzeit (ungeschnitten, so lang wie der Einsatz)`;
      expect(body).toContain(`<dt>Montage</dt><dd class="tabular-digits">${montage}</dd>`);
      expect(body).toContain(`<div>Montage: ${montage}</div>`);
      // Then: nothing refers to the app, or to a place where the text is only shown in a wide window
      expect(body).not.toContain("wie in Feldspur");
      expect(body).toContain("Das Einsatztranskript lässt sich auch ohne Video lesen.");
      expect(body).toContain(
        "<dt><span><kbd>↑</kbd>,</span> <span><kbd>↓</kbd></span></dt><dd>Zur Zeile davor, danach. Auch mit den Knöpfen « »</dd>",
      );
    });

    it("names the keys for episodes only in a session that has some", () => {
      const sessionTranscript = createSessionTranscript(store, sessionId);
      const options = { mediaFileName: "x.mp4", stills: new Map() };
      const getBody = (episodes: boolean) => getViewerParts({ ...sessionTranscript, episodes }, options).body;
      expect(getBody(false)).not.toContain("Nächste, vorige Episode");
      expect(getBody(true)).toContain("Nächste, vorige Episode");
      expect(getBody(true)).toContain("Zwischenzeit (Zeit zwischen den Episoden)</span>");
    });

    it("does not print how the page is used on the screen", () => {
      const { body } = getFile();
      expect(body).toContain('<div class="usage-hint">Am Rand steht die Uhrzeit. Ein Klick auf eine Zeile');
      const printRules = VIEWER_CSS.slice(VIEWER_CSS.lastIndexOf("@media print"));
      expect(printRules.replace(/\s/g, "")).toContain(".usage-hint{display:none;}");
    });

    it("has « » as steps by line and the time of day as a field", () => {
      const { body } = getFile();
      expect(body).toContain(
        'id="previous-line" type="button" data-viewer-action="showPreviousLine" aria-label="Zur vorigen Zeile" title="Zur vorigen Zeile (Pfeil nach oben)"',
      );
      expect(body).toContain(
        'id="next-line" type="button" data-viewer-action="showNextLine" aria-label="Zur nächsten Zeile" title="Zur nächsten Zeile (Pfeil nach unten)"',
      );
      expect(body).not.toMatch(/back-5s|forward-5s/);
      expect(body).toMatch(
        /<input class="tabular-digits" id="current-plain-time" type="text" inputmode="numeric"[^>]* aria-label="Uhrzeit" title="Uhrzeit tippen, etwa 1305, dann Enter"[^>]*>/,
      );
      expect(body).toContain('<span class="narrow-hidden">Tempo </span><span id="rate-value">1,0×</span></button>');
    });

    it("puts “Fotos und Tagebuch” below the device tracks and names the time span of the session", () => {
      const { sessionTranscript, body } = getFile();
      const rowOrder = [
        'class="timeline-row ruler"',
        'class="timeline-row episodes"',
        'id="lanes"',
        'class="timeline-row marks"',
      ];
      expect(rowOrder.map((row) => body.indexOf(row))).toEqual(
        rowOrder.map((row) => body.indexOf(row)).toSorted((a, b) => a - b),
      );
      expect(body.indexOf(rowOrder[0]!)).toBeGreaterThan(0);
      expect(body).toContain('<span class="caption">Fotos und Tagebuch</span>');
      const first = sessionTranscript.plan.segments[0]!;
      const last = sessionTranscript.plan.segments.at(-1)!;
      const toMinutes = (plainDateTimeMs: number) => new Date(plainDateTimeMs).toISOString().slice(11, 16);
      expect(body).toContain(
        `id="session-range" title="Anfang und Ende des Einsatzes">${toMinutes(first.startPlainDateTimeMs)} – ${toMinutes(last.endPlainDateTimeMs)}\u00a0Uhr</span>`,
      );
      // Within one minute only the seconds tell start and end apart
      const shortSegment = { ...first, endPlainDateTimeMs: first.startPlainDateTimeMs + 200 };
      const shortSessionTranscript = {
        ...sessionTranscript,
        plan: { ...sessionTranscript.plan, segments: [shortSegment] },
      };
      expect(getViewerParts(shortSessionTranscript, { mediaFileName: "x.mp4", stills: new Map() }).body).toMatch(
        /id="session-range"[^>]*>\d\d:\d\d:\d\d – \d\d:\d\d:\d\d\u00a0Uhr<\/span>/,
      );
      // The reference clock is a mark on its track now, not an entry of the legend
      expect(/<div class="timeline-legend">.*?<\/div>/s.exec(body)![0]).not.toContain("Referenzuhr");
    });

    it("gives the script the time each diary entry refers to, and the legend says what the bar means", () => {
      const { sessionTranscript, body } = getFile();
      const data = getViewerData(sessionTranscript, { mediaFileName: "x.mp4" });
      const entriesWithReferredRange = sessionTranscript.entries.filter((entry) => entry.referredRangeMontageMs);
      expect(data.v).toBe(2);
      expect(entriesWithReferredRange.length).toBeGreaterThan(0);
      expect(data.diaryEntryReferredRanges).toEqual(
        entriesWithReferredRange.map(({ referredRangeMontageMs, referredPlainDateTimeRange }) => ({
          m0: Math.round(referredRangeMontageMs!.from),
          m1: Math.round(referredRangeMontageMs!.to),
          c0: referredPlainDateTimeRange!.startPlainDateTimeMs,
          c1: referredPlainDateTimeRange!.endPlainDateTimeMs,
        })),
      );
      expect(body).toContain(
        '<i class="legend-diary-entry-referred-range"></i>Zeit, auf die sich ein Tagebucheintrag bezieht',
      );
    });
  });
});
