/**
 * Work log (`packages/media/src/log.ts`, issue #168): switching on and off, shape of the lines, and that
 * collecting and exporting note their steps.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectStore } from "@feldspur/core";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vite-plus/test";
import { exportSession } from "../src/export/export.ts";
import { applyImport, scanPaths } from "../src/import/import.ts";
import { log, logCommand, logSize, setLogEnabled, setLogSink } from "../src/log.ts";
import { hasFFmpeg, makeFieldDay } from "./fixtures.ts";

afterEach(() => setLogEnabled(false));

describe("Work log", () => {
  it("stays silent as long as it is not switched on", () => {
    const lines: string[] = [];
    const before = setLogSink((line) => lines.push(line));
    log("export", "writes something");
    setLogSink(before);
    expect(lines).toEqual([]);
  });

  it("writes one line per step with time of day, area and text", async () => {
    const lines = await recordLog(async () => log("export", "writes session transcript"));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^\d\d:\d\d:\d\d\.\d{3} export +writes session transcript$/);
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

describe.skipIf(!hasFFmpeg())("Work log when collecting and exporting", () => {
  let folder: string;
  let store: ProjectStore;
  let sessionId: string;
  let collect: string[];

  // Given: a small field day is collected, the log is running
  beforeAll(async () => {
    folder = mkdtempSync(join(tmpdir(), "feldspur-log-"));
    makeFieldDay(join(folder, "roh"));
    store = ProjectStore.open(":memory:");
    sessionId = store.addSession({ title: "Testmarkt", date: "2026-09-14" }).id;
    collect = await recordLog(async () => applyImport(store, sessionId, await scanPaths([join(folder, "roh")])));
  });
  afterAll(() => {
    store?.close();
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  it("names every file with path, kind, device and time evidence when collecting", () => {
    const text = collect.join("\n");
    expect(text).toMatch(/reads .*ZOOM0004\.m4a/);
    expect(text).toMatch(/audio, device “[^”]+”, SHA-256 [0-9a-f]{12}…, time: metadata/);
    expect(text).toMatch(/ignores .*\.DS_Store \(system or sidecar file\)/);
    expect(text).toMatch(/creates device “[^”]+”/);
    expect(text).toMatch(/takes over \S+ .*C0012\.MP4/);
  });

  it("names every ffprobe call with command line and end", () => {
    const start = collect.find((line) => / ffmpeg +#\d+ starts ffprobe .*ZOOM0004\.m4a/.test(line));
    expect(start).toBeDefined();
    const runNumber = start!.match(/#(\d+)/)![1];
    expect(collect.some((line) => line.includes(`#${runNumber} done after`))).toBe(true);
  });

  it("names every written file with path and size when exporting", { timeout: 120_000 }, async () => {
    // When: exported without montage video
    const out = join(folder, "out");
    const lines = await recordLog(() => exportSession(store, sessionId, out, { video: false }));

    // Then: start, every file and the end are in the log
    const text = lines.join("\n");
    expect(text).toMatch(/export +starts \S+ to .*out \(montage video no/);
    for (const what of ["session transcript", "document variables", "companion log"])
      expect(text).toMatch(new RegExp(`writes ${what} .*out.* \\(\\d+(\\.\\d)? (B|kB|MB)\\)`));
    expect(text).toMatch(/done after .*\.docx/);
    expect(text).toContain("working folder removed");
  });
});

/** Captures the log while `fn` runs. */
async function recordLog(action: () => Promise<unknown>): Promise<string[]> {
  const lines: string[] = [];
  const before = setLogSink((line) => lines.push(line));
  setLogEnabled(true);
  try {
    await action();
  } finally {
    setLogEnabled(false);
    setLogSink(before);
  }
  return lines;
}
