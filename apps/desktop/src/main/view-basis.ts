/**
 * What every part of a session's view (`view.ts`) reads: the session as loaded from the project file, its time
 * resolution and the lookups built once from both. Each part (`view-sources.ts`, `view-devices.ts`, `view-anchors.ts`,
 * `view-episodes.ts`, `view-diary.ts`, `view-notes.ts`) takes it instead of loading or resolving anything itself.
 */
import {
  findDeviceClockEvidence,
  getDiaryScansInListOrder,
  getLabelledScanPage,
  getLabelledScanPages,
  getScanPageCount,
  getDeviceClockStartPlainDateTimeMs,
  resolveTimeline,
  type AudioAnalysis,
  type Device,
  type Id,
  type Person,
  type PlainDateTimeMs,
  type ProjectStore,
  type ResolveInput,
  type ResolveResult,
  type LabelledScanPage,
  type ScanPage,
  type Source,
  type TimeEvidence,
} from "@feldspur/core";

/** The loaded session, its time resolution and the lookups the parts of the view share. */
export interface SessionViewBasis {
  store: ProjectStore;
  sessionId: Id;
  timelineInput: ResolveInput;
  resolvedTimeline: ResolveResult;
  /** The audio analyses of the session's files; empty before “Vorschläge aus den Tonspuren suchen”. */
  analyses: AudioAnalysis[];
  analysisBySourceId: Map<Id, AudioAnalysis>;
  persons: Person[];
  personNameById: Map<Id, string>;
  sourceById: Map<Id, Source>;
  deviceById: Map<Id, Device>;
  /** Each file's time evidence, stored and derived from anchors (`ResolveResult.derivedEvidence`). */
  evidenceBySourceId: Map<Id, TimeEvidence[]>;
  /** What is entered for the scan pages of the session's diary scans. */
  scanPages: ScanPage[];
  /**
   * The scan pages of each diary scan (main files only) with their labels, by source id; a PDF whose pages are not
   * counted yet has its first page only.
   */
  labelledScanPagesBySourceId: Map<Id, LabelledScanPage[]>;
}

/** Loads a session and resolves its timeline once, for all parts of its view. */
export function getSessionViewBasis(store: ProjectStore, sessionId: Id): SessionViewBasis {
  const timelineInput = store.loadResolveInput(sessionId);
  const resolvedTimeline = resolveTimeline(timelineInput);
  const persons = store.listPersons();
  const analyses = store.listAudioAnalyses(sessionId);
  const scanPages = store.listScanPages(sessionId);
  const scanPageCounts = store.getScanPageCounts(sessionId);
  const labelledScanPagesBySourceId = new Map(
    getDiaryScansInListOrder(timelineInput.sources).map((scan) => [
      scan.id,
      getLabelledScanPages(
        scanPages.filter((scanPage) => scanPage.sourceId === scan.id),
        getScanPageCount(scan, scanPageCounts) ?? 1,
      ),
    ]),
  );
  const evidenceBySourceId = new Map<Id, TimeEvidence[]>();
  for (const evidenceItem of [...timelineInput.evidence, ...resolvedTimeline.derivedEvidence]) {
    evidenceBySourceId.set(evidenceItem.sourceId, [
      ...(evidenceBySourceId.get(evidenceItem.sourceId) ?? []),
      evidenceItem,
    ]);
  }
  return {
    store,
    sessionId,
    timelineInput,
    resolvedTimeline,
    analyses,
    analysisBySourceId: new Map(analyses.map((analysis) => [analysis.sourceId, analysis])),
    persons,
    personNameById: new Map(persons.map((person) => [person.id, person.name])),
    sourceById: new Map(timelineInput.sources.map((source) => [source.id, source])),
    deviceById: new Map(timelineInput.devices.map((device) => [device.id, device])),
    evidenceBySourceId,
    scanPages,
    labelledScanPagesBySourceId,
  };
}

/**
 * The scan page a frame lies on: the main file of a further image, and the page of the frame. Beyond the counted
 * pages of a PDF (pages not counted yet) the label is counted on from what is entered.
 */
export function getLabelledScanPageOf(
  basis: SessionViewBasis,
  frame: { sourceId: Id; scanPageIndex?: number },
): LabelledScanPage & { sourceId: Id } {
  const sourceId = getMainSourceId(basis, frame.sourceId);
  const scanPageIndex = frame.scanPageIndex ?? 0;
  const labelledScanPage =
    basis.labelledScanPagesBySourceId.get(sourceId)?.[scanPageIndex] ??
    getLabelledScanPage(
      basis.scanPages.filter((scanPage) => scanPage.sourceId === sourceId),
      scanPageIndex,
    );
  return { ...labelledScanPage, sourceId };
}

/** The id of the main file a file belongs to: the main file of a further image, otherwise the file itself. */
export function getMainSourceId(basis: SessionViewBasis, sourceId: Id): Id {
  return basis.sourceById.get(sourceId)?.mainImageId ?? sourceId;
}

/**
 * What the device's clock showed at the start of a file, as syncing its clock measures it
 * (`findDeviceClockEvidence`).
 *
 * @returns null if the file carries no switched-on time of its device's clock.
 */
export function findDeviceClockStartPlainDateTimeMs(basis: SessionViewBasis, source: Source): PlainDateTimeMs | null {
  const deviceClockEvidence = findDeviceClockEvidence(basis.evidenceBySourceId.get(source.id) ?? []);
  const device = source.deviceId ? basis.deviceById.get(source.deviceId) : undefined;
  return deviceClockEvidence
    ? getDeviceClockStartPlainDateTimeMs(deviceClockEvidence, device, basis.timelineInput.session.timeZone)
    : null;
}

/** The person a device belongs to, by name; empty for a device without one. */
export function getPersonNameOfDevice(basis: SessionViewBasis, device: Device | undefined): string {
  return device?.personId ? (basis.personNameById.get(device.personId) ?? "") : "";
}

/** Image files the UI can show itself (photos, diary scans); other formats show only their name. */
const PREVIEWABLE_IMAGE_PATTERN = /\.(jpe?g|png|webp|gif)$/i;

/** Whether the UI can show the image file itself. */
export function isPreviewableImage(fileName: string): boolean {
  return PREVIEWABLE_IMAGE_PATTERN.test(fileName);
}

/** Whether the file is a PDF, whose pages the UI renders one by one. */
export function isPDF(fileName: string): boolean {
  return /\.pdf$/i.test(fileName);
}
