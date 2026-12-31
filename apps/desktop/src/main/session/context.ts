/**
 * Context (issue #108): sources and diary entries that deliberately stand without a time of day before the chronology.
 *
 * Context is a role, not a separate record: switching changes one field; time evidence, noted-at time, title and
 * references stay. The order is stored as the desired position (`contextOrder`); which number an item carries is
 * computed by the time resolution (see `getContextItems` in @feldspur/core).
 *
 * Called from `ipc/review.ts` (channels `context:…`); in the UI, the room “Material” offers “Als Kontext führen” (keep
 * as context) for a file. An item is addressed everywhere by its key: “source:<id>” or “entry:<id>”.
 *
 * The names of items written here (`getContextName`, `getContextLocation`) are German on purpose: they go into labels
 * of steps in the history, which the project file stores.
 */
import {
  getContextItems,
  contextKey,
  getScanAndDiaryPageLabel,
  getLabelledScan,
  type ContextItem,
  type DiaryEntry,
  type Id,
  type ProjectStore,
  type Source,
} from "@feldspur/core";
import type { ContextDetails } from "../../shared/api.ts";
import { releaseMarginNotes } from "../diary/margin-notes.ts";
import { createBugError, defineErrors, type ErrorsOf, defineStateError } from "@feldspur/core/errors";
import { changeWithDateFromMaterial } from "../time-evidence/material-date.ts";

/** What a context key names: a source or a diary entry. */
type ContextTarget = { kind: "source"; source: Source } | { kind: "diaryEntry"; diaryEntry: DiaryEntry };

const E = defineErrors("main/context", {
  avNotContext: defineStateError(),
  textStaysContext: defineStateError(),
  notDiaryScan: defineStateError(),
  diaryScanHasDiaryEntriesWithTime: defineStateError(),
  notContextNow: defineStateError(),
  otherSession: defineStateError(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type ContextErrors = ErrorsOf<typeof E>;

/** Audio and video go into the montage video and need a time of day for that. */
const AUDIO_VIDEO_KINDS = new Set(["audio", "video"]);

/** Name of a context item for labels in the history and in messages: title, otherwise location. */
export function getContextName(store: ProjectStore, key: string): string {
  const target = parseContextKey(store, key);
  if (target.kind === "source") return target.source.title.trim() || target.source.label;
  return target.diaryEntry.title.trim() || getDiaryEntryLocation(store, target.diaryEntry);
}

/** Short label or location for the label when reordering (“F-005”, “T-01 · S. 3, Eintrag 2”). */
export function getContextLocation(store: ProjectStore, key: string): string {
  const target = parseContextKey(store, key);
  return target.kind === "source" ? target.source.label : getDiaryEntryLocation(store, target.diaryEntry);
}

/**
 * Treat an item as context (`isContext`) or bring it back into the chronology. A new context item goes to the end, a
 * returning one to its old position, as far as that still exists.
 */
export function setContext(store: ProjectStore, key: string, isContext: boolean): Id {
  const target = parseContextKey(store, key);
  const sessionId = getTargetSessionId(target);
  if (target.kind === "source" && target.source.sourceKind === "diary") {
    if (isContext) return makeScanContext(store, target.source.id);
    store.transaction(() => {
      for (const diaryEntry of findDiaryEntriesOnScan(store, target.source))
        if (diaryEntry.role === "context") store.updateDiaryEntry(diaryEntry.id, { role: "timeline" });
      renumberContext(store, sessionId, null, null);
    });
    return sessionId;
  }
  if (target.kind === "diaryEntry") {
    if (!isContext && !target.diaryEntry.frames.length && target.diaryEntry.role === "context")
      throw E.textStaysContext();
    setDiaryEntryContext(store, target.diaryEntry, isContext);
    return sessionId;
  }
  store.transaction(() => {
    if (AUDIO_VIDEO_KINDS.has(target.source.sourceKind)) throw E.avNotContext();
    if ((target.source.role === "context") === isContext) return;
    // A photo that comes back can be the first recording with a place.
    changeWithDateFromMaterial(store, sessionId, () =>
      store.updateSource(target.source.id, { role: isContext ? "context" : "timeline" }),
    );
    renumberContext(store, sessionId, isContext ? toCanonicalKey(target) : null, target.source.contextOrder);
  });
  return sessionId;
}

/**
 * Make a diary entry context or bring it back into the chronology, keeping the context positions without gaps. A
 * context item stands for itself: it is no margin note, and its own margin notes become entries again
 * (`releaseMarginNotes`). Does nothing if the entry already has that role.
 */
export function setDiaryEntryContext(store: ProjectStore, diaryEntry: DiaryEntry, isContext: boolean): void {
  if ((diaryEntry.role === "context") === isContext) return;
  store.transaction(() => {
    if (isContext) releaseMarginNotes(store, diaryEntry.id);
    store.updateDiaryEntry(diaryEntry.id, {
      role: isContext ? "context" : "timeline",
      ...(isContext ? { marginNoteOfDiaryEntryId: null } : {}),
    });
    renumberContext(
      store,
      diaryEntry.sessionId,
      isContext ? contextKey.diaryEntry(diaryEntry.id) : null,
      diaryEntry.contextOrder,
    );
  });
}

/** Change title and “Entstanden” (created) of a context item (also while it rests in the chronology). */
export function setContextDetails(store: ProjectStore, key: string, details: ContextDetails): Id {
  const target = parseContextKey(store, key);
  const patch: { title?: string; contextMade?: string } = {};
  if (details.title !== undefined) patch.title = details.title.trim();
  if (details.made !== undefined) patch.contextMade = details.made.trim();
  if (target.kind === "source") store.updateSource(target.source.id, patch);
  else store.updateDiaryEntry(target.diaryEntry.id, patch);
  return getTargetSessionId(target);
}

/** Move a context item to position `contextPosition` (1 … n); the others move along. */
export function moveContext(store: ProjectStore, key: string, contextPosition: number): Id {
  const target = parseContextKey(store, key);
  const sessionId = getTargetSessionId(target);
  const keys = getContextItemsInOrder(store, sessionId).map((orderedItem) => orderedItem.key);
  const fromIndex = keys.indexOf(toCanonicalKey(target));
  if (fromIndex < 0) throw E.notContextNow();
  const toIndex = Math.min(keys.length - 1, Math.max(0, Math.round(contextPosition) - 1));
  keys.splice(toIndex, 0, ...keys.splice(fromIndex, 1));
  store.transaction(() => saveContextOrder(store, keys));
  return sessionId;
}

/** Position an item currently has (1 … n); 0 = not context. */
export function getContextPosition(store: ProjectStore, key: string): number {
  const target = parseContextKey(store, key);
  return (
    getContextItemsInOrder(store, getTargetSessionId(target)).findIndex(
      (orderedItem) => orderedItem.key === toCanonicalKey(target),
    ) + 1
  );
}

/** Sort once by location: diary by scan and position, photos by short label, texts without scan last. */
export function sortContextByPage(store: ProjectStore, sessionId: Id): Id {
  store.transaction(() => {
    for (const source of store.listSources(sessionId))
      if (source.contextOrder !== null) store.updateSource(source.id, { contextOrder: null });
    for (const diaryEntry of store.listDiaryEntries(sessionId))
      if (diaryEntry.contextOrder !== null) store.updateDiaryEntry(diaryEntry.id, { contextOrder: null });
    renumberContext(store, sessionId, null, null);
  });
  return sessionId;
}

/** Set a diary entry's references to context items (replaces all previous ones). */
export function setDiaryEntryRefs(store: ProjectStore, diaryEntryId: Id, refs: string[]): Id {
  const diaryEntry = store.getDiaryEntry(diaryEntryId);
  const refsToOthers = [...new Set(refs)].filter((contextRef) => contextRef !== contextKey.diaryEntry(diaryEntryId));
  for (const contextRef of refsToOthers) {
    const target = parseContextKey(store, contextRef);
    if (getTargetSessionId(target) !== diaryEntry.sessionId) throw E.otherSession();
  }
  store.updateDiaryEntry(diaryEntryId, { contextRefs: refsToOthers });
  return diaryEntry.sessionId;
}

/** New context item as plain text, without a scan (e.g. a summary typed in the evening). */
export function createContextText(store: ProjectStore, sessionId: Id, input: { title: string; text: string }): Id {
  store.getSession(sessionId);
  let diaryEntryId = "";
  store.transaction(() => {
    diaryEntryId = store.addDiaryEntry({
      sessionId,
      frames: [],
      notedAtPlainDateTimeMs: null,
      diaryEntryMode: "full",
      fullText: input.text,
      isTranscribed: true,
      role: "context",
      title: input.title.trim(),
      contextOrder: getContextItemsInOrder(store, sessionId).length + 1,
    }).id;
    renumberContext(store, sessionId, null, null);
  });
  return diaryEntryId;
}

/**
 * Remove references to an item that is being deleted (otherwise they would remain as dead keys). For entries and for
 * sources including the entries that disappear with them.
 */
export function dropRefsTo(store: ProjectStore, sessionId: Id, keys: string[]): void {
  const removedKeys = new Set(keys);
  for (const diaryEntry of store.listDiaryEntries(sessionId)) {
    if (!diaryEntry.contextRefs.some((contextRef) => removedKeys.has(contextRef))) continue;
    store.updateDiaryEntry(diaryEntry.id, {
      contextRefs: diaryEntry.contextRefs.filter((contextRef) => !removedKeys.has(contextRef)),
    });
  }
}

/** Session id the item belongs to. */
function getTargetSessionId(target: ContextTarget): Id {
  return target.kind === "source" ? target.source.sessionId : target.diaryEntry.sessionId;
}

/** Location of a diary entry: “T-01 · S. 3, Eintrag 2” or “Text ohne Scan”. */
function getDiaryEntryLocation(store: ProjectStore, diaryEntry: DiaryEntry): string {
  const firstFrame = diaryEntry.frames[0];
  if (!firstFrame) return "Text ohne Scan";
  const source = store.getSource(firstFrame.sourceId);
  // The number counts the diary entries on the same scan page (not the whole PDF), top to bottom, then left to right.
  const getFrameOnSameScanPage = (otherDiaryEntry: DiaryEntry) =>
    otherDiaryEntry.frames.find(
      (frame) => frame.sourceId === firstFrame.sourceId && frame.scanPageIndex === firstFrame.scanPageIndex,
    );
  const diaryEntriesOnScanPage = store
    .listDiaryEntries(diaryEntry.sessionId)
    .filter((otherDiaryEntry) => getFrameOnSameScanPage(otherDiaryEntry) !== undefined)
    .sort((a, b) => {
      const frameOfA = getFrameOnSameScanPage(a)!;
      const frameOfB = getFrameOnSameScanPage(b)!;
      return frameOfA.y - frameOfB.y || frameOfA.x - frameOfB.x;
    });
  const diaryEntryNumberOnScanPage =
    diaryEntriesOnScanPage.findIndex((otherDiaryEntry) => otherDiaryEntry.id === diaryEntry.id) + 1;
  const scan = source.mainImageId ? store.getSource(source.mainImageId) : source;
  const scanAndDiaryPageLabel = getScanAndDiaryPageLabel(
    getLabelledScan(scan, store.listScanPages(diaryEntry.sessionId)),
    firstFrame,
  );
  return diaryEntriesOnScanPage.length > 1
    ? `${scanAndDiaryPageLabel}, Eintrag ${diaryEntryNumberOnScanPage}`
    : scanAndDiaryPageLabel;
}

/**
 * Whole diary scan as context: without entries, one is created covering the whole scan; entries
 * without a time of day become context. Dated entries stay where they are: then it only works via the typing view.
 */
function makeScanContext(store: ProjectStore, sourceId: Id): Id {
  let scan = store.getSource(sourceId);
  if (scan.mainImageId) scan = store.getSource(scan.mainImageId);
  if (scan.sourceKind !== "diary") throw E.notDiaryScan();
  const diaryEntries = findDiaryEntriesOnScan(store, scan);
  if (diaryEntries.some((diaryEntry) => diaryEntry.role === "timeline" && diaryEntry.notedAtPlainDateTimeMs !== null))
    throw E.diaryScanHasDiaryEntriesWithTime();
  store.transaction(() => {
    const orderedCount = getContextItemsInOrder(store, scan.sessionId).length;
    if (!diaryEntries.length)
      store.addDiaryEntry({
        sessionId: scan.sessionId,
        frames: [{ sourceId: scan.id }],
        notedAtPlainDateTimeMs: null,
        diaryEntryMode: "scan",
        role: "context",
        contextOrder: orderedCount + 1,
      });
    diaryEntries
      .filter((diaryEntry) => diaryEntry.role !== "context")
      .forEach((diaryEntry, diaryEntryIndex) => {
        releaseMarginNotes(store, diaryEntry.id);
        store.updateDiaryEntry(diaryEntry.id, {
          role: "context",
          marginNoteOfDiaryEntryId: null,
          contextOrder: orderedCount + 1 + diaryEntryIndex,
        });
      });
    renumberContext(store, scan.sessionId, null, null);
  });
  return scan.sessionId;
}

/** Context items of a session in their current order (without time resolution of the sources). */
function getContextItemsInOrder(store: ProjectStore, sessionId: Id): ContextItem[] {
  return getContextItems(store.loadResolveInput(sessionId), new Map());
}

/**
 * Rewrite positions without gaps. `newKey` (just turned into context) goes to the position `previousContextOrder` it
 * had before, or to the end; all others keep their order.
 */
function renumberContext(
  store: ProjectStore,
  sessionId: Id,
  newKey: string | null,
  previousContextOrder: number | null,
): void {
  const keys = getContextItemsInOrder(store, sessionId)
    .map((orderedItem) => orderedItem.key)
    .filter((orderedKey) => orderedKey !== newKey);
  const newIndex =
    previousContextOrder !== null ? Math.min(Math.max(previousContextOrder - 1, 0), keys.length) : keys.length;
  if (newKey) keys.splice(newIndex, 0, newKey);
  saveContextOrder(store, keys);
}

/** Store desired positions 1 … n in the given order. */
function saveContextOrder(store: ProjectStore, keys: string[]): void {
  keys.forEach((key, keyIndex) => {
    const target = parseContextKey(store, key);
    const contextOrder = keyIndex + 1;
    if (target.kind === "source") {
      if (target.source.contextOrder !== contextOrder) store.updateSource(target.source.id, { contextOrder });
    } else if (target.diaryEntry.contextOrder !== contextOrder)
      store.updateDiaryEntry(target.diaryEntry.id, { contextOrder });
  });
}

/**
 * Resolve “source:<id>” or “entry:<id>”. Further images of a scan stand for their main image. The prefix “entry” stays
 * although the code says `diaryEntry`: keys are stored in project files (`DiaryEntry.contextRefs`, see `contextKey`).
 */
function parseContextKey(store: ProjectStore, key: string): ContextTarget {
  const [kind, id] = [key.slice(0, key.indexOf(":")), key.slice(key.indexOf(":") + 1)];
  if (kind === "source") {
    let source = store.getSource(id);
    if (source.mainImageId) source = store.getSource(source.mainImageId);
    return { kind: "source", source };
  }
  if (kind === "entry") return { kind: "diaryEntry", diaryEntry: store.getDiaryEntry(id) };
  throw createBugError("main/context", `Unknown context item: ${key}`);
}

/** All entries with a frame on this diary scan or one of its further images. */
function findDiaryEntriesOnScan(store: ProjectStore, scan: Source): DiaryEntry[] {
  const scanSourceIds = new Set([
    scan.id,
    ...store
      .listSources(scan.sessionId)
      .filter((source) => source.mainImageId === scan.id)
      .map((source) => source.id),
  ]);
  return store
    .listDiaryEntries(scan.sessionId)
    .filter((diaryEntry) => diaryEntry.frames.some((frame) => scanSourceIds.has(frame.sourceId)));
}

/** Key in the notation of @feldspur/core (for further images of a scan, that of the main image). */
function toCanonicalKey(target: ContextTarget): string {
  return target.kind === "source" ? contextKey.source(target.source.id) : contextKey.diaryEntry(target.diaryEntry.id);
}
