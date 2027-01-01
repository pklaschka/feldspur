/**
 * Developer tool: collect a folder, import it into an in-memory project
 * and print the table from sketch A. Uses the same building blocks as the app: `scanPaths` and `applyImport`
 * (collecting, `packages/media/src/import/import.ts`) and `resolveTimeline` (position from time evidence,
 * `packages/core/src/resolve.ts`). The project lives only in memory, nothing changes on disk.
 *
 *   pnpm probe <folder> [--reference <file name>] [--anchor <a.ext>@<sec>=<b.ext>@<sec>] [--diary <file>@<hh:mm>]
 */
import {
  toPlainTimeString,
  formatDuration,
  createPlainDateTimeMs,
  ProjectStore,
  resolveTimeline,
  toPlainDateString,
} from "@feldspur/core";
import { applyImport, scanPaths } from "@feldspur/media";

const args = process.argv.slice(2);
const folders: string[] = [];
const referenceFileNames: string[] = [];
const anchors: string[] = [];
const diary: string[] = [];
const STATUS = { ok: "● sicher", check: "● check", unplaced: "● zuordnen" } as const;
const head = ["Source", "File", "Device", "Time detected from", "Korrektur", "Lage", "Status"];

for (let argIndex = 0; argIndex < args.length; argIndex++) {
  const arg = args[argIndex]!;
  if (arg === "--reference") referenceFileNames.push(args[++argIndex]!);
  else if (arg === "--anchor") anchors.push(args[++argIndex]!);
  else if (arg === "--diary") diary.push(args[++argIndex]!);
  else folders.push(arg);
}
if (!folders.length) {
  console.error("Usage: pnpm probe <folder> [--reference file] [--anchor a@s=b@s] [--diary file@hh:mm]");
  process.exit(1);
}

const candidates = await scanPaths(folders);
const store = ProjectStore.open(":memory:");
// Date of the session: the day of the first time evidence found, today without evidence.
const firstPlainDateTimeMs = candidates.flatMap((candidate) => candidate.evidence)[0]?.plainDateTimeMs;
const sessionPlainDateString =
  firstPlainDateTimeMs === undefined ? Temporal.Now.plainDateISO().toString() : toPlainDateString(firstPlainDateTimeMs);
const session = store.addSession({ title: "Probe", date: sessionPlainDateString });
applyImport(store, session.id, candidates);

const sourceByFileName = new Map(store.listSources(session.id).map((source) => [source.fileName, source]));
for (const fileName of referenceFileNames) store.setReferenceDevice(requireSource(fileName).deviceId!);
for (const anchorArg of anchors) {
  const anchorMatch = /^(.+)@([\d.]+)=(.+)@([\d.]+)$/.exec(anchorArg);
  if (!anchorMatch) throw new Error(`Anchor format: a.ext@sec=b.ext@sec, not ${anchorArg}`);
  store.addAnchor({
    sessionId: session.id,
    kind: "sharp-sound",
    a: { sourceId: requireSource(anchorMatch[1]!).id, atMediaMs: Math.round(Number(anchorMatch[2]) * 1000) },
    b: { sourceId: requireSource(anchorMatch[3]!).id, atMediaMs: Math.round(Number(anchorMatch[4]) * 1000) },
  });
}
const sessionPlainDate = Temporal.PlainDate.from(sessionPlainDateString);
for (const diaryArg of diary) {
  const diaryMatch = /^(.+)@(\d{1,2}):(\d{2})$/.exec(diaryArg);
  if (!diaryMatch) throw new Error(`Diary format: file@hh:mm, not ${diaryArg}`);
  store.addDiaryEntry({
    sessionId: session.id,
    frames: [{ sourceId: requireSource(diaryMatch[1]!).id }],
    notedAtPlainDateTimeMs: createPlainDateTimeMs(
      sessionPlainDate.year,
      sessionPlainDate.month,
      sessionPlainDate.day,
      Number(diaryMatch[2]),
      Number(diaryMatch[3]),
    ),
  });
}

const input = store.loadResolveInput(session.id);
const resolvedTimeline = resolveTimeline(input);
const devices = new Map(input.devices.map((device) => [device.id, device]));

const rows = input.sources.map((source) => {
  const placement = resolvedTimeline.placements.get(source.id);
  const device = source.deviceId ? devices.get(source.deviceId) : undefined;
  const position = placement
    ? placement.endPlainDateTimeMs > placement.startPlainDateTimeMs
      ? `${toPlainTimeString(placement.startPlainDateTimeMs)} – ${toPlainTimeString(placement.endPlainDateTimeMs)}`
      : toPlainTimeString(placement.startPlainDateTimeMs)
    : "?";
  const status = placement ? [STATUS[placement.status], ...placement.notes].join(" · ") : STATUS.unplaced;
  const correction = placement?.deviceCorrectionMs ? formatDuration(placement.deviceCorrectionMs, { sign: true }) : "";
  return [
    source.label,
    source.fileName,
    device?.label ?? "",
    placement?.basis.detail ?? "–",
    correction,
    position,
    status,
  ];
});

const columnWidths = head.map((heading, column) => Math.max(heading.length, ...rows.map((row) => row[column]!.length)));
console.log(formatRow(head));
console.log(columnWidths.map((width) => "─".repeat(width)).join("  "));
for (const row of rows) console.log(formatRow(row));
for (const deviceClock of resolvedTimeline.deviceClocks.values()) {
  if (deviceClock.basis === "anchor") {
    console.log(
      `\n${devices.get(deviceClock.deviceId)?.label}: clock ${formatDuration(deviceClock.offsetMs ?? 0, { sign: true })} relative to reference (from anchor)`,
    );
  }
}
store.close();

function requireSource(fileName: string) {
  const source = sourceByFileName.get(fileName);
  if (!source) throw new Error(`File not in import: ${fileName}`);
  return source;
}

function formatRow(row: string[]) {
  return row.map((cell, column) => cell.padEnd(columnWidths[column]!)).join("  ");
}
