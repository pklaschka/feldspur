/**
 * Work log on the console (issue #168): what Feldspur does in detail in processes with files, such as collecting,
 * checking and exporting. Meant for development and debugging, not for researchers; the UI still only shows the
 * progress.
 *
 * Switched on with the environment variable `FELDSPUR_LOG=1`; the app switches it on itself during development (`vp
 * dev`, not packaged), `FELDSPUR_LOG=0` switches it off there. Output on stderr, one line per step:
 *
 *   12:04:31.207 export    writes session transcript …/2026-09-14_Testmarkt.docx (48 kB)
 *
 * Context: helper module without a step of its own in the UI. The modules in `packages/media/src/` and the main process
 * call `log` (via `@feldspur/media`); it is switched on in `apps/desktop/src/main/main.ts`.
 */

/** Area of a line (first column after the time of day): the work step it belongs to. */
export type LogArea =
  | "collect"
  | "check"
  | "preview"
  | "export"
  | "montage"
  | "ffmpeg"
  | "backup"
  | "originals"
  | "cite";

/** Where the finished lines go: stderr by default, a sink of its own in tests (`setLogSink`). */
export type LogSink = (line: string) => void;

let enabled = parseLogLevel(process.env.FELDSPUR_LOG) ?? false;

/** Width of the area column: longest area and one space. */
const AREA_WIDTH = 11;

let sink: LogSink = (line) => process.stderr.write(`${line}\n`);

/** One line into the log: time of day, area, text. */
export function log(area: LogArea, message: string): void {
  if (!enabled) return;
  const time = Temporal.Now.plainTimeISO().toString({ fractionalSecondDigits: 3 });
  sink(`${time} ${area.padEnd(AREA_WIDTH)}${message}`);
}

/** Switches the log on or off; a set environment variable `FELDSPUR_LOG` always takes precedence. */
export function setLogEnabled(on: boolean): void {
  enabled = parseLogLevel(process.env.FELDSPUR_LOG) ?? on;
}

export function logEnabled(): boolean {
  return enabled;
}

/** Redirects the lines (for tests); returns the previous sink. */
export function setLogSink(next: LogSink): LogSink {
  const previous = sink;
  sink = next;
  return previous;
}

/** File size short and readable, as it appears in the log. */
export function logSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${Math.round(bytes / 1024)} kB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

/** Duration since `performanceStartMs` (from `performance.now()`), e.g. “1.4 s” or “320 ms”. */
export function logSince(performanceStartMs: number): string {
  const elapsedMs = performance.now() - performanceStartMs;
  return elapsedMs < 1000 ? `${Math.round(elapsedMs)} ms` : `${(elapsedMs / 1000).toFixed(1).replace(".", ",")} s`;
}

/** Command line for reproducing: arguments with spaces or special characters in quotes. */
export function logCommand(tool: string, args: readonly string[]): string {
  const quote = (arg: string) => (/^[\w@%+=:,./-]+$/.test(arg) ? arg : `'${arg.replace(/'/g, `'\\''`)}'`);
  const MAX = 400;
  return [tool, ...args.map((arg) => (arg.length > MAX ? `${quote(arg.slice(0, MAX))}…` : quote(arg)))].join(" ");
}

function parseLogLevel(value: string | undefined) {
  return value === "1" || value === "true" ? true : value === "0" || value === "false" ? false : null;
}
