/**
 * What is still open about each file of a session, in words for the companion log (`companion-log.ts`): the same open
 * work the app counts (`packages/core/src/open-work.ts`), so that whoever receives the export sees which times
 * nobody has decided yet.
 */
import {
  findOpenTimeWorkKind,
  formatDuration,
  getDiaryEntryKind,
  getScanPageCount,
  hasOpenWorkOnScanPage,
  type Id,
  type Placement,
  type ProjectStore,
  type Source,
} from "@feldspur/core";
import type { SessionTranscript } from "./session-transcript.ts";

/** What is open about the time of a file, in words; "" if nothing is. */
function formatOpenTimeWorkText(
  source: Source,
  isContext: boolean,
  { timelineInput, resolvedTimeline }: SessionTranscript,
) {
  const placement = resolvedTimeline.placements.get(source.id);
  const device = timelineInput.devices.find((candidate) => candidate.id === source.deviceId);
  const openTimeWorkKind = findOpenTimeWorkKind({
    sourceKind: source.kind,
    mainImageId: source.mainImageId,
    placementStatus: isContext ? "context" : (placement?.status ?? "unplaced"),
    conflictState: placement?.conflict.state ?? "none",
    followsUnsyncedClock:
      placement?.clock === "device" &&
      device !== undefined &&
      !device.isReference &&
      (resolvedTimeline.deviceClocks.get(device.id)?.offsetMs ?? null) === null,
  });
  switch (openTimeWorkKind) {
    case null:
      return "";
    case "conflict":
      return formatConflictText(placement!.conflict);
    case "untimed":
      return "keine Uhrzeit";
    case "uncertain":
      return "Lage unsicher";
    case "waitsForClock":
      return `Lage unsicher, Uhr von ${device!.label} nicht abgeglichen`;
  }
}

/** A contradiction between time evidence that waits for a decision, with how far the times lie apart. */
function formatConflictText({ state, worstDifferenceMs }: Placement["conflict"]): string {
  const distanceText = `größter Abstand ${formatDuration(Math.abs(worstDifferenceMs))}`;
  return state === "stale"
    ? `Widerspruch zwischen Zeitbelegen seit der Entscheidung geändert, ${distanceText}`
    : `Widerspruch zwischen Zeitbelegen, ${distanceText}`;
}

/** How many pages of each diary scan are not yet sorted, by the id of the scan. */
function getOpenScanPageCounts(store: ProjectStore, { timelineInput }: SessionTranscript): Map<Id, number> {
  const mainImageIdById = new Map(timelineInput.sources.map((source) => [source.id, source.mainImageId ?? source.id]));
  const toPageKey = (scanId: Id, scanPageIndex: number) => `${scanId}#${scanPageIndex}`;
  const getPageKeyOfFrame = (frame: { sourceId: Id; scanPageIndex?: number }) =>
    toPageKey(mainImageIdById.get(frame.sourceId) ?? frame.sourceId, frame.scanPageIndex ?? 0);
  const emptyPageKeys = new Set(
    store
      .listScanPages(timelineInput.session.id)
      .filter((scanPage) => scanPage.hasNoDiaryEntry)
      .map((scanPage) => toPageKey(scanPage.sourceId, scanPage.scanPageIndex)),
  );
  const diaryEntries = timelineInput.diaryEntries.map((diaryEntry) => ({
    pageKeys: diaryEntry.frames.map(getPageKeyOfFrame),
    lacksTime: getDiaryEntryKind(diaryEntry) === "timed" && diaryEntry.notedAtPlainDateTimeMs === null,
  }));
  const isOpen = (pageKey: string) =>
    hasOpenWorkOnScanPage(
      emptyPageKeys.has(pageKey),
      diaryEntries
        .filter(({ pageKeys }) => pageKeys.includes(pageKey))
        .map(({ pageKeys, lacksTime }) => ({ beginsHere: pageKeys[0] === pageKey, lacksTime })),
    );
  const scanPageCounts = store.getScanPageCounts(timelineInput.session.id);
  return new Map(
    timelineInput.sources
      .filter((source) => source.kind === "diary" && !source.mainImageId)
      .map((scan) => {
        const pageKeys = Array.from({ length: getScanPageCount(scan, scanPageCounts) ?? 1 }, (_, scanPageIndex) =>
          toPageKey(scan.id, scanPageIndex),
        );
        return [scan.id, pageKeys.filter(isOpen).length];
      }),
  );
}

/**
 * What is open about each file of a session, in words, by the id of the file; without the files nothing is open about.
 */
export function getOpenWorkTexts(store: ProjectStore, sessionTranscript: SessionTranscript): Map<Id, string> {
  const openScanPageCounts = getOpenScanPageCounts(store, sessionTranscript);
  const openWorkTexts = new Map<Id, string>();
  for (const source of sessionTranscript.timelineInput.sources) {
    const openScanPageCount = openScanPageCounts.get(source.id) ?? 0;
    const openWorkText = openScanPageCount
      ? `${openScanPageCount} ${openScanPageCount === 1 ? "Scanseite" : "Scanseiten"} nicht eingeordnet`
      : formatOpenTimeWorkText(source, source.role === "context", sessionTranscript);
    if (openWorkText) openWorkTexts.set(source.id, openWorkText);
  }
  return openWorkTexts;
}
