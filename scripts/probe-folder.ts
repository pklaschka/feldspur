/**
 * Developer tool: collect a folder, import it into an in-memory project
 * and print the table from sketch A. Uses the same building blocks as the app: `scanPaths` and `applyImport`
 * (collecting, `packages/media/src/import.ts`) and `resolveTimeline` (position from time evidence,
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
const refs: string[] = [];
const anchors: string[] = [];
const diary: string[] = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i]!;
  if (a === "--reference") refs.push(args[++i]!);
  else if (a === "--anchor") anchors.push(args[++i]!);
  else if (a === "--diary") diary.push(args[++i]!);
  else folders.push(a);
}
if (!folders.length) {
  console.error("Aufruf: pnpm probe <ordner> [--reference datei] [--anchor a@s=b@s] [--diary datei@hh:mm]");
  process.exit(1);
}

const candidates = await scanPaths(folders);
const store = ProjectStore.open(":memory:");
// Date of the session: the day of the first time evidence found, today without evidence.
const firstPlainDateTimeMs = candidates.flatMap((c) => c.evidence)[0]?.plainDateTimeMs;
const sessionPlainDateString =
  firstPlainDateTimeMs === undefined ? Temporal.Now.plainDateISO().toString() : toPlainDateString(firstPlainDateTimeMs);
const session = store.addSession({ title: "Probe", date: sessionPlainDateString });
applyImport(store, session.id, candidates);

const byName = new Map(store.listSources(session.id).map((s) => [s.fileName, s]));
const requireTool = (name: string) => {
  const s = byName.get(name);
  if (!s) throw new Error(`File not in import: ${name}`);
  return s;
};
for (const r of refs) store.setReferenceDevice(requireTool(r).deviceId!);
for (const a of anchors) {
  const m = /^(.+)@([\d.]+)=(.+)@([\d.]+)$/.exec(a);
  if (!m) throw new Error(`Anchor format: a.ext@sec=b.ext@sec, not ${a}`);
  store.addAnchor({
    sessionId: session.id,
    kind: "clap",
    a: { sourceId: requireTool(m[1]!).id, atMediaMs: Math.round(Number(m[2]) * 1000) },
    b: { sourceId: requireTool(m[3]!).id, atMediaMs: Math.round(Number(m[4]) * 1000) },
  });
}
const sessionPlainDate = Temporal.PlainDate.from(sessionPlainDateString);
for (const d of diary) {
  const m = /^(.+)@(\d{1,2}):(\d{2})$/.exec(d);
  if (!m) throw new Error(`Diary format: file@hh:mm, not ${d}`);
  store.addDiaryEntry({
    sessionId: session.id,
    regions: [{ sourceId: requireTool(m[1]!).id }],
    notedAtPlainDateTimeMs: createPlainDateTimeMs(
      sessionPlainDate.year,
      sessionPlainDate.month,
      sessionPlainDate.day,
      Number(m[2]),
      Number(m[3]),
    ),
  });
}

const input = store.loadResolveInput(session.id);
const res = resolveTimeline(input);
const devices = new Map(input.devices.map((d) => [d.id, d]));
const STATUS = { ok: "● sicher", check: "● check", unplaced: "● zuordnen" } as const;
const rows = input.sources.map((s) => {
  const p = res.placements.get(s.id);
  const dev = s.deviceId ? devices.get(s.deviceId) : undefined;
  const position = p
    ? p.endPlainDateTimeMs > p.startPlainDateTimeMs
      ? `${toPlainTimeString(p.startPlainDateTimeMs)} – ${toPlainTimeString(p.endPlainDateTimeMs)}`
      : toPlainTimeString(p.startPlainDateTimeMs)
    : "?";
  const status = p ? [STATUS[p.status], ...p.notes].join(" · ") : STATUS.unplaced;
  const corr = p?.deviceCorrectionMs ? formatDuration(p.deviceCorrectionMs, { sign: true }) : "";
  return [s.label, s.fileName, dev?.label ?? "", p?.basis.detail ?? "–", corr, position, status];
});
const head = ["Source", "File", "Device", "Time detected from", "Korrektur", "Lage", "Status"];
const w = head.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i]!.length)));
const formatRow = (r: string[]) => r.map((c, i) => c.padEnd(w[i]!)).join("  ");
console.log(formatRow(head));
console.log(w.map((n) => "─".repeat(n)).join("  "));
for (const r of rows) console.log(formatRow(r));
for (const c of res.deviceClocks.values()) {
  if (c.basis === "anchor") {
    console.log(
      `\n${devices.get(c.deviceId)?.label}: clock ${formatDuration(c.offsetMs ?? 0, { sign: true })} relative to reference (from anchor)`,
    );
  }
}
store.close();
