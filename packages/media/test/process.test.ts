/**
 * Starting ffmpeg and ffprobe via `runTool` (`packages/media/src/process.ts`): output, errors, cancellation and
 * time limits.
 */
import { chmodSync, existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { runTool, setToolPaths, getToolPaths, ToolError } from "../src/index.ts";
import { hasFFmpeg } from "./fixtures.ts";

const original = { ...getToolPaths() };
afterEach(() => setToolPaths(original));

describe.skipIf(!hasFFmpeg())("runTool", () => {
  it("returns the program's output", async () => {
    const out = await runTool("ffprobe", ["-version"]);
    expect(out).toMatch(/ffprobe version/);
  });

  it("reports errors uniformly with the first stderr line", async () => {
    // When: ffmpeg is to open a file that does not exist
    const error = await runTool("ffmpeg", ["-v", "error", "-i", "/gibt/es/nicht.wav", "-f", "null", "-"]).catch(
      (thrown) => thrown,
    );
    // Then: a ToolError with program, exit code and first stderr line
    expect(error).toBeInstanceOf(ToolError);
    expect(error.tool).toBe("ffmpeg");
    expect(error.exitCode).not.toBe(0);
    expect(error.code).toBe("media/process.toolFailed");
    expect(error.detail).toMatch(/^ffmpeg \(\d+\): .*nicht\.wav/);
  });

  it("reports a missing program", async () => {
    // Given: the path to ffmpeg points nowhere
    setToolPaths({ ffmpeg: join(tmpdir(), "feldspur-no-ffmpeg") });
    await expect(runTool("ffmpeg", ["-version"])).rejects.toMatchObject({
      code: "media/process.toolNotStarted",
      errorParams: { tool: "ffmpeg" },
    });
  });

  it("cancels when the abortSignal aborts", async () => {
    // Given: an ffmpeg that renders silence endlessly
    const controller = new AbortController();
    const cancelledRun = runTool("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "anullsrc", "-f", "null", "-"], {
      abortSignal: controller.signal,
    });
    // When: cancelled after 200 ms
    setTimeout(() => controller.abort(), 200);
    // Then: the call ends with a cancellation
    await expect(cancelledRun).rejects.toMatchObject({ name: "AbortError" });
  });

  it("rejects immediately when the abortSignal is already aborted", async () => {
    await expect(runTool("ffprobe", ["-version"], { abortSignal: AbortSignal.abort() })).rejects.toMatchObject({
      name: "AbortError",
    });
  });

  it("terminates a process without output after the stall time limit", async () => {
    // -re reads in real time and with -v error outputs nothing: looks like a hanging process.
    // Given: a stall time limit of 0.3 s
    const error = await runTool("ffmpeg", ["-v", "error", "-re", "-f", "lavfi", "-i", "anullsrc", "-f", "null", "-"], {
      idleTimeoutMs: 300,
    }).catch((thrown) => thrown);
    // Then: it is terminated and the error names the stall
    expect(error).toBeInstanceOf(ToolError);
    expect(error.message).toMatch(/has made no progress for 0\.3 s/);
  });

  it("terminates a process after the total time limit", async () => {
    // Given: a total time limit of 0.3 s for an endless process
    const error = await runTool("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "anullsrc", "-f", "null", "-"], {
      timeoutMs: 300,
    }).catch((thrown) => thrown);
    // Then: it is terminated and the error names the time limit
    expect(error).toBeInstanceOf(ToolError);
    expect(error.message).toMatch(/did not respond after 0\.3 s/);
  });
});

// Small stand-in program that takes its time when terminating; needs a POSIX shell.
describe.skipIf(process.platform === "win32")("runTool on cancellation", () => {
  it("rejects only once the process has really ended", async () => {
    // Given: a stand-in ffmpeg that takes 0.3 s when terminating and then writes a marker
    const folder = mkdtempSync(join(tmpdir(), "feldspur-process-"));
    const marker = join(folder, "beendet");
    const fake = join(folder, "langsam.sh");
    writeFileSync(
      fake,
      `#!/bin/sh\ntrap 'sleep 0.3; echo x > "${marker}"; exit 143' TERM\nwhile :; do sleep 0.05; done\n`,
    );
    chmodSync(fake, 0o755);
    setToolPaths({ ffmpeg: fake });
    // When: cancelled after 200 ms
    const controller = new AbortController();
    const cancelledRun = runTool("ffmpeg", [], { abortSignal: controller.signal });
    setTimeout(() => controller.abort(), 200);
    // Then: the cancellation only comes once the marker is written
    await expect(cancelledRun).rejects.toMatchObject({ name: "AbortError" });
    expect(existsSync(marker)).toBe(true);
  });
});
