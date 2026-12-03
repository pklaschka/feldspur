/**
 * Message after collecting (issue #197): numbers about the sources just taken in, as the session now shows them.
 * Computed from the finished view instead of the import plan, so that refining clip times, the setting “Zeitstempel
 * sind UTC” (timestamps are UTC) and an existing sync apply exactly as they will later on the timeline. Called from
 * `apps/desktop/src/main/ipc/sessions.ts`, tested in `apps/desktop/test/import-tally.test.ts`.
 */
import type { SourceKind } from "@feldspur/core/model";
import type { ScanTally, SourceRow } from "../shared/api.ts";

/** Kinds with their own device; diary and notes belong to collective devices and do not count as a device. */
const DEVICE_KINDS = new Set<SourceKind>(["video", "audio", "photo", "gps"]);

/** Summary of the sources `ids` (only the newly added ones) from the rows of the view. */
export function tallyRows(rows: readonly SourceRow[], ids: ReadonlySet<string>): ScanTally {
  const kinds: Partial<Record<SourceKind, number>> = {};
  const devices = new Set<string>();
  let fromMs: number | null = null;
  let toMs: number | null = null;
  let durationMs = 0;
  for (const r of rows) {
    if (!ids.has(r.id)) continue;
    kinds[r.kind] = (kinds[r.kind] ?? 0) + 1;
    if (r.deviceId && DEVICE_KINDS.has(r.kind)) devices.add(r.deviceId);
    if (r.kind === "audio" || r.kind === "video") durationMs += r.durationMs ?? 0;
    if (r.startMs === null) continue;
    fromMs = fromMs === null ? r.startMs : Math.min(fromMs, r.startMs);
    const end = r.endMs ?? r.startMs;
    toMs = toMs === null ? end : Math.max(toMs, end);
  }
  return { kinds, devices: devices.size, fromMs, toMs, durationMs };
}
