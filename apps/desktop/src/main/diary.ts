/**
 * Type up diary (= „Tagebuch abtippen“): entries as frames on scanned pages, with noted-at time, short form and full
 * text. An entry can run across several pages.
 *
 * Called from `ipc/review.ts` (channels `diary:…`), for the room “Transkription” (`src/renderer/rooms/transcription/`)
 * and the task “Tagebuch” of the room “Zeitachse”. Frames (`Region`) are stored relative to the page,
 * from 0 to 1, so they do not depend on the image size. An entry's noted-at time determines, via the lookback, where it
 * stands in the chronology (`packages/core/src/resolve.ts`).
 */
import {
  contextKey,
  getDiaryEntryKind,
  type DiaryEntry,
  type DiaryEntryKind,
  type Id,
  type ProjectStore,
} from "@feldspur/core";
import type { DiaryPatch, Region } from "../shared/api.ts";
import { dropRefsTo, setDiaryEntryContext } from "./context.ts";
import { findMarginNoteHost, releaseMarginNotes } from "./margin-notes.ts";
import { getCountedScanPageOf, getSessionViewBasis } from "./view-basis.ts";
import { getSessionDiaryEntriesInReadingOrder } from "./view-diary.ts";
import { parsePlainTimeStringNear, getSessionPlainDateTimeRange } from "./typed-times.ts";
import { defineErrors, type ErrorsOf, input, missing, state } from "@feldspur/core/errors";
import { getLookbackDurationMs } from "./lookback.ts";

const E = defineErrors("main/diary", {
  regionNeedsDiaryPage: state(),
  regionTooSmall: input(),
  pageOtherSession: state(),
  regionNotFound: missing(),
  pageNumber: input(),
  lookback: input(),
  marginNoteNeedsEntry: state(),
  marginNoteHostInvalid: state(),
  marginNoteHasNoTime: state(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type DiaryErrors = ErrorsOf<typeof E>;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** Clamp a frame to the page (0 … 1, not beyond the edge); without a valid PDF page, scan page 0 applies. */
function cleanRegion(region: Region): Required<Region> {
  const left = clamp01(region.x);
  const top = clamp01(region.y);
  const scanPageIndex =
    Number.isInteger(region.scanPageIndex) && region.scanPageIndex! >= 0 ? region.scanPageIndex! : 0;
  return {
    scanPageIndex,
    x: left,
    y: top,
    width: clamp01(Math.min(region.width, 1 - left)),
    height: clamp01(Math.min(region.height, 1 - top)),
  };
}

function requirePage(store: ProjectStore, sourceId: Id) {
  const source = store.getSource(sourceId);
  if (source.kind !== "diary") throw E.regionNeedsDiaryPage();
  return source;
}

/**
 * A frame drawn on a scan page marked as having no entry (= „Auf dieser Scanseite steht kein Eintrag“) takes the mark
 * away, in the same step as the frame: undoing it brings back both.
 */
function clearNoEntryMark(store: ProjectStore, source: { id: Id; partOf: Id | null }, scanPageIndex: number): void {
  const scanId = source.partOf ?? source.id;
  if (store.getScanPage(scanId, scanPageIndex).hasNoEntry)
    store.updateScanPage(scanId, scanPageIndex, { hasNoEntry: false });
}

/**
 * New entry with a frame on a page (which then no longer counts as having no entry). It takes its form (short form or full text) from the most recently created entry of
 * the session being typed up; “Nur Scan” (scan only) is not taken over.
 */
export function createEntry(store: ProjectStore, sourceId: Id, region: Region): { sessionId: Id; entry: DiaryEntry } {
  const source = requirePage(store, sourceId);
  const cleaned = cleanRegion(region);
  if (cleaned.width < 0.01 || cleaned.height < 0.01) throw E.regionTooSmall();
  // listDiaryEntries returns entries in creation order.
  const typed = store.listDiaryEntries(source.sessionId).filter((diaryEntry) => diaryEntry.mode !== "scan");
  const entry = store.addDiaryEntry({
    sessionId: source.sessionId,
    regions: [{ sourceId, ...cleaned }],
    notedAtPlainDateTimeMs: null,
    mode: typed.at(-1)?.mode ?? "short",
  });
  clearNoEntryMark(store, source, cleaned.scanPageIndex);
  return { sessionId: source.sessionId, entry };
}

/**
 * Add a frame to an entry: its continuation on another scan page (“Ja, Rahmen auf S. 4 fortsetzen”), or a further
 * frame on a scan page it already has one on (“Weiteren Rahmen ziehen”). The frames stay in reading order: a frame on a
 * scan page the entry already lies on comes right after the entry's last frame there, before any continuation on a
 * later page; any other frame comes last.
 */
export function addRegion(store: ProjectStore, entryId: Id, sourceId: Id, region: Region): Id {
  const source = requirePage(store, sourceId);
  const diaryEntry = store.getDiaryEntry(entryId);
  if (diaryEntry.sessionId !== source.sessionId) throw E.pageOtherSession();
  const cleaned = cleanRegion(region);
  if (cleaned.width < 0.01 || cleaned.height < 0.01) throw E.regionTooSmall();
  const regions = [...diaryEntry.regions];
  const lastIndexOnSamePage = regions.findLastIndex(
    (existing) => existing.sourceId === sourceId && (existing.scanPageIndex ?? 0) === cleaned.scanPageIndex,
  );
  const insertIndex = lastIndexOnSamePage === -1 ? regions.length : lastIndexOnSamePage + 1;
  regions.splice(insertIndex, 0, { sourceId, ...cleaned });
  store.updateDiaryEntry(entryId, { regions });
  clearNoEntryMark(store, source, cleaned.scanPageIndex);
  return diaryEntry.sessionId;
}

/** Remove a frame; without frames the entry disappears. */
export function removeRegion(store: ProjectStore, entryId: Id, index: number): Id {
  const diaryEntry = store.getDiaryEntry(entryId);
  const regions = diaryEntry.regions.filter((_, regionIndex) => regionIndex !== index);
  if (regions.length) store.updateDiaryEntry(entryId, { regions });
  else deleteEntry(store, entryId);
  return diaryEntry.sessionId;
}

/**
 * Move or resize a frame. Page, source and page number stay, only the position on the scan changes; so a small
 * correction does not need a new entry.
 */
export function moveRegion(store: ProjectStore, entryId: Id, index: number, region: Region): Id {
  const diaryEntry = store.getDiaryEntry(entryId);
  const old = diaryEntry.regions[index];
  if (!old) throw E.regionNotFound();
  const { scanPageIndex: _scanPageIndex, ...box } = cleanRegion({ ...region, scanPageIndex: old.scanPageIndex ?? 0 });
  if (box.width < 0.01 || box.height < 0.01) throw E.regionTooSmall();
  store.updateDiaryEntry(entryId, {
    regions: diaryEntry.regions.map((otherRegion, regionIndex) =>
      regionIndex === index ? { ...otherRegion, ...box } : otherRegion,
    ),
  });
  return diaryEntry.sessionId;
}

/** Set the notebook page number on a frame; null = back to the scan's numbering. */
export function setRegionPage(store: ProjectStore, entryId: Id, index: number, pageNo: number | null): Id {
  const diaryEntry = store.getDiaryEntry(entryId);
  if (!diaryEntry.regions[index]) throw E.regionNotFound();
  if (pageNo !== null && (!Number.isInteger(pageNo) || pageNo < 0 || pageNo > 99_999)) throw E.pageNumber();
  const regions = diaryEntry.regions.map((otherRegion, regionIndex) => {
    if (regionIndex !== index) return otherRegion;
    const { pageNo: _old, ...rest } = otherRegion;
    return pageNo === null ? rest : { ...rest, pageNo };
  });
  store.updateDiaryEntry(entryId, { regions });
  return diaryEntry.sessionId;
}

/**
 * Delete an entry, including other entries' references to it as a context item. Its margin notes become entries of
 * their own again, without a time (`releaseMarginNotes`). Returns the session id.
 */
export function deleteEntry(store: ProjectStore, entryId: Id): Id {
  const diaryEntry = store.getDiaryEntry(entryId);
  store.transaction(() => {
    releaseMarginNotes(store, entryId);
    store.deleteDiaryEntry(entryId);
    dropRefsTo(store, diaryEntry.sessionId, [contextKey.entry(entryId)]);
  });
  return diaryEntry.sessionId;
}

/**
 * Change noted-at time, lookback, title, form and text of an entry; only the fields given. The noted-at time arrives as
 * a time of day without a date and is assigned to the matching day (`parsePlainTimeNear`). Returns the session id.
 */
export function patchEntry(store: ProjectStore, entryId: Id, patch: DiaryPatch): Id {
  const diaryEntry = store.getDiaryEntry(entryId);
  const session = store.getSession(diaryEntry.sessionId);
  const next: Partial<DiaryEntry> = {};
  if (patch.notedAtPlainTimeString?.trim() && diaryEntry.marginNoteOfEntryId !== null) throw E.marginNoteHasNoTime();
  if (patch.notedAtPlainTimeString !== undefined) {
    next.notedAtPlainDateTimeMs = patch.notedAtPlainTimeString.trim()
      ? parsePlainTimeStringNear(
          session.date,
          patch.notedAtPlainTimeString,
          getSessionPlainDateTimeRange(store, session.id),
        )
      : null;
  }
  if (patch.lookbackMinutes !== undefined) {
    const lookbackDurationMs = patch.lookbackMinutes === null ? null : getLookbackDurationMs(patch.lookbackMinutes);
    if (patch.lookbackMinutes !== null && lookbackDurationMs === null) throw E.lookback();
    next.lookbackMs = lookbackDurationMs;
  }
  if (patch.title !== undefined) next.title = patch.title.trim();
  if (patch.mode !== undefined) next.mode = patch.mode;
  if (patch.shortText !== undefined) next.shortText = patch.shortText;
  if (patch.fullText !== undefined) next.fullText = patch.fullText;
  store.updateDiaryEntry(entryId, next);
  return diaryEntry.sessionId;
}

/**
 * New entry „Mit Uhrzeit“ without a frame (= „Eintrag ohne Scan“), e.g. for a note that was never scanned. It takes
 * its form from the most recently created typed-up entry, as `createEntry` does.
 */
export function createEntryWithoutScan(store: ProjectStore, sessionId: Id): DiaryEntry {
  store.getSession(sessionId);
  const typed = store.listDiaryEntries(sessionId).filter((diaryEntry) => diaryEntry.mode !== "scan");
  return store.addDiaryEntry({
    sessionId,
    regions: [],
    notedAtPlainDateTimeMs: null,
    mode: typed.at(-1)?.mode ?? "short",
  });
}

/**
 * Answer whether an entry goes on (= „Nein, der Eintrag endet hier“, or taking that back). Returns the session id.
 */
export function confirmEntryEnd(store: ProjectStore, entryId: Id, isEndConfirmed: boolean): Id {
  const diaryEntry = store.getDiaryEntry(entryId);
  store.updateDiaryEntry(entryId, { isEndConfirmed });
  return diaryEntry.sessionId;
}

/**
 * The entry a margin note is to belong to: the one named, or the nearest timed entry (`findMarginNoteHost`).
 *
 * @throws `marginNoteNeedsEntry` if there is no timed entry; `marginNoteHostInvalid` if the named one is no timed entry
 *   of the same session.
 */
function getMarginNoteHostId(store: ProjectStore, diaryEntry: DiaryEntry, hostId: Id | undefined): Id {
  if (hostId !== undefined) {
    const host = store.getDiaryEntry(hostId);
    if (host.id === diaryEntry.id || host.sessionId !== diaryEntry.sessionId || getDiaryEntryKind(host) !== "timed")
      throw E.marginNoteHostInvalid();
    return host.id;
  }
  const basis = getSessionViewBasis(store, diaryEntry.sessionId);
  const entriesInReadingOrder = getSessionDiaryEntriesInReadingOrder(basis).map((candidate) => ({
    id: candidate.id,
    isTimed: getDiaryEntryKind(candidate) === "timed",
    frames: candidate.regions.map((region) => {
      const scanPage = getCountedScanPageOf(basis, region);
      return { ...region, scanId: scanPage.sourceId, scanPageIndex: scanPage.scanPageIndex };
    }),
  }));
  const host = findMarginNoteHost(entriesInReadingOrder, diaryEntry.id);
  if (!host) throw E.marginNoteNeedsEntry();
  return host.id;
}

/**
 * Change the kind of an entry (= „Art des Eintrags“) in one step: „Mit Uhrzeit“, „Kontext“ or „Randnotiz“. A margin
 * note loses its noted-at time and belongs to the entry named, or to the nearest timed entry (`findMarginNoteHost`).
 * An entry that becomes context or a margin note lets go of its own margin notes (`releaseMarginNotes`).
 *
 * @param marginNoteOfEntryId Only for “marginNote”: the entry it belongs to; omitted = the nearest timed entry.
 * @returns The session id.
 */
export function setEntryKind(store: ProjectStore, entryId: Id, kind: DiaryEntryKind, marginNoteOfEntryId?: Id): Id {
  const diaryEntry = store.getDiaryEntry(entryId);
  store.transaction(() => {
    if (kind === "context") {
      setDiaryEntryContext(store, diaryEntry, true);
      return;
    }
    setDiaryEntryContext(store, diaryEntry, false);
    if (kind === "timed") {
      store.updateDiaryEntry(entryId, { marginNoteOfEntryId: null });
      return;
    }
    const hostId = getMarginNoteHostId(store, store.getDiaryEntry(entryId), marginNoteOfEntryId);
    releaseMarginNotes(store, entryId);
    store.updateDiaryEntry(entryId, { marginNoteOfEntryId: hostId, notedAtPlainDateTimeMs: null });
  });
  return diaryEntry.sessionId;
}
