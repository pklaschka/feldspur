/**
 * Work log (`packages/media/src/log.ts`, issue #168): switching on and off, shape of the lines, and that
 * collecting and exporting note their steps.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectStore } from "@feldspur/core";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vite-plus/test";
import { exportSession } from "../src/export.ts";
import { applyImport, scanPaths } from "../src/import.ts";
import { log, logCommand, logSize, setLogEnabled, setLogSink } from "../src/log.ts";
import { hasFfmpeg, makeFieldDay } from "./fixtures.ts";

/** Captures the log while `fn` runs. */
async function protocol(fn: () => Promise<unknown>): Promise<string[]> {
  const lines: string[] = [];
  const before = setLogSink((l) => lines.push(l));
  setLogEnabled(true);
  try {
    await fn();
  } finally {
    setLogEnabled(false);
    setLogSink(before);
  }
  return lines;
}

afterEach(() => setLogEnabled(false));

describe("Arbeitsprotokoll", () => {
  it("stays silent as long as it is not switched on", () => {
    const lines: string[] = [];
    const before = setLogSink((l) => lines.push(l));
    log("ausgabe", "writes something");
    setLogSink(before);
    expect(lines).toEqual([]);
  });

  it("writes one line per step with time of day, area and text", async () => {
    const lines = await protocol(async () => log("ausgabe", "writes session transcript"));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^\d\d:\d\d:\d\d\.\d{3} ausgabe +schreibt Einsatztranskript$/);
  });

  it.each`
    bytes            | text
    ${512}           | ${"512 B"}
    ${48_000}        | ${"47 kB"}
    ${5_400_000}     | ${"5.1 MB"}
    ${3_000_000_000} | ${"2.79 GB"}
  `("$bytes bytes appear as $text", ({ bytes, text }) => {
    expect(logSize(bytes)).toBe(text);
  });

  it("renders ffmpeg calls so they can be reproduced in the console", () => {
    expect(logCommand("ffmpeg", ["-i", "/Feld daten/Ton 1.m4a", "-f", "null", "-"])).toBe(
      "ffmpeg -i '/Feld daten/Ton 1.m4a' -f null -",
    );
  });
});

describe.skipIf(!hasFfmpeg())("Work log when collecting and exporting", () => {
  let dir: string;
  let store: ProjectStore;
  let sessionId: string;
  let einsammeln: string[];

  // Given: a small field day is collected, the log is running
  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), "feldspur-protokoll-"));
    makeFieldDay(join(dir, "roh"));
    store = ProjectStore.open(":memory:");
    sessionId = store.addSession({ title: "Testmarkt", date: "2026-09-14" }).id;
    einsammeln = await protocol(async () => applyImport(store, sessionId, await scanPaths([join(dir, "roh")])));
  });
  afterAll(() => {
    store?.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  it("names every file with path, kind, device and time evidence when collecting", () => {
    const text = einsammeln.join("\n");
    expect(text).toMatch(/liest .*ZOOM0004\.m4a/);
    expect(text).toMatch(/audio, Gerät „[^“]+“, SHA-256 [0-9a-f]{12}…, Zeit: metadata/);
    expect(text).toMatch(/ignoriert .*\.DS_Store \(System- oder Begleitdatei\)/);
    expect(text).toMatch(/legt Gerät „[^“]+“ an/);
    expect(text).toMatch(/übernimmt \S+ .*C0012\.MP4/);
  });

  it("names every ffprobe call with command line and end", () => {
    const start = einsammeln.find((l) => / ffmpeg +#\d+ startet ffprobe .*ZOOM0004\.m4a/.test(l));
    expect(start).toBeDefined();
    const run = start!.match(/#(\d+)/)![1];
    expect(einsammeln.some((l) => l.includes(`#${run} done after`))).toBe(true);
  });

  it("names every written file with path and size when exporting", { timeout: 120_000 }, async () => {
    // When: exported without montage video
    const out = join(dir, "out");
    const lines = await protocol(() => exportSession(store, sessionId, out, { video: false }));

    // Then: start, every file and the end are in the log
    const text = lines.join("\n");
    expect(text).toMatch(/ausgabe +beginnt \S+ nach .*aus \(Montagevideo nein/);
    for (const what of ["Einsatztranskript", "Dokumentvariablen", "Begleitprotokoll"])
      expect(text).toMatch(new RegExp(`writes ${what} .*out.* \\(\\d+(\\.\\d)? (B|kB|MB)\\)`));
    expect(text).toMatch(/fertig nach .*\.docx/);
    expect(text).toContain("Arbeitsordner entfernt");
  });
});
