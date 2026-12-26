/**
 * One way to start ffmpeg and ffprobe (issue #134). All child processes in Feldspur
 * go through here, so cancellation, time limit and error text work the same everywhere:
 *
 * - Cancelling terminates the process. The promise is only rejected once the process has really
 *   ended, so cleanup can happen afterwards without anyone still writing into the folder.
 * - Time limits: `timeoutMs` for the whole run time, `idleTimeoutMs` if the process outputs
 *   nothing for that long (only sensible where it writes continuously, e.g. raw data or progress).
 * - Errors are a ToolError with a uniform message and the end of stderr.
 *
 * Direct imports of node:child_process are blocked by a lint rule outside this file.
 *
 * Context: bottom layer of all steps that read or render media. Callers of `runTool` are `probe.ts` (collect),
 * `audio.ts` (audio analysis), `waveform.ts` (transcribe, fine alignment), `stills.ts` and `montage-video.ts` (export),
 * all in `packages/media/src/`. Where the programs are is told by `tools.ts`; every call appears with its command line
 * in the work log (`log.ts`).
 */
import { toMilliseconds } from "@feldspur/core/time";
import { spawn } from "node:child_process";
import { log, logCommand, logSince } from "./log.ts";
import { getToolPaths } from "./tools.ts";
import { defineErrors, type ErrorsOf, FeldspurError, defineOutsideError } from "@feldspur/core/errors";

export type Tool = "ffmpeg" | "ffprobe";

export interface RunToolOptions {
  /** Cancellation from outside; callers always pass their `abortSignal` through (see AGENTS.md). */
  abortSignal?: AbortSignal | undefined;
  /** Maximum duration in total. */
  timeoutMs?: number | undefined;
  /** Maximum duration without any output on stdout or stderr. */
  idleTimeoutMs?: number | undefined;
  /** Process raw data continuously instead of collecting; runTool then returns "". */
  onStdout?: ((chunk: Buffer) => void) | undefined;
  /** Limit for collecting stdout (default 16 MB). */
  maxStdoutBytes?: number | undefined;
}

const E = defineErrors("media/process", {
  toolFailed: defineOutsideError<{ tool: string }>(),
  toolNotStarted: defineOutsideError<{ tool: string }>(),
});
/** Errors from this module; their texts are in `apps/desktop/src/renderer/errors/texts/`. */
export type ProcessErrors = ErrorsOf<typeof E>;

/**
 * ffmpeg or ffprobe failed, could not be started or exceeded a time limit. A `FeldspurError`
 * (`media/process.toolFailed` or `.toolNotStarted`) with what development needs to look into it.
 */
export class ToolError extends FeldspurError {
  override name = "ToolError";
  constructor(
    /** First lines of the error output or the reason why the program did not start. */
    detail: string,
    readonly tool: Tool,
    /** Exit code of the process; null on time limit or start error. */
    readonly exitCode: number | null,
    /** End of the error output (at most 4000 characters). */
    readonly stderr: string,
    options?: { cause?: unknown; notStarted?: boolean },
  ) {
    super({
      code: options?.notStarted ? E.toolNotStarted.code : E.toolFailed.code,
      origin: "media/process",
      kind: "outside",
      errorParams: { tool },
      detail,
      cause: options?.cause,
    });
  }
}

/** Time limit for ffprobe: reads only header data, rarely needs seconds even on slow drives. */
export const PROBE_TIMEOUT_MS = toMilliseconds({ minutes: 2 });
/** Time limit for a still from a photo or scan. */
export const STILL_TIMEOUT_MS = toMilliseconds({ minutes: 2 });
/** Stall in processes that output data or progress continuously. */
export const STALL_MS = toMilliseconds({ minutes: 2 });

const STDERR_KEEP = 4000;
/** How long a process may take after the terminate signal before it is killed hard. */
const KILL_GRACE_MS = toMilliseconds({ seconds: 5 });
/** Running number of the processes, so start and end find each other in the log. */
let runCount = 0;
/** How long to wait for stdout/stderr to close after the process ended, if we terminated it ourselves. */
const PIPE_GRACE_MS = toMilliseconds({ seconds: 1 });

/** Starts ffmpeg/ffprobe and returns stdout as text as soon as the process ends successfully. */
export function runTool(tool: Tool, args: readonly string[], options: RunToolOptions = {}): Promise<string> {
  const { abortSignal } = options;
  if (abortSignal?.aborted) return Promise.reject(getAbortReason(abortSignal));
  const maxStdout = options.maxStdoutBytes ?? 16 * 1024 * 1024;

  return new Promise((resolve, reject) => {
    // stdin as a pipe like with execFile, closed right away: ffmpeg reads key commands there and so sees the end
    // immediately.
    const child = spawn(getToolPaths()[tool], args, { stdio: ["pipe", "pipe", "pipe"] });
    const runNumber = ++runCount;
    const started = performance.now();
    log("ffmpeg", `#${runNumber} starts ${logCommand(tool, args)}`);
    child.stdin.on("error", () => {});
    child.stdin.end();
    const out: Buffer[] = [];
    let outBytes = 0;
    let error = "";
    // Reason why we terminate the process ourselves; reported on close.
    let stopReason: unknown = null;
    let settled = false;
    let hardKill: NodeJS.Timeout | undefined;
    let idleTimer: NodeJS.Timeout | undefined;

    const stop = (reason: unknown) => {
      if (stopReason !== null || child.exitCode !== null) return;
      stopReason = reason;
      // On Windows terminate with all child processes: a launcher (such as Chocolatey's ffmpeg.exe) would otherwise
      // leave the
      // actual ffmpeg running. Not child.kill at the same time: if the launcher were already gone, taskkill
      // would no longer find its child processes.
      if (process.platform === "win32" && child.pid !== undefined) {
        spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true })
          .on("error", () => child.kill())
          .on("exit", (code) => {
            if (code !== 0) child.kill();
          });
      } else {
        child.kill("SIGTERM");
      }
      hardKill = setTimeout(() => child.kill("SIGKILL"), KILL_GRACE_MS);
    };
    const onAbort = () => stop(getAbortReason(abortSignal!));
    abortSignal?.addEventListener("abort", onAbort, { once: true });

    const totalTimer =
      options.timeoutMs !== undefined
        ? setTimeout(
            () =>
              stop(
                new ToolError(`${tool} did not respond after ${formatSeconds(options.timeoutMs!)}`, tool, null, error),
              ),
            options.timeoutMs,
          )
        : undefined;
    const touch = () => {
      if (options.idleTimeoutMs === undefined) return;
      clearTimeout(idleTimer);
      idleTimer = setTimeout(
        () =>
          stop(
            new ToolError(
              `${tool} has made no progress for ${formatSeconds(options.idleTimeoutMs!)}`,
              tool,
              null,
              error,
            ),
          ),
        options.idleTimeoutMs,
      );
    };
    touch();

    const finish = (settle: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(totalTimer);
      clearTimeout(idleTimer);
      clearTimeout(hardKill);
      abortSignal?.removeEventListener("abort", onAbort);
      settle();
    };

    child.stdout.on("data", (chunk: Buffer) => {
      touch();
      if (options.onStdout) {
        try {
          options.onStdout(chunk);
        } catch (spawnError) {
          stop(spawnError);
        }
        return;
      }
      outBytes += chunk.length;
      if (outBytes > maxStdout) {
        stop(new ToolError(`${tool}: output larger than ${Math.round(maxStdout / 1024 / 1024)} MB`, tool, null, error));
        return;
      }
      out.push(chunk);
    });
    child.stderr.on("data", (chunk: Buffer) => {
      touch();
      error = (error + chunk.toString()).slice(-STDERR_KEEP);
    });
    child.on("error", (childError) => {
      // Start error (program missing) or error while terminating; without a process no close comes.
      if (child.pid === undefined) {
        log("ffmpeg", `#${runNumber} cannot be started: ${childError.message}`);
        finish(() =>
          reject(
            new ToolError(`${tool} cannot be started: ${childError.message}`, tool, null, error, {
              cause: childError,
              notStarted: true,
            }),
          ),
        );
      }
    });
    child.on("exit", () => {
      // Terminated ourselves: if a grandchild process still holds the output open (on Windows e.g. a launcher program
      // that
      // calls the actual ffmpeg), close would never come. Then close the pipes ourselves after a short grace period.
      if (stopReason === null) return;
      setTimeout(() => {
        child.stdout.destroy();
        child.stderr.destroy();
      }, PIPE_GRACE_MS).unref();
    });
    // Decided only on close, not already on exit: only then are stdout and stderr read completely.
    child.on("close", (code) => {
      finish(() => {
        if (stopReason !== null) {
          const why = stopReason instanceof Error ? stopReason.message : String(stopReason);
          log("ffmpeg", `#${runNumber} terminated after ${logSince(started)} (${why})`);
          return reject(stopReason);
        }
        if (code !== 0) {
          log("ffmpeg", `#${runNumber} failed after ${logSince(started)}: ${failMessage(tool, code, error)}`);
          return reject(new ToolError(failMessage(tool, code, error), tool, code, error));
        }
        log("ffmpeg", `#${runNumber} done after ${logSince(started)}`);
        resolve(options.onStdout ? "" : Buffer.concat(out).toString());
      });
    });
  });
}

/**
 * The first lines of stderr, without ffmpeg's identifiers like “[in#0 @ 0x55…]”; usually enough for file and reason.
 */
function failMessage(tool: Tool, code: number | null, stderr: string): string {
  const lines = stderr
    .split("\n")
    .map((line) => line.replace(/^\[[^\]]* @ 0x[0-9a-f]+\]\s*/i, "").trim())
    .filter((line) => line.length > 0)
    .slice(0, 3);
  const text = lines.join(" / ");
  return `${tool} (${code ?? "beendet"}): ${text ? (text.length > 400 ? `${text.slice(0, 399)}…` : text) : "without error message"}`;
}

function getAbortReason(abortSignal: AbortSignal): unknown {
  return abortSignal.reason ?? new DOMException("Abgebrochen", "AbortError");
}

function formatSeconds(durationMs: number): string {
  return durationMs % 1000 === 0 ? `${durationMs / 1000} s` : `${(durationMs / 1000).toFixed(1)} s`;
}
