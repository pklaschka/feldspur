/**
 * Context (issue #108): sources and diary entries that deliberately stand without a time of day before the chronology.
 *
 * Context is a role, not a separate record: switching changes one field; time evidence, noted-at time, title and
 * references stay. The order is stored as the desired position (`contextOrder`); which number an item carries is
 * computed by the time resolution (see `getContextItems` in @feldspur/core).
 *
 * Called from `ipc/review.ts` (channels `context:…`), operated in the UI under `src/renderer/context/` and in “Tagebuch
 * abtippen” (type up diary). An item is addressed everywhere by its key: “source:<id>” or “entry:<id>”.
 */
import {
  getContextItems,
  contextKey,
  getDiaryPageLabel,
  type ContextItem,
  type DiaryEntry,
  type Id,
  type ProjectStore,
  type Source,
} from "@feldspur/core";
import type { ContextDetails } from "../shared/api.ts";
import { createBugError, defineErrors, type ErrorsOf, state } from "@feldspur/core/errors";

const E = defineErrors("main/context", {
  avNotContext: state(),
  textStaysContext: state(),
  notDiaryPage: state(),
  pageHasEntries: state(),
  notContextNow: state(),
  otherSession: state(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type ContextErrors = ErrorsOf<typeof E>;

/** Audio and video go into the montage video and need a time of day for that. */
const AUDIO_VIDEO_KINDS = new Set(["audio", "video"]);

type Target = { kind: "source"; source: Source } | { kind: "entry"; entry: DiaryEntry };

/** Resolve “source:<id>” or “entry:<id>”. Further images of a page stand for their main source. */
function parseKey(store: ProjectStore, key: string): Target {
  const [kind, id] = [key.slice(0, key.indexOf(":")), key.slice(key.indexOf(":") + 1)];
  if (kind === "source") {
    let source = store.getSource(id);
    if (source.partOf) source = store.getSource(source.partOf);
    return { kind: "source", source };
  }
  if (kind === "entry") return { kind: "entry", entry: store.getDiaryEntry(id) };
  throw createBugError("main/context", `Unknown context item: ${key}`);
}

/** Session id the item belongs to. */
function getSessionOf(target: Target): Id {
  return target.kind === "source" ? target.source.sessionId : target.entry.sessionId;
}

/** Context items of a session in their current order (without time resolution of the sources). */
function getCurrentOrder(store: ProjectStore, sessionId: Id): ContextItem[] {
  return getContextItems(store.loadResolveInput(sessionId), new Map());
}

/** Store desired positions 1 … n in the given order. */
function writeOrder(store: ProjectStore, keys: string[]): void {
  keys.forEach((key, keyIndex) => {
    const target = parseKey(store, key);
    const contextOrder = keyIndex + 1;
    if (target.kind === "source") {
      if (target.source.contextOrder !== contextOrder) store.updateSource(target.source.id, { contextOrder });
    } else if (target.entry.contextOrder !== contextOrder) store.updateDiaryEntry(target.entry.id, { contextOrder });
  });
}

/** Name of a context item for labels in the history and in messages: title, otherwise location. */
export function getContextName(store: ProjectStore, key: string): string {
  const target = parseKey(store, key);
  if (target.kind === "source") return target.source.title.trim() || target.source.label;
  return target.entry.title.trim() || getDiaryEntryLocation(store, target.entry);
}

/** Short label or location for the label when reordering (“F-005”, “T-01 · S. 3, Eintrag 2”). */
export function getContextLocation(store: ProjectStore, key: string): string {
  const target = parseKey(store, key);
  return target.kind === "source" ? target.source.label : getDiaryEntryLocation(store, target.entry);
}

/** Location of an entry: “T-01 · S. 3, Eintrag 2” or “Text ohne Scan”. */
function getDiaryEntryLocation(store: ProjectStore, diaryEntry: DiaryEntry): string {
  const first = diaryEntry.regions[0];
  if (!first) return "Text ohne Scan";
  const source = store.getSource(first.sourceId);
  const main = source.partOf ? store.getSource(source.partOf) : source;
  const onPage = store
    .listDiaryEntries(diaryEntry.sessionId)
    .filter((diaryEntryOnPage) => diaryEntryOnPage.regions.some((region) => region.sourceId === first.sourceId))
    .sort((a, b) => (a.regions[0]?.y ?? 0) - (b.regions[0]?.y ?? 0) || (a.regions[0]?.x ?? 0) - (b.regions[0]?.x ?? 0));
  const numberOnPage = onPage.findIndex((diaryEntryOnPage) => diaryEntryOnPage.id === diaryEntry.id) + 1;
  const page = getDiaryPageLabel(source.partOf ? main : source, first);
  return onPage.length > 1 ? `${page}, Eintrag ${numberOnPage}` : page;
}

/**
 * Treat an item as context (on) or bring it back into the chronology. A new context item goes to the end, a returning
 * one to its old position, as far as that still exists.
 */
export function setContext(store: ProjectStore, key: string, on: boolean): Id {
  const target = parseKey(store, key);
  const sessionId = getSessionOf(target);
  if (target.kind === "source" && target.source.kind === "diary") {
    if (on) return markPageContext(store, target.source.id);
    store.transaction(() => {
      for (const diaryEntry of findEntriesOnPage(store, target.source))
        if (diaryEntry.role === "context") store.updateDiaryEntry(diaryEntry.id, { role: "timeline" });
      placeAt(store, sessionId, null, null);
    });
    return sessionId;
  }
  store.transaction(() => {
    if (target.kind === "source") {
      if (AUDIO_VIDEO_KINDS.has(target.source.kind)) throw E.avNotContext();
      if ((target.source.role === "context") === on) return;
      store.updateSource(target.source.id, { role: on ? "context" : "timeline" });
    } else {
      if ((target.entry.role === "context") === on) return;
      if (!on && !target.entry.regions.length) throw E.textStaysContext();
      store.updateDiaryEntry(target.entry.id, { role: on ? "context" : "timeline" });
    }
    const old = target.kind === "source" ? target.source.contextOrder : target.entry.contextOrder;
    placeAt(store, sessionId, on ? toCanonicalKey(target) : null, old);
  });
  return sessionId;
}

/**
 * Rewrite positions without gaps. `key` (just turned into context) goes to the position `old` it had before, or to the
 * end; all others keep their order.
 */
function placeAt(store: ProjectStore, sessionId: Id, key: string | null, old: number | null): void {
  const keys = getCurrentOrder(store, sessionId)
    .map((orderedItem) => orderedItem.key)
    .filter((orderedKey) => orderedKey !== key);
  if (key) keys.splice(old !== null ? Math.min(Math.max(old - 1, 0), keys.length) : keys.length, 0, key);
  writeOrder(store, keys);
}

/** All entries with a frame on this diary page or one of its further images. */
function findEntriesOnPage(store: ProjectStore, page: Source): DiaryEntry[] {
  const parts = new Set([
    page.id,
    ...store
      .listSources(page.sessionId)
      .filter((source) => source.partOf === page.id)
      .map((source) => source.id),
  ]);
  return store
    .listDiaryEntries(page.sessionId)
    .filter((diaryEntry) => diaryEntry.regions.some((region) => parts.has(region.sourceId)));
}

/**
 * Whole diary page as context: without entries, one is created covering the whole page (as for a margin note); entries
 * without a time of day become context. Dated entries stay where they are: then it only works via the typing view.
 */
function markPageContext(store: ProjectStore, sourceId: Id): Id {
  let page = store.getSource(sourceId);
  if (page.partOf) page = store.getSource(page.partOf);
  if (page.kind !== "diary") throw E.notDiaryPage();
  const entries = findEntriesOnPage(store, page);
  if (entries.some((diaryEntry) => diaryEntry.role === "timeline" && diaryEntry.notedAtPlainDateTimeMs !== null))
    throw E.pageHasEntries();
  store.transaction(() => {
    const orderedCount = getCurrentOrder(store, page.sessionId).length;
    if (!entries.length)
      store.addDiaryEntry({
        sessionId: page.sessionId,
        regions: [{ sourceId: page.id }],
        notedAtPlainDateTimeMs: null,
        mode: "scan",
        role: "context",
        contextOrder: orderedCount + 1,
      });
    entries
      .filter((diaryEntry) => diaryEntry.role !== "context")
      .forEach((diaryEntry, entryIndex) =>
        store.updateDiaryEntry(diaryEntry.id, { role: "context", contextOrder: orderedCount + 1 + entryIndex }),
      );
    placeAt(store, page.sessionId, null, null);
  });
  return page.sessionId;
}

/** Change title and “Entstanden” (created) of a context item (also while it rests in the chronology). */
export function setContextDetails(store: ProjectStore, key: string, details: ContextDetails): Id {
  const target = parseKey(store, key);
  const patch: { title?: string; contextMade?: string } = {};
  if (details.title !== undefined) patch.title = details.title.trim();
  if (details.made !== undefined) patch.contextMade = details.made.trim();
  if (target.kind === "source") store.updateSource(target.source.id, patch);
  else store.updateDiaryEntry(target.entry.id, patch);
  return getSessionOf(target);
}

/** Move a context item to position `position` (1 … n); the others move along. */
export function moveContext(store: ProjectStore, key: string, position: number): Id {
  const target = parseKey(store, key);
  const sessionId = getSessionOf(target);
  const keys = getCurrentOrder(store, sessionId).map((orderedItem) => orderedItem.key);
  const from = keys.indexOf(toCanonicalKey(target));
  if (from < 0) throw E.notContextNow();
  const to = Math.min(keys.length - 1, Math.max(0, Math.round(position) - 1));
  keys.splice(to, 0, ...keys.splice(from, 1));
  store.transaction(() => writeOrder(store, keys));
  return sessionId;
}

/** Position an item currently has (1 … n); 0 = not context. */
export function getContextPosition(store: ProjectStore, key: string): number {
  const target = parseKey(store, key);
  return (
    getCurrentOrder(store, getSessionOf(target)).findIndex(
      (orderedItem) => orderedItem.key === toCanonicalKey(target),
    ) + 1
  );
}

/** Key in the notation of @feldspur/core (for further images of a page, that of the main source). */
function toCanonicalKey(target: Target): string {
  return target.kind === "source" ? contextKey.source(target.source.id) : contextKey.entry(target.entry.id);
}

/** Sort once by location: diary by page and position, photos by short label, texts without scan last. */
export function sortContextByPage(store: ProjectStore, sessionId: Id): Id {
  store.transaction(() => {
    for (const source of store.listSources(sessionId))
      if (source.contextOrder !== null) store.updateSource(source.id, { contextOrder: null });
    for (const diaryEntry of store.listDiaryEntries(sessionId))
      if (diaryEntry.contextOrder !== null) store.updateDiaryEntry(diaryEntry.id, { contextOrder: null });
    placeAt(store, sessionId, null, null);
  });
  return sessionId;
}

/** Set a diary entry's references to context items (replaces all previous ones). */
export function setEntryRefs(store: ProjectStore, entryId: Id, refs: string[]): Id {
  const diaryEntry = store.getDiaryEntry(entryId);
  const refsToOthers = [...new Set(refs)].filter((contextRef) => contextRef !== contextKey.entry(entryId));
  for (const contextRef of refsToOthers) {
    const target = parseKey(store, contextRef);
    if (getSessionOf(target) !== diaryEntry.sessionId) throw E.otherSession();
  }
  store.updateDiaryEntry(entryId, { contextRefs: refsToOthers });
  return diaryEntry.sessionId;
}

/** New context item as plain text, without a scan (e.g. a summary typed in the evening). */
export function createContextText(store: ProjectStore, sessionId: Id, input: { title: string; text: string }): Id {
  store.getSession(sessionId);
  let id = "";
  store.transaction(() => {
    id = store.addDiaryEntry({
      sessionId,
      regions: [],
      notedAtPlainDateTimeMs: null,
      mode: "full",
      fullText: input.text,
      role: "context",
      title: input.title.trim(),
      contextOrder: getCurrentOrder(store, sessionId).length + 1,
    }).id;
    placeAt(store, sessionId, null, null);
  });
  return id;
}

/**
 * Remove references to an item that is being deleted (otherwise they would remain as dead keys). For entries and for
 * sources including the entries that disappear with them.
 */
export function dropRefsTo(store: ProjectStore, sessionId: Id, keys: string[]): void {
  const gone = new Set(keys);
  for (const diaryEntry of store.listDiaryEntries(sessionId)) {
    if (!diaryEntry.contextRefs.some((contextRef) => gone.has(contextRef))) continue;
    store.updateDiaryEntry(diaryEntry.id, {
      contextRefs: diaryEntry.contextRefs.filter((contextRef) => !gone.has(contextRef)),
    });
  }
}
