/**
 * The sentences for the message after a clock was synced (a suggestion accepted, an anchor set): how far the
 * device's clock is off now, and which of its files moved how far. Read from the session's view before and after
 * the change, so the message says what happened and not what was expected. Pure functions; the catalog is passed in.
 */
import type { I18n, MessageDescriptor } from "@lingui/core";
import { msg, plural } from "@lingui/core/macro";
import type { SessionView, SourceRow } from "../../../shared/api.ts";
import { formatOffsetDigits } from "../../i18n/index.ts";
import { getDeviceClockState, setNextStepMessage, type StepMessage } from "../../platform/index.ts";

/** The kinds of files the message counts by name, in the order it lists them; all others count as “Dateien”. */
const NAMED_KINDS = ["video", "audio", "photo"] as const satisfies readonly SourceRow["kind"][];
type CountedKind = (typeof NAMED_KINDS)[number] | "other";

/** “1 Video”, “5 Fotos”: a count of files of one kind. */
const KIND_COUNT_TEXT = {
  /* lingui-set comment="Part of the message after a clock was synced: how many files of one kind moved" */
  video: (count) => msg`${plural(count, { one: "# Video", other: "# Videos" })}`,
  audio: (count) => msg`${plural(count, { one: "# Tonaufnahme", other: "# Tonaufnahmen" })}`,
  photo: (count) => msg`${plural(count, { one: "# Foto", other: "# Fotos" })}`,
  other: (count) => msg`${plural(count, { one: "# Datei", other: "# Dateien" })}`,
  /* lingui-reset */
} as const satisfies Record<CountedKind, (count: number) => MessageDescriptor>;

/**
 * What to say after the clock of a device was synced.
 *
 * @param stepName The name of the step that synced it, as the main process labels it (a value of `NOTIFYING_STEP`).
 * @param previousView The session before the change.
 * @param view The session after it.
 * @returns `null` when the device is gone or its clock is not synced after all: then the step's name says enough.
 */
export function getSyncedClockStepMessage(
  stepName: string,
  deviceId: string,
  previousView: Pick<SessionView, "rows">,
  view: SessionView,
  i18n: I18n,
): StepMessage | null {
  const device = view.devices.find((candidate) => candidate.id === deviceId);
  if (!device) return null;
  const { kind, aheadOfReferenceMs } = getDeviceClockState(device, view);
  if (kind !== "synced" || aheadOfReferenceMs === null) return null;
  return {
    stepName,
    lead: formatClockSentence(device.label, aheadOfReferenceMs, i18n),
    text: formatMovedFilesSentence(findMovedFiles(deviceId, previousView.rows, view.rows), i18n),
  };
}

/**
 * Leaves the sentences about a clock that was just synced for the message with “Rückgängig” that follows the step
 * (`setNextStepMessage`). Called as the change succeeds, with the view it answered. Parameters as in
 * `getSyncedClockStepMessage`.
 */
export function announceSyncedClock(
  stepName: string,
  deviceId: string,
  previousView: Pick<SessionView, "rows">,
  view: SessionView,
  i18n: I18n,
): void {
  const stepMessage = getSyncedClockStepMessage(stepName, deviceId, previousView, view, i18n);
  if (stepMessage) setNextStepMessage(stepMessage);
}

/** “Handy Testperson A geht 0:12 vor.” */
function formatClockSentence(deviceLabel: string, aheadOfReferenceMs: number, i18n: I18n): string {
  const offset = formatOffsetDigits(aheadOfReferenceMs, i18n.locale);
  /* lingui-set comment="First sentence of the message after a clock was synced; {deviceLabel}: name of the device; {offset}: how far its clock is off, m:ss, with whole days in front" */
  if (aheadOfReferenceMs === 0) return i18n._(msg`${deviceLabel} geht richtig.`);
  return aheadOfReferenceMs < 0
    ? i18n._(msg`${deviceLabel} geht ${offset} nach.`)
    : i18n._(msg`${deviceLabel} geht ${offset} vor.`);
  /* lingui-reset */
}

/** The files of a device that lie elsewhere after a change, and how far they moved (later is positive). */
interface MovedFiles {
  files: readonly SourceRow[];
  shiftDurationMs: number;
}

/**
 * The files of the device whose place on the axis changed. They all move by the same span, the change of the
 * device's clock; the span is read from the first of them.
 */
function findMovedFiles(deviceId: string, previousRows: readonly SourceRow[], rows: readonly SourceRow[]): MovedFiles {
  const previousStartBySourceId = new Map(previousRows.map((row) => [row.id, row.startPlainDateTimeMs]));
  const getShiftDurationMs = (row: SourceRow) => {
    const previousStartPlainDateTimeMs = previousStartBySourceId.get(row.id) ?? null;
    if (previousStartPlainDateTimeMs === null || row.startPlainDateTimeMs === null) return 0;
    return row.startPlainDateTimeMs - previousStartPlainDateTimeMs;
  };
  const files = rows.filter((row) => row.deviceId === deviceId && getShiftDurationMs(row) !== 0);
  return { files, shiftDurationMs: files[0] ? getShiftDurationMs(files[0]) : 0 };
}

/** “1 Video und 5 Fotos liegen jetzt 0:12 Min. früher.”; empty when no file moved. */
function formatMovedFilesSentence({ files, shiftDurationMs }: MovedFiles, i18n: I18n): string {
  if (files.length === 0) return "";
  const toCountedKind = (row: SourceRow): CountedKind =>
    NAMED_KINDS.find((namedKind) => namedKind === row.kind) ?? "other";
  const countedKinds: readonly CountedKind[] = [...NAMED_KINDS, "other"];
  const kindCounts = countedKinds
    .map((countedKind) => ({ countedKind, count: files.filter((row) => toCountedKind(row) === countedKind).length }))
    .filter(({ count }) => count > 0)
    .map(({ countedKind, count }) => i18n._(KIND_COUNT_TEXT[countedKind](count)));
  const fileList = new Intl.ListFormat(i18n.locale, { type: "conjunction" }).format(kindCounts);
  const shift = formatOffsetDigits(shiftDurationMs, i18n.locale);
  const fileCount = files.length;
  /* lingui-set comment="Second sentence of the message after a clock was synced; {fileList}: counts per kind, such as “1 Video und 5 Fotos”; {shift}: m:ss; the plural follows the number of files" */
  return shiftDurationMs < 0
    ? i18n._(
        msg`${plural(fileCount, { one: `${fileList} liegt jetzt ${shift} Min. früher.`, other: `${fileList} liegen jetzt ${shift} Min. früher.` })}`,
      )
    : i18n._(
        msg`${plural(fileCount, { one: `${fileList} liegt jetzt ${shift} Min. später.`, other: `${fileList} liegen jetzt ${shift} Min. später.` })}`,
      );
  /* lingui-reset */
}
