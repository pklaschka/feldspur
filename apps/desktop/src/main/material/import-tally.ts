/**
 * Message after collecting (issue #197): numbers about the sources just taken in, as the session now shows them.
 * Computed from the finished view instead of the import plan, so that refining clip times, the setting “Zeitstempel
 * sind UTC” (timestamps are UTC) and an existing sync apply exactly as they will later on the timeline. Called from
 * `apps/desktop/src/main/ipc/sessions.ts`, tested in `apps/desktop/test/main/import-tally.test.ts`.
 */
import type { SourceKind } from "@feldspur/core/model";
import { toPlainDateString } from "@feldspur/core/time";
import type { ImportedFileWarning, OtherDate, ScanTally, SourceView } from "../../shared/api/index.ts";

/** Kinds with their own device; diary and notes belong to collective devices and do not count as a device. */
const DEVICE_KINDS = new Set<SourceKind>(["video", "audio", "photo", "gps"]);

/** Summary of the sources `ids` (only the newly added ones) from the sources of the view. */
export function getScanTally(sources: readonly SourceView[], ids: ReadonlySet<string>): ScanTally {
  const fileCountBySourceKind: Partial<Record<SourceKind, number>> = {};
  const devices = new Set<string>();
  let startPlainDateTimeMs: number | null = null;
  let endPlainDateTimeMs: number | null = null;
  let durationMs = 0;
  for (const source of sources) {
    if (!ids.has(source.id)) continue;
    fileCountBySourceKind[source.sourceKind] = (fileCountBySourceKind[source.sourceKind] ?? 0) + 1;
    if (source.deviceId && DEVICE_KINDS.has(source.sourceKind)) devices.add(source.deviceId);
    if (source.sourceKind === "audio" || source.sourceKind === "video") durationMs += source.durationMs ?? 0;
    if (source.startPlainDateTimeMs === null) continue;
    startPlainDateTimeMs =
      startPlainDateTimeMs === null
        ? source.startPlainDateTimeMs
        : Math.min(startPlainDateTimeMs, source.startPlainDateTimeMs);
    const sourceEndPlainDateTimeMs = source.endPlainDateTimeMs ?? source.startPlainDateTimeMs;
    endPlainDateTimeMs =
      endPlainDateTimeMs === null ? sourceEndPlainDateTimeMs : Math.max(endPlainDateTimeMs, sourceEndPlainDateTimeMs);
  }
  return { fileCountBySourceKind, devices: devices.size, startPlainDateTimeMs, endPlainDateTimeMs, durationMs };
}

/**
 * The sources `ids` (the newly added ones) that fall on another day than the session, by day: a card with two days of
 * material was probably meant for two sessions. Files without a time say nothing and are left out.
 *
 * @param sessionPlainDateString The session's calendar day, “2026-09-14”.
 */
export function findOtherDates(
  sources: readonly SourceView[],
  ids: ReadonlySet<string>,
  sessionPlainDateString: string,
): OtherDate[] {
  const sourceIdsByPlainDateString = new Map<string, string[]>();
  for (const source of sources) {
    if (!ids.has(source.id) || source.startPlainDateTimeMs === null) continue;
    const plainDateString = toPlainDateString(source.startPlainDateTimeMs);
    if (plainDateString !== sessionPlainDateString)
      sourceIdsByPlainDateString.set(plainDateString, [
        ...(sourceIdsByPlainDateString.get(plainDateString) ?? []),
        source.id,
      ]);
  }
  return [...sourceIdsByPlainDateString]
    .map(([plainDateString, sourceIds]) => ({ plainDateString, sourceIds }))
    .toSorted((a, b) => a.plainDateString.localeCompare(b.plainDateString));
}

/**
 * What reading could not find out about the files that were taken over, each with the source its file became or already
 * was (same checksum), so that the UI can tell whether the finding still applies. Files with the same content are one
 * file in the session, so each finding about it is said once, with the name of the first of them.
 *
 * @param plannedFiles What reading found, file by file.
 */
export function getImportedFileWarnings(
  sources: readonly SourceView[],
  plannedFiles: readonly { sha256: string; fileName: string; warnings: ImportedFileWarning["warningKind"][] }[],
): ImportedFileWarning[] {
  const sourceIdBySha256 = new Map(sources.map((source) => [source.sha256, source.id]));
  const warningByKey = new Map<string, ImportedFileWarning>();
  for (const { sha256, fileName, warnings } of plannedFiles) {
    const sourceId = sourceIdBySha256.get(sha256);
    if (sourceId === undefined) continue;
    for (const warningKind of warnings) {
      const warningKey = `${sourceId} ${warningKind}`;
      if (!warningByKey.has(warningKey)) warningByKey.set(warningKey, { sourceId, fileName, warningKind });
    }
  }
  return [...warningByKey.values()];
}
