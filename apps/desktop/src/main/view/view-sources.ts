/**
 * The session's files in its view (`SourceView`, `view.ts`): each with its computed place, its time evidence, the
 * state of its original, its volume and, for diary pages, its entries. Also which files the change the view answers
 * moved (`PlacementBeforeChangeView`).
 */
import {
  getAppliedGainDb,
  getDeviceClockOffsetMs,
  getVolumeSetting,
  isAnchorEvidenceId,
  type ConflictSummary,
  type DiaryEntry,
  type Id,
  type Placement,
  type PlainDateTimeMs,
  type Role,
  type Source,
} from "@feldspur/core";
import { getVideoPictureSize, getVolumeLevels, isRecordingWithSound } from "@feldspur/media";
import type {
  DecisionView,
  EvidenceView,
  PlacementBeforeChangeView,
  SourceView,
  VolumeView,
} from "../../shared/api/index.ts";
import {
  findDeviceClockStartPlainDateTimeMs,
  getMainSourceId,
  getPersonNameOfDevice,
  isPDF,
  isPreviewableImage,
  type SessionViewBasis,
} from "./view-basis.ts";
import { getQuickFileChecks } from "../originals/index.ts";

/** The conflict summary of a file without a place: nothing to compare. */
const NO_CONFLICT: ConflictSummary = {
  state: "none",
  severity: null,
  worstDifferenceMs: 0,
  count: 0,
  staleBecause: [],
};

/**
 * One `SourceView` per file, sorted by place on the timeline (without a place last, then by label). A file without a
 * place (without time) has null in the time fields.
 */
export function getSourceViews(basis: SessionViewBasis): SourceView[] {
  const { timelineInput, resolvedTimeline } = basis;
  const fileChecks = getQuickFileChecks(timelineInput.sources);
  const volumeLevels = getVolumeLevels(basis.store, basis.sessionId, basis.analyses);
  const diaryEntriesByScanId = getDiaryEntriesByScanId(basis);
  const sourceViews = timelineInput.sources.map((source): SourceView => {
    const placement = resolvedTimeline.placements.get(source.id);
    const diaryEntriesOnScan = diaryEntriesByScanId.get(getMainSourceId(basis, source.id)) ?? [];
    const contextDiaryEntryCount = diaryEntriesOnScan.filter((diaryEntry) => diaryEntry.role === "context").length;
    const isContext =
      source.sourceKind === "diary"
        ? contextDiaryEntryCount > 0 && contextDiaryEntryCount === diaryEntriesOnScan.length
        : getRoleOfSource(basis, source) === "context";
    const device = source.deviceId ? basis.deviceById.get(source.deviceId) : undefined;
    return {
      durationMs: source.durationMs,
      pictureSize: getVideoPictureSize(source),
      sizeBytes: source.sizeBytes,
      sha256: source.sha256,
      originalPath: source.originalPath,
      file: fileChecks.get(source.id)!.state,
      uncertaintyMs: placement?.uncertaintyMs ?? null,
      evidence: getEvidenceViews(basis, source, placement),
      hasAudioAnalysis: basis.analysisBySourceId.has(source.id),
      deviceClockStartPlainDateTimeMs: findDeviceClockStartPlainDateTimeMs(basis, source),
      ...getPlacedAnalysis(basis, source, placement),
      previewable:
        (source.sourceKind === "photo" || source.sourceKind === "diary") && isPreviewableImage(source.fileName),
      isPDF: isPDF(source.fileName),
      imageDescription: source.imageDescription,
      id: source.id,
      label: source.label,
      sourceKind: source.sourceKind,
      mainImageId: source.mainImageId,
      furtherImageIds: timelineInput.sources
        .filter((image) => image.mainImageId === source.id)
        .map((image) => image.id),
      continuesSourceId: source.continuesSourceId,
      fileName: source.fileName,
      deviceId: source.deviceId,
      deviceLabel: device?.label ?? "",
      personName: getPersonNameOfDevice(basis, device),
      placementBasisKind: placement?.basis.kind ?? null,
      startPlainDateTimeMs: placement?.startPlainDateTimeMs ?? null,
      endPlainDateTimeMs: placement?.endPlainDateTimeMs ?? null,
      correctionMs: placement?.deviceCorrectionMs ?? 0,
      placementClock: placement?.clock ?? null,
      placementStatus: isContext ? "context" : (placement?.status ?? "unplaced"),
      role: source.sourceKind === "diary" ? "timeline" : getRoleOfSource(basis, source),
      diaryEntryCount: diaryEntriesOnScan.length,
      conflict: placement?.conflict ?? NO_CONFLICT,
      decision: findDecisionView(basis, placement),
      volume:
        source.sourceKind === "audio" || source.sourceKind === "video" ? getVolumeView(source, volumeLevels) : null,
    };
  });
  return sourceViews.sort(
    (a, b) =>
      (a.startPlainDateTimeMs ?? Infinity) - (b.startPlainDateTimeMs ?? Infinity) || a.label.localeCompare(b.label),
  );
}

/**
 * The files moved on the timeline by the change that the view answers, each with where it was before.
 *
 * @param previousStartPlainDateTimeMsBySourceId Where the files were before the change, by source id; empty for a view
 *   that answers no change of the session's files.
 */
export function getPlacementsBeforeChange(
  sourceViews: readonly SourceView[],
  previousStartPlainDateTimeMsBySourceId: ReadonlyMap<Id, PlainDateTimeMs>,
): PlacementBeforeChangeView[] {
  return sourceViews.flatMap((sourceView) => {
    const previousStartPlainDateTimeMs = previousStartPlainDateTimeMsBySourceId.get(sourceView.id);
    const hasMoved =
      previousStartPlainDateTimeMs !== undefined &&
      sourceView.startPlainDateTimeMs !== null &&
      previousStartPlainDateTimeMs !== sourceView.startPlainDateTimeMs;
    return hasMoved ? [{ sourceId: sourceView.id, startPlainDateTimeMs: previousStartPlainDateTimeMs }] : [];
  });
}

/** The volume of an audio or video source: its setting, the measured volume level and the resulting gain. */
function getVolumeView(source: Source, volumeLevels: Map<Id, number | null>): VolumeView {
  const volumeSetting = getVolumeSetting(source);
  const volumeLevelDb = volumeLevels.get(source.id) ?? null;
  return {
    volumeSetting,
    volumeLevelDb,
    // Without an audio track there is nothing to measure: the recording is known to be silent.
    isVolumeLevelMeasured: volumeLevels.has(source.id) || !isRecordingWithSound(source),
    appliedGainDb: getAppliedGainDb(volumeSetting, volumeLevelDb),
  };
}

/** A file's time evidence, stored and derived, each compared with the one its place rests on; that one first. */
function getEvidenceViews(basis: SessionViewBasis, source: Source, placement: Placement | undefined): EvidenceView[] {
  const deviceClock = source.deviceId ? basis.resolvedTimeline.deviceClocks.get(source.deviceId) : undefined;
  return (basis.evidenceBySourceId.get(source.id) ?? [])
    .map((evidence) => ({
      id: evidence.id,
      evidenceKind: evidence.evidenceKind,
      raw: evidence.raw,
      chosen: placement?.basis.evidenceId === evidence.id,
      enabled: evidence.enabled,
      own:
        evidence.evidenceKind === "manual" || evidence.evidenceKind === "spoken" || evidence.evidenceKind === "checked",
      derived: isAnchorEvidenceId(evidence.id),
      uncertaintyMs: evidence.uncertaintyMs,
      observedPlainDateTimeMs: evidence.plainDateTimeMs,
      deviceClockOffsetMs: getDeviceClockOffsetMs(evidence, deviceClock),
      compare: placement?.comparison.find((comparison) => comparison.evidenceId === evidence.id) ?? null,
    }))
    .sort((a, b) => Number(b.chosen) - Number(a.chosen));
}

/**
 * The decision (“geprüft”, checked) a file's place rests on.
 *
 * @returns null if the place rests on other evidence, or the file has none.
 */
function findDecisionView(basis: SessionViewBasis, placement: Placement | undefined): DecisionView | null {
  if (placement?.basis.kind !== "checked") return null;
  const checkedEvidence = basis.timelineInput.evidence.find((evidence) => evidence.id === placement.basis.evidenceId);
  if (!checkedEvidence) return null;
  return {
    evidenceId: checkedEvidence.id,
    at: checkedEvidence.decision?.at ?? null,
    reason: checkedEvidence.decision?.reason ?? "",
    placementBasisKind: checkedEvidence.decision?.placementBasisKind ?? "",
    placementBasisId: checkedEvidence.decision?.placementBasisId ?? null,
  };
}

/** Idle gaps and loud spots of an analysed recording, moved to its place on the timeline. */
function getPlacedAnalysis(
  basis: SessionViewBasis,
  source: Source,
  placement: Placement | undefined,
): Pick<SourceView, "idle" | "loudAtPlainDateTimeMs"> {
  const analysis = basis.analysisBySourceId.get(source.id);
  if (!placement || !analysis) return { idle: [], loudAtPlainDateTimeMs: [] };
  return {
    idle: analysis.idle.map((idleGap) => ({
      startPlainDateTimeMs: placement.startPlainDateTimeMs + idleGap.startMediaMs,
      endPlainDateTimeMs: placement.startPlainDateTimeMs + idleGap.endMediaMs,
    })),
    loudAtPlainDateTimeMs: analysis.loudInIdle.map((loudSpot) => placement.startPlainDateTimeMs + loudSpot.atMediaMs),
  };
}

/** The diary entries on each scan (issue #108), to show a scan with only context entries as “Kontext”. */
function getDiaryEntriesByScanId(basis: SessionViewBasis): Map<Id, DiaryEntry[]> {
  const diaryEntriesByScanId = new Map<Id, DiaryEntry[]>();
  for (const diaryEntry of basis.timelineInput.diaryEntries)
    for (const scanId of new Set(diaryEntry.frames.map((frame) => getMainSourceId(basis, frame.sourceId))))
      diaryEntriesByScanId.set(scanId, [...(diaryEntriesByScanId.get(scanId) ?? []), diaryEntry]);
  return diaryEntriesByScanId;
}

/** The role of a file; a further image or PDF page has the role of its main file. */
function getRoleOfSource(basis: SessionViewBasis, source: Source): Role {
  return source.mainImageId ? (basis.sourceById.get(source.mainImageId)?.role ?? source.role) : source.role;
}
