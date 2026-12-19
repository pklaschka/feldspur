/**
 * Changes researchers make by hand: entering times of day, marking announced times, switching evidence off, setting
 * volume and page numbers. Without Electron, so it can be tested directly.
 *
 * `ipc/sync.ts` and `ipc/review.ts` register these functions as undo steps. Reading typed times and positions lives in
 * `typed-times.ts`, decisions on conflicts and confirmations in `decisions.ts`, anchors set by hand and accepting
 * suggestions in `anchors.ts`.
 * Almost all functions return the session id so the caller can build the new view (`handleSessionChange`).
 */
import {
  combineUncertainty,
  findDeviceClockEvidence,
  getDeviceClockStartPlainDateTimeMs,
  VOLUME_MANUAL_RANGE_DB,
  type Id,
  type ProjectStore,
  type VolumeSetting,
} from "@feldspur/core";
import { getPlacedFiles, parseMediaPosition, parsePlainTimeStringNear } from "./typed-times.ts";
import { dropChecks } from "./decisions.ts";
import {
  PRECISION_UNCERTAINTY_MS,
  type PageNumberingInput,
  type TimeEvidenceInput,
  type TimeOrigin,
} from "../shared/api.ts";
import { getPlainDateTimeRangeNearPoint, type PlainDateTimeMs } from "@feldspur/core/time";
import { defineErrors, type ErrorsOf, input, state } from "@feldspur/core/errors";

const E = defineErrors("main/edits", {
  fileWithoutDevice: state(),
  referenceHasNoOffset: state(),
  noDeviceTime: state(),
  diaryTimeFromNote: state(),
  positionPastEnd: input(),
  spokenTimeNeedsSound: state(),
  readEvidenceOnlyDisable: state(),
  noSound: state<{ label: string }>(),
  noPages: input(),
  notDiaryPage: state<{ label: string }>(),
  pageNumber: input(),
  pagesOtherSessions: state(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type EditsErrors = ErrorsOf<typeof E>;

/** How the accompanying log names where a time of day entered by hand comes from. */
const TIME_ORIGIN_IN_LOG = {
  estimated: "geschätzt",
  read: "abgelesen",
  diary: "aus dem Tagebuch",
} as const satisfies Record<TimeOrigin, string>;

/**
 * Derive the clock offset of the whole device from a time set by hand in one file: the device clock showed X at this
 * point, the real time was Y. All other files of the device follow.
 */
function syncDeviceClock(
  store: ProjectStore,
  sourceId: Id,
  atMediaMs: number,
  plainDateTimeMs: PlainDateTimeMs,
  uncertaintyMs: number,
): void {
  const source = store.getSource(sourceId);
  const device = source.deviceId ? store.getDevice(source.deviceId) : undefined;
  if (!device) throw E.fileWithoutDevice();
  if (device.isReference) throw E.referenceHasNoOffset();
  const timeZone = store.getSession(source.sessionId).timeZone;
  const deviceClockEvidence = findDeviceClockEvidence(
    store.listEvidence(source.sessionId).filter((evidence) => evidence.sourceId === sourceId),
  );
  if (!deviceClockEvidence) throw E.noDeviceTime();
  const deviceClockPlainDateTimeMs =
    getDeviceClockStartPlainDateTimeMs(deviceClockEvidence, device, timeZone) + atMediaMs;
  store.updateDevice(device.id, {
    offsetBasis: "manual",
    clockOffsetMs: Math.round(deviceClockPlainDateTimeMs - plainDateTimeMs),
    clockOffsetUncertaintyMs: combineUncertainty(uncertaintyMs, deviceClockEvidence.uncertaintyMs),
  });
}

/** The words the evidence carries into the accompanying log: how the time was given, where from, and the note. */
function formatTimeEvidenceDetail(input: TimeEvidenceInput, whereInMedia: string): string {
  const originWords = input.kind === "manual" && input.origin ? `, ${TIME_ORIGIN_IN_LOG[input.origin]}` : "";
  const howGiven = input.kind === "spoken" ? `Angesagt${whereInMedia}` : `Von Hand${whereInMedia}${originWords}`;
  return howGiven + (input.note ? `: ${input.note}` : "");
}

/** Create a time of day entered by hand or an announced time of day as time evidence. Returns the session id. */
export function addTimeEvidence(store: ProjectStore, input: TimeEvidenceInput): Id {
  const source = store.getSource(input.sourceId);
  if (source.kind === "diary") throw E.diaryTimeFromNote();
  const session = store.getSession(source.sessionId);
  const atMediaMs = parseMediaPosition(input.atMediaPosition);
  if (source.durationMs !== null && atMediaMs > source.durationMs) throw E.positionPastEnd();
  if (input.kind === "spoken" && source.kind !== "audio" && source.kind !== "video") {
    throw E.spokenTimeNeedsSound();
  }
  // Reference for the day: the point in the source by its current position, otherwise the session's recordings.
  const placedFiles = getPlacedFiles(store, session.id);
  const sourceStartPlainDateTimeMs =
    placedFiles.find((placedFile) => placedFile.sourceId === source.id)?.startPlainDateTimeMs ?? null;
  const nearPlainDateTimeRange = getPlainDateTimeRangeNearPoint(
    sourceStartPlainDateTimeMs === null ? null : sourceStartPlainDateTimeMs + atMediaMs,
    placedFiles,
  );
  const plainDateTimeMs = parsePlainTimeStringNear(session.date, input.plainTimeString, nearPlainDateTimeRange);
  const whereInMedia = atMediaMs ? ` bei ${input.atMediaPosition.trim()}` : "";
  const uncertaintyMs = PRECISION_UNCERTAINTY_MS[input.precision];
  if (input.syncDevice && input.kind === "manual")
    syncDeviceClock(store, source.id, atMediaMs, plainDateTimeMs, uncertaintyMs);
  // A new time replaces an earlier confirmation: what was confirmed was the old position.
  if (input.kind === "manual") dropChecks(store, source.sessionId, source.id);
  store.addEvidence({
    sourceId: source.id,
    kind: input.kind,
    clock: "reference",
    atMediaMs,
    plainDateTimeMs,
    uncertaintyMs,
    detail: formatTimeEvidenceDetail(input, whereInMedia),
    raw: input.plainTimeString.trim(),
  });
  return session.id;
}

/** Only evidence entered by hand may be deleted; evidence read from files can only be switched off. */
export function removeEvidence(store: ProjectStore, evidenceId: Id): Id {
  const evidence = store.getEvidence(evidenceId);
  if (evidence.kind !== "manual" && evidence.kind !== "spoken" && evidence.kind !== "checked")
    throw E.readEvidenceOnlyDisable();
  store.deleteEvidence(evidenceId);
  return store.getSource(evidence.sourceId).sessionId;
}

/** Switch time evidence on or off: switched-off evidence does not count for the position but stays visible. */
export function toggleEvidence(store: ProjectStore, evidenceId: Id, enabled: boolean): Id {
  const evidence = store.getEvidence(evidenceId);
  store.setEvidenceEnabled(evidenceId, enabled);
  return store.getSource(evidence.sourceId).sessionId;
}

/** Set the volume setting of an audio or video source. */
export function setVolumeSetting(store: ProjectStore, sourceId: Id, volumeSetting: VolumeSetting): Id {
  const source = store.getSource(sourceId);
  if (source.kind !== "audio" && source.kind !== "video") throw E.noSound({ label: source.label });
  const [lowestGainDb, highestGainDb] = VOLUME_MANUAL_RANGE_DB;
  const manualGainDb = Math.min(highestGainDb, Math.max(lowestGainDb, volumeSetting.manualGainDb));
  store.updateSource(sourceId, {
    volumeMode: volumeSetting.mode,
    // Stored to a tenth of a decibel; finer steps cannot be heard.
    volumeManualGainDb: Math.round(manualGainDb * 10) / 10,
    isVolumeCompressed: volumeSetting.isCompressed,
  });
  return source.sessionId;
}

/** The highest page number accepted for a notebook page. */
const HIGHEST_PAGE_NUMBER = 99_999;

/** Whether `pageNumber` can stand on a notebook page: a whole number from 0 to `HIGHEST_PAGE_NUMBER`. */
function isPageNumber(pageNumber: number): boolean {
  return Number.isInteger(pageNumber) && pageNumber >= 0 && pageNumber <= HIGHEST_PAGE_NUMBER;
}

/** Set the page numbering of diary scans; all in one step. */
export function setPageNumbering(store: ProjectStore, items: PageNumberingInput[]): Id {
  if (!items.length) throw E.noPages();
  let sessionId: Id | null = null;
  store.transaction(() => {
    for (const item of items) {
      const source = store.getSource(item.sourceId);
      if (source.kind !== "diary") throw E.notDiaryPage({ label: source.label });
      if (item.firstPage !== null && !isPageNumber(item.firstPage)) throw E.pageNumber();
      if (sessionId && source.sessionId !== sessionId) throw E.pagesOtherSessions();
      sessionId = source.sessionId;
      store.updateSource(item.sourceId, { firstPage: item.firstPage, pageSpread: item.spread });
    }
  });
  return sessionId!;
}
