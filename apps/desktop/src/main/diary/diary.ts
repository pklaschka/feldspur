/**
 * Type up diary (= „Tagebuch abtippen“): entries as frames on scanned pages, with noted-at time, short form and full
 * text. An entry can run across several pages.
 *
 * Called from `ipc/review.ts` (channels `diary:…`), for the room “Transkription” (`src/renderer/rooms/transcription/`)
 * and the task “Tagebuch” of the room “Zeitachse”. Frames (`DiaryEntryFrame`) are stored relative to the page,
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
import type { DiaryEntryPatch, DiaryEntryFrame } from "../../shared/api.ts";
import { isTranscribedAfterPatch } from "../../shared/diary-transcribed.ts";
import { dropRefsTo, setDiaryEntryContext } from "../session/context.ts";
import { findMarginNoteHost, releaseMarginNotes } from "./margin-notes.ts";
import { getLabelledScanPageOf, getSessionViewBasis } from "../view/view-basis.ts";
import { getSessionDiaryEntriesInReadingOrder } from "../view/view-diary.ts";
import { parsePlainTimeStringNear, getSessionPlainDateTimeRange } from "../time-evidence/typed-times.ts";
import {
  defineErrors,
  type ErrorsOf,
  defineInputError,
  defineMissingError,
  defineStateError,
} from "@feldspur/core/errors";
import { getLookbackDurationMs } from "./lookback.ts";

const E = defineErrors("main/diary", {
  diaryEntryFrameNeedsDiaryScan: defineStateError(),
  diaryEntryFrameTooSmall: defineInputError(),
  diaryScanOtherSession: defineStateError(),
  diaryEntryFrameNotFound: defineMissingError(),
  diaryPageNumber: defineInputError(),
  lookback: defineInputError(),
  marginNoteNeedsDiaryEntry: defineStateError(),
  marginNoteHostInvalid: defineStateError(),
  marginNoteHasNoTime: defineStateError(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type DiaryErrors = ErrorsOf<typeof E>;

/**
 * New entry with a frame on a page (which then no longer counts as having no entry). It takes its entry mode (short
 * form or full text) from the most recently created entry of the session being typed up; before one is, it is “Nur
 * Scan” (scan only), the entry mode of an entry nobody has worked on (the room “Transkription” opens it with
 * “Volltext”).
 */
export function createDiaryEntry(
  store: ProjectStore,
  sourceId: Id,
  frame: DiaryEntryFrame,
): { sessionId: Id; diaryEntry: DiaryEntry } {
  const source = requireDiaryScanFile(store, sourceId);
  const cleaned = cleanDiaryEntryFrame(frame);
  if (cleaned.width < 0.01 || cleaned.height < 0.01) throw E.diaryEntryFrameTooSmall();
  // listDiaryEntries returns entries in creation order.
  const typed = store.listDiaryEntries(source.sessionId).filter((earlier) => earlier.diaryEntryMode !== "scan");
  const diaryEntry = store.addDiaryEntry({
    sessionId: source.sessionId,
    frames: [{ sourceId, ...cleaned }],
    notedAtPlainDateTimeMs: null,
    diaryEntryMode: typed.at(-1)?.diaryEntryMode ?? "scan",
  });
  clearNoDiaryEntryMark(store, source, cleaned.scanPageIndex);
  return { sessionId: source.sessionId, diaryEntry };
}

/**
 * Add a frame to an entry: its continuation on another scan page (“Ja, Rahmen auf S. 4 fortsetzen”), or a further
 * frame on a scan page it already has one on (“Weiteren Rahmen ziehen”). The frames stay in reading order: a frame on a
 * scan page the entry already lies on comes right after the entry's last frame there, before any continuation on a
 * later page; any other frame comes last.
 */
export function addDiaryEntryFrame(store: ProjectStore, diaryEntryId: Id, sourceId: Id, frame: DiaryEntryFrame): Id {
  const source = requireDiaryScanFile(store, sourceId);
  const diaryEntry = store.getDiaryEntry(diaryEntryId);
  if (diaryEntry.sessionId !== source.sessionId) throw E.diaryScanOtherSession();
  const cleaned = cleanDiaryEntryFrame(frame);
  if (cleaned.width < 0.01 || cleaned.height < 0.01) throw E.diaryEntryFrameTooSmall();
  const frames = [...diaryEntry.frames];
  const lastIndexOnSameScanPage = frames.findLastIndex(
    (existing) => existing.sourceId === sourceId && (existing.scanPageIndex ?? 0) === cleaned.scanPageIndex,
  );
  const insertIndex = lastIndexOnSameScanPage === -1 ? frames.length : lastIndexOnSameScanPage + 1;
  frames.splice(insertIndex, 0, { sourceId, ...cleaned });
  store.updateDiaryEntry(diaryEntryId, { frames });
  clearNoDiaryEntryMark(store, source, cleaned.scanPageIndex);
  return diaryEntry.sessionId;
}

/** Remove a frame; without frames the entry disappears. */
export function removeDiaryEntryFrame(store: ProjectStore, diaryEntryId: Id, index: number): Id {
  const diaryEntry = store.getDiaryEntry(diaryEntryId);
  const frames = diaryEntry.frames.filter((_, frameIndex) => frameIndex !== index);
  if (frames.length) store.updateDiaryEntry(diaryEntryId, { frames });
  else deleteDiaryEntry(store, diaryEntryId);
  return diaryEntry.sessionId;
}

/**
 * Move or resize a frame. Page, source and page number stay, only the position on the scan changes; so a small
 * correction does not need a new entry.
 */
export function moveDiaryEntryFrame(store: ProjectStore, diaryEntryId: Id, index: number, frame: DiaryEntryFrame): Id {
  const diaryEntry = store.getDiaryEntry(diaryEntryId);
  const old = diaryEntry.frames[index];
  if (!old) throw E.diaryEntryFrameNotFound();
  const { scanPageIndex: _scanPageIndex, ...box } = cleanDiaryEntryFrame({
    ...frame,
    scanPageIndex: old.scanPageIndex ?? 0,
  });
  if (box.width < 0.01 || box.height < 0.01) throw E.diaryEntryFrameTooSmall();
  store.updateDiaryEntry(diaryEntryId, {
    frames: diaryEntry.frames.map((otherFrame, frameIndex) =>
      frameIndex === index ? { ...otherFrame, ...box } : otherFrame,
    ),
  });
  return diaryEntry.sessionId;
}

/** Set the notebook page number on a frame; null = back to the scan's numbering. */
export function setDiaryEntryFrameDiaryPageNumber(
  store: ProjectStore,
  diaryEntryId: Id,
  index: number,
  diaryPageNumber: number | null,
): Id {
  const diaryEntry = store.getDiaryEntry(diaryEntryId);
  if (!diaryEntry.frames[index]) throw E.diaryEntryFrameNotFound();
  if (
    diaryPageNumber !== null &&
    (!Number.isInteger(diaryPageNumber) || diaryPageNumber < 0 || diaryPageNumber > 99_999)
  )
    throw E.diaryPageNumber();
  const frames = diaryEntry.frames.map((otherFrame, frameIndex) => {
    if (frameIndex !== index) return otherFrame;
    const { diaryPageNumber: _old, ...rest } = otherFrame;
    return diaryPageNumber === null ? rest : { ...rest, diaryPageNumber };
  });
  store.updateDiaryEntry(diaryEntryId, { frames });
  return diaryEntry.sessionId;
}

/**
 * Delete an entry, including other entries' references to it as a context item. Its margin notes become entries of
 * their own again, without a time (`releaseMarginNotes`). Returns the session id.
 */
export function deleteDiaryEntry(store: ProjectStore, diaryEntryId: Id): Id {
  const diaryEntry = store.getDiaryEntry(diaryEntryId);
  store.transaction(() => {
    releaseMarginNotes(store, diaryEntryId);
    store.deleteDiaryEntry(diaryEntryId);
    dropRefsTo(store, diaryEntry.sessionId, [contextKey.diaryEntry(diaryEntryId)]);
  });
  return diaryEntry.sessionId;
}

/**
 * Change noted-at time, lookback, title, entry mode and text of an entry; only the fields given. The noted-at time
 * arrives as a time of day without a date and is assigned to the matching day (`parsePlainTimeNear`). Returns the
 * session id.
 */
export function patchDiaryEntry(store: ProjectStore, diaryEntryId: Id, patch: DiaryEntryPatch): Id {
  const diaryEntry = store.getDiaryEntry(diaryEntryId);
  const session = store.getSession(diaryEntry.sessionId);
  const next: Partial<DiaryEntry> = {};
  if (patch.notedAtPlainTimeString?.trim() && diaryEntry.marginNoteOfDiaryEntryId !== null)
    throw E.marginNoteHasNoTime();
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
  if (patch.diaryEntryMode !== undefined) next.diaryEntryMode = patch.diaryEntryMode;
  if (patch.shortText !== undefined) next.shortText = patch.shortText;
  if (patch.fullText !== undefined) next.fullText = patch.fullText;
  next.isTranscribed = isTranscribedAfterPatch(diaryEntry, patch);
  store.updateDiaryEntry(diaryEntryId, next);
  return diaryEntry.sessionId;
}

/**
 * New entry „Mit Uhrzeit“ without a frame (= „Eintrag ohne Scan“), e.g. for a note that was never scanned. It takes
 * its entry mode from the most recently created typed-up entry, as `createDiaryEntry` does; before one is, it is full
 * text, because there is no scan to show.
 */
export function createDiaryEntryWithoutScan(store: ProjectStore, sessionId: Id): DiaryEntry {
  store.getSession(sessionId);
  const typed = store.listDiaryEntries(sessionId).filter((diaryEntry) => diaryEntry.diaryEntryMode !== "scan");
  return store.addDiaryEntry({
    sessionId,
    frames: [],
    notedAtPlainDateTimeMs: null,
    diaryEntryMode: typed.at(-1)?.diaryEntryMode ?? "full",
  });
}

/**
 * Answer whether an entry goes on (= „Nein, der Eintrag endet hier“, or taking that back). Returns the session id.
 */
export function confirmDiaryEntryEnd(store: ProjectStore, diaryEntryId: Id, isEndConfirmed: boolean): Id {
  const diaryEntry = store.getDiaryEntry(diaryEntryId);
  store.updateDiaryEntry(diaryEntryId, { isEndConfirmed });
  return diaryEntry.sessionId;
}

/**
 * Change the kind of an entry (= „Art des Eintrags“) in one step: „Mit Uhrzeit“, „Kontext“ or „Randnotiz“. A margin
 * note loses its noted-at time and belongs to the entry named, or to the nearest timed entry (`findMarginNoteHost`).
 * An entry that becomes context or a margin note lets go of its own margin notes (`releaseMarginNotes`).
 *
 * @param marginNoteOfDiaryEntryId Only for “marginNote”: the entry it belongs to; omitted = the nearest timed entry.
 * @returns The session id.
 */
export function setDiaryEntryKind(
  store: ProjectStore,
  diaryEntryId: Id,
  diaryEntryKind: DiaryEntryKind,
  marginNoteOfDiaryEntryId?: Id,
): Id {
  const diaryEntry = store.getDiaryEntry(diaryEntryId);
  store.transaction(() => {
    if (diaryEntryKind === "context") {
      setDiaryEntryContext(store, diaryEntry, true);
      return;
    }
    setDiaryEntryContext(store, diaryEntry, false);
    if (diaryEntryKind === "timed") {
      store.updateDiaryEntry(diaryEntryId, { marginNoteOfDiaryEntryId: null });
      return;
    }
    const hostId = getMarginNoteHostId(store, store.getDiaryEntry(diaryEntryId), marginNoteOfDiaryEntryId);
    releaseMarginNotes(store, diaryEntryId);
    store.updateDiaryEntry(diaryEntryId, { marginNoteOfDiaryEntryId: hostId, notedAtPlainDateTimeMs: null });
  });
  return diaryEntry.sessionId;
}

/** Clamp a frame to the page (0 … 1, not beyond the edge); without a valid PDF page, scan page 0 applies. */
function cleanDiaryEntryFrame(frame: DiaryEntryFrame): Required<DiaryEntryFrame> {
  const left = clamp01(frame.x);
  const top = clamp01(frame.y);
  const scanPageIndex = Number.isInteger(frame.scanPageIndex) && frame.scanPageIndex! >= 0 ? frame.scanPageIndex! : 0;
  return {
    scanPageIndex,
    x: left,
    y: top,
    width: clamp01(Math.min(frame.width, 1 - left)),
    height: clamp01(Math.min(frame.height, 1 - top)),
  };
}

function clamp01(value: number) {
  return Math.min(1, Math.max(0, value));
}

function requireDiaryScanFile(store: ProjectStore, sourceId: Id) {
  const source = store.getSource(sourceId);
  if (source.sourceKind !== "diary") throw E.diaryEntryFrameNeedsDiaryScan();
  return source;
}

/**
 * A frame drawn on a scan page marked as having no entry (= „Auf dieser Scanseite steht kein Eintrag“) takes the mark
 * away, in the same step as the frame: undoing it brings back both.
 */
function clearNoDiaryEntryMark(
  store: ProjectStore,
  source: { id: Id; mainImageId: Id | null },
  scanPageIndex: number,
): void {
  const scanId = source.mainImageId ?? source.id;
  if (store.getScanPage(scanId, scanPageIndex).hasNoDiaryEntry)
    store.updateScanPage(scanId, scanPageIndex, { hasNoDiaryEntry: false });
}

/**
 * The entry a margin note is to belong to: the one named, or the nearest timed entry (`findMarginNoteHost`).
 *
 * @throws `marginNoteNeedsDiaryEntry` if there is no timed entry; `marginNoteHostInvalid` if the named one is no timed
 *   entry of the same session.
 */
function getMarginNoteHostId(store: ProjectStore, diaryEntry: DiaryEntry, hostId: Id | undefined): Id {
  if (hostId !== undefined) {
    const host = store.getDiaryEntry(hostId);
    if (host.id === diaryEntry.id || host.sessionId !== diaryEntry.sessionId || getDiaryEntryKind(host) !== "timed")
      throw E.marginNoteHostInvalid();
    return host.id;
  }
  const basis = getSessionViewBasis(store, diaryEntry.sessionId);
  const diaryEntriesInReadingOrder = getSessionDiaryEntriesInReadingOrder(basis).map((candidate) => ({
    id: candidate.id,
    isTimed: getDiaryEntryKind(candidate) === "timed",
    frames: candidate.frames.map((frame) => {
      const scanPage = getLabelledScanPageOf(basis, frame);
      return { ...frame, scanId: scanPage.sourceId, scanPageIndex: scanPage.scanPageIndex };
    }),
  }));
  const host = findMarginNoteHost(diaryEntriesInReadingOrder, diaryEntry.id);
  if (!host) throw E.marginNoteNeedsDiaryEntry();
  return host.id;
}
