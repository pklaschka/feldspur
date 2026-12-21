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
import type { DiaryPatch, DiaryEntryFrame } from "../shared/api.ts";
import { dropRefsTo, setDiaryEntryContext } from "./context.ts";
import { findMarginNoteHost, releaseMarginNotes } from "./margin-notes.ts";
import { getLabelledScanPageOf, getSessionViewBasis } from "./view-basis.ts";
import { getSessionDiaryEntriesInReadingOrder } from "./view-diary.ts";
import { parsePlainTimeStringNear, getSessionPlainDateTimeRange } from "./typed-times.ts";
import { defineErrors, type ErrorsOf, input, missing, state } from "@feldspur/core/errors";
import { getLookbackDurationMs } from "./lookback.ts";

const E = defineErrors("main/diary", {
  diaryEntryFrameNeedsDiaryScan: state(),
  diaryEntryFrameTooSmall: input(),
  diaryScanOtherSession: state(),
  diaryEntryFrameNotFound: missing(),
  diaryPageNumber: input(),
  lookback: input(),
  marginNoteNeedsDiaryEntry: state(),
  marginNoteHostInvalid: state(),
  marginNoteHasNoTime: state(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type DiaryErrors = ErrorsOf<typeof E>;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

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

function requireDiaryScanFile(store: ProjectStore, sourceId: Id) {
  const source = store.getSource(sourceId);
  if (source.kind !== "diary") throw E.diaryEntryFrameNeedsDiaryScan();
  return source;
}

/**
 * A frame drawn on a scan page marked as having no entry (= „Auf dieser Scanseite steht kein Eintrag“) takes the mark
 * away, in the same step as the frame: undoing it brings back both.
 */
function clearNoDiaryEntryMark(
  store: ProjectStore,
  source: { id: Id; partOf: Id | null },
  scanPageIndex: number,
): void {
  const scanId = source.partOf ?? source.id;
  if (store.getScanPage(scanId, scanPageIndex).hasNoDiaryEntry)
    store.updateScanPage(scanId, scanPageIndex, { hasNoDiaryEntry: false });
}

/**
 * New entry with a frame on a page (which then no longer counts as having no entry). It takes its form (short form or
 * full text) from the most recently created entry of the session being typed up; “Nur Scan” (scan only) is not taken
 * over.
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
  const typed = store.listDiaryEntries(source.sessionId).filter((earlier) => earlier.mode !== "scan");
  const diaryEntry = store.addDiaryEntry({
    sessionId: source.sessionId,
    frames: [{ sourceId, ...cleaned }],
    notedAtPlainDateTimeMs: null,
    mode: typed.at(-1)?.mode ?? "short",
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
 * Whether a patch decides how much of the entry stands as text (= „abgetippt“): it chooses “scan”, or it touches form
 * or text and the form chosen then has text. Emptying the text decides nothing, and takes nothing back either.
 *
 * @param patchedDiaryEntry The entry with the patch applied.
 */
function isTypedUpByPatch(patch: DiaryPatch, patchedDiaryEntry: DiaryEntry): boolean {
  if (patch.mode === undefined && patch.shortText === undefined && patch.fullText === undefined) return false;
  if (patchedDiaryEntry.mode === "scan") return patch.mode === "scan";
  return (patchedDiaryEntry.mode === "short" ? patchedDiaryEntry.shortText : patchedDiaryEntry.fullText).trim() !== "";
}

/** Say whether an entry counts as typed up (= „abgetippt“), whatever its form and text. Returns the session id. */
export function setDiaryEntryTypedUp(store: ProjectStore, diaryEntryId: Id, isTypedUp: boolean): Id {
  return store.updateDiaryEntry(diaryEntryId, { isTypedUp }).sessionId;
}

/**
 * Change noted-at time, lookback, title, form and text of an entry; only the fields given. The noted-at time arrives as
 * a time of day without a date and is assigned to the matching day (`parsePlainTimeNear`). Returns the session id.
 */
export function patchDiaryEntry(store: ProjectStore, diaryEntryId: Id, patch: DiaryPatch): Id {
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
  if (patch.mode !== undefined) next.mode = patch.mode;
  if (patch.shortText !== undefined) next.shortText = patch.shortText;
  if (patch.fullText !== undefined) next.fullText = patch.fullText;
  if (isTypedUpByPatch(patch, { ...diaryEntry, ...next })) next.isTypedUp = true;
  store.updateDiaryEntry(diaryEntryId, next);
  return diaryEntry.sessionId;
}

/**
 * New entry „Mit Uhrzeit“ without a frame (= „Eintrag ohne Scan“), e.g. for a note that was never scanned. It takes
 * its form from the most recently created typed-up entry, as `createDiaryEntry` does.
 */
export function createDiaryEntryWithoutScan(store: ProjectStore, sessionId: Id): DiaryEntry {
  store.getSession(sessionId);
  const typed = store.listDiaryEntries(sessionId).filter((diaryEntry) => diaryEntry.mode !== "scan");
  return store.addDiaryEntry({
    sessionId,
    frames: [],
    notedAtPlainDateTimeMs: null,
    mode: typed.at(-1)?.mode ?? "short",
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
  kind: DiaryEntryKind,
  marginNoteOfDiaryEntryId?: Id,
): Id {
  const diaryEntry = store.getDiaryEntry(diaryEntryId);
  store.transaction(() => {
    if (kind === "context") {
      setDiaryEntryContext(store, diaryEntry, true);
      return;
    }
    setDiaryEntryContext(store, diaryEntry, false);
    if (kind === "timed") {
      store.updateDiaryEntry(diaryEntryId, { marginNoteOfDiaryEntryId: null });
      return;
    }
    const hostId = getMarginNoteHostId(store, store.getDiaryEntry(diaryEntryId), marginNoteOfDiaryEntryId);
    releaseMarginNotes(store, diaryEntryId);
    store.updateDiaryEntry(diaryEntryId, { marginNoteOfDiaryEntryId: hostId, notedAtPlainDateTimeMs: null });
  });
  return diaryEntry.sessionId;
}
