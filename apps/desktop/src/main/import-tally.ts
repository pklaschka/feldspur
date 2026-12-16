/**
 * Message after collecting (issue #197): numbers about the sources just taken in, as the session now shows them.
 * Computed from the finished view instead of the import plan, so that refining clip times, the setting “Zeitstempel
 * sind UTC” (timestamps are UTC) and an existing sync apply exactly as they will later on the timeline. Called from
 * `apps/desktop/src/main/ipc/sessions.ts`, tested in `apps/desktop/test/import-tally.test.ts`.
 */
import type { SourceKind } from "@feldspur/core/model";
import { toPlainDateString } from "@feldspur/core/time";
import type { OtherDay, ScanTally, SourceView } from "../shared/api.ts";

/** Kinds with their own device; diary and notes belong to collective devices and do not count as a device. */
const DEVICE_KINDS = new Set<SourceKind>(["video", "audio", "photo", "gps"]);

/** Summary of the sources `ids` (only the newly added ones) from the rows of the view. */
export function tallyRows(rows: readonly SourceView[], ids: ReadonlySet<string>): ScanTally {
  const kinds: Partial<Record<SourceKind, number>> = {};
  const devices = new Set<string>();
  let fromPlainDateTimeMs: number | null = null;
  let toPlainDateTimeMs: number | null = null;
  let durationMs = 0;
  for (const row of rows) {
    if (!ids.has(row.id)) continue;
    kinds[row.kind] = (kinds[row.kind] ?? 0) + 1;
    if (row.deviceId && DEVICE_KINDS.has(row.kind)) devices.add(row.deviceId);
    if (row.kind === "audio" || row.kind === "video") durationMs += row.durationMs ?? 0;
    if (row.startPlainDateTimeMs === null) continue;
    fromPlainDateTimeMs =
      fromPlainDateTimeMs === null ? row.startPlainDateTimeMs : Math.min(fromPlainDateTimeMs, row.startPlainDateTimeMs);
    const end = row.endPlainDateTimeMs ?? row.startPlainDateTimeMs;
    toPlainDateTimeMs = toPlainDateTimeMs === null ? end : Math.max(toPlainDateTimeMs, end);
  }
  return { kinds, devices: devices.size, fromPlainDateTimeMs, toPlainDateTimeMs, durationMs };
}

/**
 * The sources `ids` (the newly added ones) that lie on another day than the session, by day: a card with two days
 * of material was probably meant for two sessions. Files without a time say nothing and are left out.
 *
 * @param sessionDate The session's calendar day, “2026-09-14”.
 */
export function findOtherDays(rows: readonly SourceView[], ids: ReadonlySet<string>, sessionDate: string): OtherDay[] {
  const days = new Map<string, string[]>();
  for (const row of rows) {
    if (!ids.has(row.id) || row.startPlainDateTimeMs === null) continue;
    const date = toPlainDateString(row.startPlainDateTimeMs);
    if (date !== sessionDate) days.set(date, [...(days.get(date) ?? []), row.id]);
  }
  return [...days].map(([date, sourceIds]) => ({ date, sourceIds })).toSorted((a, b) => a.date.localeCompare(b.date));
}
