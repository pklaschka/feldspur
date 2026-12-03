/**
 * Context (issue #108): sources and diary entries that deliberately stand without a time of day before the chronology.
 *
 * Context is a role, not a separate record: switching changes one field; time evidence, noted-at time, title and
 * references stay. The order is stored as the desired position (`contextOrder`); which number an item carries is
 * computed by the time resolution (see `contextItems` in @feldspur/core).
 *
 * Called from `ipc/review.ts` (channels `context:…`), operated in the UI under `src/renderer/context/` and in “Tagebuch
 * abtippen” (type up diary). An item is addressed everywhere by its key: “source:<id>” or “entry:<id>”.
 */
import {
  contextItems,
  contextKey,
  diaryPageLabel,
  type ContextItem,
  type DiaryEntry,
  type Id,
  type ProjectStore,
  type Source,
} from "@feldspur/core";
import type { ContextDetails } from "../shared/api.ts";
import { bug, defineErrors, type ErrorsOf, state } from "@feldspur/core/errors";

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
const AV = new Set(["audio", "video"]);

type Target = { kind: "source"; source: Source } | { kind: "entry"; entry: DiaryEntry };

/** Resolve “source:<id>” or “entry:<id>”. Further images of a page stand for their main source. */
function parseKey(s: ProjectStore, key: string): Target {
  const [kind, id] = [key.slice(0, key.indexOf(":")), key.slice(key.indexOf(":") + 1)];
  if (kind === "source") {
    let source = s.getSource(id);
    if (source.partOf) source = s.getSource(source.partOf);
    return { kind: "source", source };
  }
  if (kind === "entry") return { kind: "entry", entry: s.getDiaryEntry(id) };
  throw bug("main/context", `Unknown context item: ${key}`);
}

/** Session id the item belongs to. */
function sessionOf(t: Target): Id {
  return t.kind === "source" ? t.source.sessionId : t.entry.sessionId;
}

/** Context items of a session in their current order (without time resolution of the sources). */
function currentOrder(s: ProjectStore, sessionId: Id): ContextItem[] {
  return contextItems(s.loadResolveInput(sessionId), new Map());
}

/** Store desired positions 1 … n in the given order. */
function writeOrder(s: ProjectStore, keys: string[]): void {
  keys.forEach((key, i) => {
    const t = parseKey(s, key);
    if (t.kind === "source") {
      if (t.source.contextOrder !== i + 1) s.updateSource(t.source.id, { contextOrder: i + 1 });
    } else if (t.entry.contextOrder !== i + 1) s.updateDiaryEntry(t.entry.id, { contextOrder: i + 1 });
  });
}

/** Name of a context item for labels in the history and in messages: title, otherwise location. */
export function contextName(s: ProjectStore, key: string): string {
  const t = parseKey(s, key);
  if (t.kind === "source") return t.source.title.trim() || t.source.label;
  return t.entry.title.trim() || entryFind(s, t.entry);
}

/** Short label or location for the label when reordering (“F-005”, “T-01 · S. 3, Eintrag 2”). */
export function contextFind(s: ProjectStore, key: string): string {
  const t = parseKey(s, key);
  return t.kind === "source" ? t.source.label : entryFind(s, t.entry);
}

/** Location of an entry: “T-01 · S. 3, Eintrag 2” or “Text ohne Scan”. */
function entryFind(s: ProjectStore, e: DiaryEntry): string {
  const first = e.regions[0];
  if (!first) return "Text ohne Scan";
  const src = s.getSource(first.sourceId);
  const main = src.partOf ? s.getSource(src.partOf) : src;
  const onPage = s
    .listDiaryEntries(e.sessionId)
    .filter((x) => x.regions.some((r) => r.sourceId === first.sourceId))
    .sort((a, b) => (a.regions[0]?.y ?? 0) - (b.regions[0]?.y ?? 0) || (a.regions[0]?.x ?? 0) - (b.regions[0]?.x ?? 0));
  const n = onPage.findIndex((x) => x.id === e.id) + 1;
  const page = diaryPageLabel(src.partOf ? main : src, first);
  return onPage.length > 1 ? `${page}, Eintrag ${n}` : page;
}

/**
 * Treat an item as context (on) or bring it back into the chronology. A new context item goes to the end, a returning
 * one to its old position, as far as that still exists.
 */
export function setContext(s: ProjectStore, key: string, on: boolean): Id {
  const t = parseKey(s, key);
  const sessionId = sessionOf(t);
  if (t.kind === "source" && t.source.kind === "diary") {
    if (on) return markPageContext(s, t.source.id);
    s.transaction(() => {
      for (const e of entriesOnPage(s, t.source))
        if (e.role === "context") s.updateDiaryEntry(e.id, { role: "timeline" });
      placeAt(s, sessionId, null, null);
    });
    return sessionId;
  }
  s.transaction(() => {
    if (t.kind === "source") {
      if (AV.has(t.source.kind)) throw E.avNotContext();
      if ((t.source.role === "context") === on) return;
      s.updateSource(t.source.id, { role: on ? "context" : "timeline" });
    } else {
      if ((t.entry.role === "context") === on) return;
      if (!on && !t.entry.regions.length) throw E.textStaysContext();
      s.updateDiaryEntry(t.entry.id, { role: on ? "context" : "timeline" });
    }
    const old = t.kind === "source" ? t.source.contextOrder : t.entry.contextOrder;
    placeAt(s, sessionId, on ? canonical(t) : null, old);
  });
  return sessionId;
}

/**
 * Rewrite positions without gaps. `key` (just turned into context) goes to the position `old` it had before, or to the
 * end; all others keep their order.
 */
function placeAt(s: ProjectStore, sessionId: Id, key: string | null, old: number | null): void {
  const keys = currentOrder(s, sessionId)
    .map((c) => c.key)
    .filter((k) => k !== key);
  if (key) keys.splice(old !== null ? Math.min(Math.max(old - 1, 0), keys.length) : keys.length, 0, key);
  writeOrder(s, keys);
}

/** All entries with a frame on this diary page or one of its further images. */
function entriesOnPage(s: ProjectStore, page: Source): DiaryEntry[] {
  const parts = new Set([
    page.id,
    ...s
      .listSources(page.sessionId)
      .filter((x) => x.partOf === page.id)
      .map((x) => x.id),
  ]);
  return s.listDiaryEntries(page.sessionId).filter((e) => e.regions.some((r) => parts.has(r.sourceId)));
}

/**
 * Whole diary page as context: without entries, one is created covering the whole page (as for a margin note); entries
 * without a time of day become context. Dated entries stay where they are: then it only works via the typing view.
 */
function markPageContext(s: ProjectStore, sourceId: Id): Id {
  let page = s.getSource(sourceId);
  if (page.partOf) page = s.getSource(page.partOf);
  if (page.kind !== "diary") throw E.notDiaryPage();
  const entries = entriesOnPage(s, page);
  if (entries.some((e) => e.role === "timeline" && e.notedAtMs !== null)) throw E.pageHasEntries();
  s.transaction(() => {
    const n = currentOrder(s, page.sessionId).length;
    if (!entries.length)
      s.addDiaryEntry({
        sessionId: page.sessionId,
        regions: [{ sourceId: page.id }],
        notedAtMs: null,
        mode: "scan",
        role: "context",
        contextOrder: n + 1,
      });
    entries
      .filter((e) => e.role !== "context")
      .forEach((e, i) => s.updateDiaryEntry(e.id, { role: "context", contextOrder: n + 1 + i }));
    placeAt(s, page.sessionId, null, null);
  });
  return page.sessionId;
}

/** Change title and “Entstanden” (created) of a context item (also while it rests in the chronology). */
export function setContextDetails(s: ProjectStore, key: string, details: ContextDetails): Id {
  const t = parseKey(s, key);
  const patch: { title?: string; contextMade?: string } = {};
  if (details.title !== undefined) patch.title = details.title.trim();
  if (details.made !== undefined) patch.contextMade = details.made.trim();
  if (t.kind === "source") s.updateSource(t.source.id, patch);
  else s.updateDiaryEntry(t.entry.id, patch);
  return sessionOf(t);
}

/** Move a context item to position `position` (1 … n); the others move along. */
export function moveContext(s: ProjectStore, key: string, position: number): Id {
  const t = parseKey(s, key);
  const sessionId = sessionOf(t);
  const keys = currentOrder(s, sessionId).map((c) => c.key);
  const from = keys.indexOf(canonical(t));
  if (from < 0) throw E.notContextNow();
  const to = Math.min(keys.length - 1, Math.max(0, Math.round(position) - 1));
  keys.splice(to, 0, ...keys.splice(from, 1));
  s.transaction(() => writeOrder(s, keys));
  return sessionId;
}

/** Position an item currently has (1 … n); 0 = not context. */
export function contextPosition(s: ProjectStore, key: string): number {
  const t = parseKey(s, key);
  return currentOrder(s, sessionOf(t)).findIndex((c) => c.key === canonical(t)) + 1;
}

/** Key in the notation of @feldspur/core (for further images of a page, that of the main source). */
function canonical(t: Target): string {
  return t.kind === "source" ? contextKey.source(t.source.id) : contextKey.entry(t.entry.id);
}

/** Sort once by location: diary by page and position, photos by short label, texts without scan last. */
export function sortContextByPage(s: ProjectStore, sessionId: Id): Id {
  s.transaction(() => {
    for (const src of s.listSources(sessionId))
      if (src.contextOrder !== null) s.updateSource(src.id, { contextOrder: null });
    for (const e of s.listDiaryEntries(sessionId))
      if (e.contextOrder !== null) s.updateDiaryEntry(e.id, { contextOrder: null });
    placeAt(s, sessionId, null, null);
  });
  return sessionId;
}

/** Set a diary entry's references to context items (replaces all previous ones). */
export function setEntryRefs(s: ProjectStore, entryId: Id, refs: string[]): Id {
  const e = s.getDiaryEntry(entryId);
  const clean = [...new Set(refs)].filter((k) => k !== contextKey.entry(entryId));
  for (const k of clean) {
    const t = parseKey(s, k);
    if (sessionOf(t) !== e.sessionId) throw E.otherSession();
  }
  s.updateDiaryEntry(entryId, { contextRefs: clean });
  return e.sessionId;
}

/** New context item as plain text, without a scan (e.g. a summary typed in the evening). */
export function createContextText(s: ProjectStore, sessionId: Id, input: { title: string; text: string }): Id {
  s.getSession(sessionId);
  let id = "";
  s.transaction(() => {
    id = s.addDiaryEntry({
      sessionId,
      regions: [],
      notedAtMs: null,
      mode: "full",
      fullText: input.text,
      role: "context",
      title: input.title.trim(),
      contextOrder: currentOrder(s, sessionId).length + 1,
    }).id;
    placeAt(s, sessionId, null, null);
  });
  return id;
}

/**
 * Remove references to an item that is being deleted (otherwise they would remain as dead keys). For entries and for
 * sources including the entries that disappear with them.
 */
export function dropRefsTo(s: ProjectStore, sessionId: Id, keys: string[]): void {
  const gone = new Set(keys);
  for (const e of s.listDiaryEntries(sessionId)) {
    if (!e.contextRefs.some((k) => gone.has(k))) continue;
    s.updateDiaryEntry(e.id, { contextRefs: e.contextRefs.filter((k) => !gone.has(k)) });
  }
}
