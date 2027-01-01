/**
 * LIESMICH.html and checksum list in the session's export folder (`packages/media/src/export/documents/readme.ts`, written by
 * `packages/media/src/export/export.ts`).
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectStore } from "@feldspur/core";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { exportSession } from "../../../src/export/export.ts";
import { applyImport, scanPaths } from "../../../src/import/import.ts";
import { formatReadmeHtml } from "../../../src/export/documents/readme.ts";
import { computeFileSha256 } from "../../../src/import/hash.ts";
import { createSessionTranscript } from "../../../src/session-transcript/session-transcript.ts";
import { hasFFmpeg, makePhoto } from "../../fixtures.ts";
import type { MontageFormat } from "../../../src/montage/layout.shared.ts";
import { MANIFEST_NAME, README_NAME } from "../../../src/dataset/dataset.shared.ts";

describe.skipIf(!hasFFmpeg())("LIESMICH in the session's export folder", () => {
  let folder: string;
  let store: ProjectStore;
  let sessionId: string;
  const createTestSessionTranscript = () => createSessionTranscript(store, sessionId);
  const formatHtml = (video = false, software?: string) =>
    formatReadmeHtml(createTestSessionTranscript(), {
      files: ["Feldtag.docx", "Feldtag_Begleitprotokoll.csv"],
      video,
      software,
    });

  // Given: a session “Markt <Ost> & West” with two photos whose time of day is in the file name
  beforeAll(async () => {
    folder = mkdtempSync(join(tmpdir(), "feldspur-readme-"));
    const raw = join(folder, "roh");
    mkdirSync(raw);
    makePhoto(join(raw, "IMG_20260914_101630.jpg"), "0x8a4fbf");
    makePhoto(join(raw, "IMG_20260914_102000.jpg"), "0x2f6b3a");
    store = ProjectStore.open(":memory:");
    sessionId = store.addSession({ title: "Markt <Ost> & West", date: "2026-09-14", place: "Marktplatz" }).id;
    applyImport(store, sessionId, await scanPaths([raw]));
  });
  afterAll(() => {
    store?.close();
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  it("names session, date and the whole montage ID", () => {
    const text = formatHtml();
    expect(text).toContain("<h1>Markt &lt;Ost&gt; &amp; West · 14.09.2026</h1>");
    expect(text).toContain(createTestSessionTranscript().header.montageId);
    expect(text).not.toContain("<Ost>");
  });

  it("explains every file of the folder, itself included", () => {
    const text = formatHtml();
    expect(text).toContain("<dt>Feldtag.docx</dt><dd>Einsatztranskript:");
    expect(text).toContain("<dt>Feldtag_Begleitprotokoll.csv</dt><dd>Begleitprotokoll:");
    expect(text).toContain("<dt>LIESMICH.html</dt><dd>LIESMICH: diese Datei</dd>");
  });

  it("contains the methods section tables with input and output of this session", () => {
    const text = formatHtml();
    expect(text).toContain('<p class="cap" id="eingang">Eingang: Aufzeichnungen aus einem Einsatz (14.09.2026)</p>');
    expect(text).toContain('<td class="nw">Fotos</td>');
    expect(text).toContain('<td class="nw">Dateiname</td>');
    expect(text).toContain('<p class="cap" id="ausgabe">Ausgabe: Einsatztranskript und Montagevideo</p>');
    expect(text).toContain(`<td class="nw">${createTestSessionTranscript().header.montageId}</td>`);
    expect(text).toContain("https://purl.archive.org/feldspur#sec-methodenteil");
  });

  it.each`
    video    | line          | sentence
    ${true}  | ${"present"}  | ${"Die Zeitmarke zeigt auf die Stelle im Montagevideo"}
    ${false} | ${"left out"} | ${"Diese Ausgabe enthält kein Montagevideo"}
  `("with montage video $video its line in the table is $line", ({ video, sentence }) => {
    const text = formatHtml(video);
    expect(text.includes('<td class="nw">Montagevideo</td>')).toBe(video);
    expect(text).toContain(sentence);
  });

  it.each`
    video    | askedForMediaFile
    ${true}  | ${true}
    ${false} | ${false}
  `("says how the session transcript gets into MAXQDA (montage video: $video)", ({ video, askedForMediaFile }) => {
    const text = formatHtml(video);
    expect(text).toContain("unter „Transkripte“ als „f4/f5-Transkript“ importiert");
    expect(text.includes("fragt MAXQDA nach der Mediendatei")).toBe(askedForMediaFile);
  });

  it("names resolution and frame rate after the montage video", () => {
    const formatReadme = (format?: MontageFormat) =>
      formatReadmeHtml(createTestSessionTranscript(), { files: ["Feldtag.mp4", "Feldtag.docx"], video: true, format });
    expect(formatReadme({ height: 720, fps: 25, quality: "balanced" })).toMatch(
      /<dt>Feldtag\.mp4<\/dt><dd>Montagevideo:[^<]*\(1280 × 720, 25 Bilder\/s\)<\/dd>/,
    );
    // Not known is not guessed.
    expect(formatReadme()).toMatch(/<dt>Feldtag\.mp4<\/dt><dd>Montagevideo:[^<(]*<\/dd>/);
    expect(formatReadme({ height: 360, fps: 10, quality: "balanced" })).toContain("(640 × 360, 10 Bilder/s)</dd>");
    // Only another quality than the balanced one is worth a word.
    expect(formatReadme({ height: 360, fps: 10, quality: "high" })).toContain(
      "(640 × 360, 10 Bilder/s, Qualität hoch)</dd>",
    );
    expect(formatReadme({ height: 360, fps: 10, quality: "small" })).toContain("Bilder/s, Qualität klein)</dd>");
  });

  it("explains the kind of montage once", () => {
    expect(formatHtml(true).match(/„Echtzeit“ heißt: ungeschnitten, so lang wie der Einsatz\./g)).toHaveLength(1);
  });

  it("names the software only if the app provides it", () => {
    expect(formatHtml(false, "Zusammengeführt mit Feldspur, Version 0.4.0")).toContain(
      "<p>Zusammengeführt mit Feldspur, Version 0.4.0</p>",
    );
    expect(formatHtml()).not.toContain("Zusammengeführt mit Feldspur");
  });

  it("gets by without script and without links to foreign files", () => {
    const text = formatHtml();
    expect(text).not.toMatch(/<script|<link|<img|src=/);
    expect(text).toContain("default-src 'none'");
  });

  it("is written on request as the last file of the export and names all others", async () => {
    // When: exported with LIESMICH (without video, so it is quick)
    const out = join(folder, "out");
    const result = await exportSession(store, sessionId, out, { video: false, readme: true });
    // Then: it lies in the folder, comes last in the list and explains every other file
    expect(result.files.at(-1)).toBe(README_NAME);
    const text = readFileSync(join(out, README_NAME), "utf8");
    // The file name contains the title's “&”; in HTML it is escaped.
    for (const fileName of result.files) expect(text).toContain(`<dt>${fileName.replace(/&/g, "&amp;")}</dt>`);
    // When: exported without LIESMICH into another folder, then it is missing there
    const plain = await exportSession(store, sessionId, join(folder, "without"), { video: false });
    expect(plain.files).not.toContain(README_NAME);
    expect(existsSync(join(folder, "without", README_NAME))).toBe(false);
  });

  it("writes change log and checksum list; the list checks every other file", async () => {
    // When: exported with change log, LIESMICH and checksum list
    const out = join(folder, "voll");
    const result = await exportSession(store, sessionId, out, {
      video: false,
      readme: true,
      changeLog: "\uFEFFZeit (UTC);Schritt\r\n",
      manifest: true,
    });
    // Then: the three new files are at the end in this order
    const protocol = result.files.find((file) => file.endsWith("_Aenderungsprotokoll.csv"));
    expect(result.files.slice(-3)).toEqual([protocol, README_NAME, MANIFEST_NAME]);
    expect(readFileSync(join(out, protocol!), "utf8")).toContain("Zeit (UTC);Schritt");
    // And: the LIESMICH names both and explains how to check
    const text = readFileSync(join(out, README_NAME), "utf8");
    expect(text).toContain(`<dt>${MANIFEST_NAME}</dt><dd>Prüfsummenliste:`);
    expect(text).toContain("<dd>Änderungsprotokoll:");
    expect(text).toContain(`sha256sum -c ${MANIFEST_NAME}`);
    // And: the checksum list lists every other file in sha256sum format, not itself
    const lines = readFileSync(join(out, MANIFEST_NAME), "utf8").trimEnd().split("\n");
    expect(lines.map((line) => line.slice(66))).toEqual(result.files.slice(0, -1));
    for (const line of lines) expect(line.slice(0, 64)).toBe(await computeFileSha256(join(out, line.slice(66))));
  });

  it("leaves out the new files when they are not chosen", async () => {
    const result = await exportSession(store, sessionId, join(folder, "schlicht"), { video: false });
    expect(result.files.some((file) => file.endsWith("_Aenderungsprotokoll.csv") || file === MANIFEST_NAME)).toBe(
      false,
    );
  });
});
