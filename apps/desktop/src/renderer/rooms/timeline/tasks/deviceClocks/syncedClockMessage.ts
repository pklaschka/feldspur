/**
 * The sentences for the message after a clock was synced (a suggestion accepted, an anchor set): how far the
 * device's clock is off now, and which of its files moved how far. Read from the view the change answered, which
 * says where the moved files lay before (`SessionView.placementsBeforeChange`), so the message says what happened
 * and not what was expected. Pure functions; the catalog is passed in.
 */
import { roundToMultiple } from "@feldspur/core/round";
import type { I18n } from "@lingui/core";
import { msg, plural } from "@lingui/core/macro";
import { SECOND_DURATION_MS } from "@feldspur/core/time";
import type { SessionView, SourceView } from "../../../../../shared/api/index.ts";
import {
  formatDurationDigitsWithDays,
  formatDurationWithDaysAndUnit,
  SOURCE_KIND_COUNT,
  SOURCE_KINDS,
} from "../../../../i18n/index.ts";
import { setPendingUndoMessageText, type UndoMessageText } from "../../../../platform/index.ts";
import { getDeviceClockState } from "../../../../model/index.ts";

/** The files of a device that lie elsewhere after a change, and how far they moved (later is positive). */
interface MovedFiles {
  files: readonly SourceView[];
  placementChangeDurationMs: number;
}

/**
 * Leaves the sentences about a clock that was just synced for the message with “Rückgängig” that follows the step
 * (`setPendingUndoMessageText`). Called as the change succeeds, with the view it answered. Parameters as in
 * `getSyncedClockUndoMessageText`.
 */
export function setSyncedClockUndoMessageText(
  stepName: string,
  deviceId: string,
  sessionView: SessionView,
  i18n: I18n,
): void {
  const undoMessageText = getSyncedClockUndoMessageText(stepName, deviceId, sessionView, i18n);
  if (undoMessageText) setPendingUndoMessageText(undoMessageText);
}

/**
 * What to say after the clock of a device was synced.
 *
 * @param stepName The name of the step that synced it, as the main process labels it (a value of `NOTIFYING_STEP`).
 * @param sessionView The session after the change, as the change answered it.
 * @returns `null` when the device is gone or its clock is not synced after all: then the step's name says enough.
 */
export function getSyncedClockUndoMessageText(
  stepName: string,
  deviceId: string,
  sessionView: SessionView,
  i18n: I18n,
): UndoMessageText | null {
  const device = sessionView.devices.find((candidate) => candidate.id === deviceId);
  if (!device) return null;
  const { kind, aheadOfReferenceMs } = getDeviceClockState(device, sessionView);
  if (kind !== "synced" || aheadOfReferenceMs === null) return null;
  return {
    stepName,
    lead: formatClockSentence(device.label, aheadOfReferenceMs, i18n),
    text: formatMovedFilesSentence(findMovedFiles(deviceId, sessionView), i18n),
  };
}

/** “Handy Testperson A geht 0:12 vor.” */
function formatClockSentence(deviceLabel: string, aheadOfReferenceMs: number, i18n: I18n): string {
  const clockOffsetDigits = formatDurationDigitsWithDays(aheadOfReferenceMs, i18n.locale);
  /* lingui-set comment="First sentence of the message after a clock was synced; {deviceLabel}: name of the device; {clockOffsetDigits}: how far its clock is off, m:ss, with whole days in front" */
  if (aheadOfReferenceMs === 0) return i18n._(msg`${deviceLabel} geht richtig.`);
  return aheadOfReferenceMs < 0
    ? i18n._(msg`${deviceLabel} geht ${clockOffsetDigits} nach.`)
    : i18n._(msg`${deviceLabel} geht ${clockOffsetDigits} vor.`);
  /* lingui-reset */
}

/**
 * The files of the device whose place on the axis changed. They all move by the same span, the change of the
 * device's clock; the span is read from the first of them.
 */
function findMovedFiles(deviceId: string, sessionView: SessionView): MovedFiles {
  const previousStartBySourceId = new Map(
    sessionView.placementsBeforeChange.map((placement) => [placement.sourceId, placement.startPlainDateTimeMs]),
  );
  const getPlacementChangeDurationMs = (source: SourceView) => {
    const previousStartPlainDateTimeMs = previousStartBySourceId.get(source.id);
    if (previousStartPlainDateTimeMs === undefined || source.startPlainDateTimeMs === null) return 0;
    return source.startPlainDateTimeMs - previousStartPlainDateTimeMs;
  };
  const files = sessionView.sources.filter(
    (source) => source.deviceId === deviceId && getPlacementChangeDurationMs(source) !== 0,
  );
  return { files, placementChangeDurationMs: files[0] ? getPlacementChangeDurationMs(files[0]) : 0 };
}

/**
 * “1 Video und 5 Fotos liegen jetzt 0:12 Min. früher.”; empty when no file moved by a second or more. From one hour on
 * the unit is hours (“1:00:12 Std.”), as a camera set to another time zone is off by whole hours.
 */
function formatMovedFilesSentence({ files, placementChangeDurationMs }: MovedFiles, i18n: I18n): string {
  // `formatDurationWithDaysAndUnit` writes whole seconds: a shift below half a second shows as “0:00” and is not worth
  // a sentence.
  const roundedPlacementChangeDurationMs = roundToMultiple(Math.abs(placementChangeDurationMs), SECOND_DURATION_MS);
  if (files.length === 0 || roundedPlacementChangeDurationMs === 0) return "";
  const sourceKindCounts = SOURCE_KINDS.map((sourceKind) => ({
    sourceKind,
    count: files.filter((source) => source.sourceKind === sourceKind).length,
  }))
    .filter(({ count }) => count > 0)
    .map(({ sourceKind, count }) => i18n._(SOURCE_KIND_COUNT[sourceKind](count)));
  const fileList = new Intl.ListFormat(i18n.locale, { type: "conjunction" }).format(sourceKindCounts);
  const placementChangeDuration = formatDurationWithDaysAndUnit(placementChangeDurationMs, i18n);
  const fileCount = files.length;
  /* lingui-set comment="Second sentence of the message after a clock was synced; {fileList}: counts per kind, such as “1 Video und 5 Fotos”; {placementChangeDuration}: with its unit, like 0:12 Min. or 1:00:12 Std.; the plural follows the number of files" */
  return placementChangeDurationMs < 0
    ? i18n._(
        msg`${plural(fileCount, { one: `${fileList} liegt jetzt ${placementChangeDuration} früher.`, other: `${fileList} liegen jetzt ${placementChangeDuration} früher.` })}`,
      )
    : i18n._(
        msg`${plural(fileCount, { one: `${fileList} liegt jetzt ${placementChangeDuration} später.`, other: `${fileList} liegen jetzt ${placementChangeDuration} später.` })}`,
      );
  /* lingui-reset */
}
