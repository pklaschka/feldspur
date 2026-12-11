/**
 * Type up diary (= „Tagebuch abtippen“): entries as frames on scanned pages, with noted-at time, short form and full
 * text. An entry can run across several pages.
 *
 * Called from `ipc/review.ts` (channels `diary:…`), operated in `src/renderer/DiaryEditor.tsx`. Frames (`Region`) are
 * stored relative to the page (0 … 1) so they do not depend on the image size. An entry's noted-at time determines, via
 * the lookback, where it stands in the chronology (`packages/core/src/resolve.ts`).
 */
import { contextKey, type DiaryEntry, type Id, type ProjectStore } from "@feldspur/core";
import type { DiaryPatch, Region } from "../shared/api.ts";
import { dropRefsTo } from "./context.ts";
import { parseTimeOfDayNear, sessionSpan } from "./edits.ts";
import { defineErrors, type ErrorsOf, input, missing, state } from "@feldspur/core/errors";

const E = defineErrors("main/diary", {
  regionNeedsDiaryPage: state(),
  regionTooSmall: input(),
  pageOtherSession: state(),
  regionNotFound: missing(),
  pageNumber: input(),
  lookback: input(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type DiaryErrors = ErrorsOf<typeof E>;

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** Clamp a frame to the page (0 … 1, not beyond the edge); without a valid PDF page, page 0 applies. */
function cleanRegion(r: Region): Required<Region> {
  const x = clamp01(r.x);
  const y = clamp01(r.y);
  const page = Number.isInteger(r.page) && r.page! >= 0 ? r.page! : 0;
  return { page, x, y, w: clamp01(Math.min(r.w, 1 - x)), h: clamp01(Math.min(r.h, 1 - y)) };
}

function requirePage(s: ProjectStore, sourceId: Id) {
  const src = s.getSource(sourceId);
  if (src.kind !== "diary") throw E.regionNeedsDiaryPage();
  return src;
}

/**
 * New entry with a frame on a page. It takes its form (short form or full text) from the most recently created entry of
 * the session being typed up; “Nur Scan” (scan only) is not taken over.
 */
export function createEntry(s: ProjectStore, sourceId: Id, region: Region): { sessionId: Id; entry: DiaryEntry } {
  const src = requirePage(s, sourceId);
  const r = cleanRegion(region);
  if (r.w < 0.01 || r.h < 0.01) throw E.regionTooSmall();
  // listDiaryEntries returns entries in creation order.
  const typed = s.listDiaryEntries(src.sessionId).filter((e) => e.mode !== "scan");
  const entry = s.addDiaryEntry({
    sessionId: src.sessionId,
    regions: [{ sourceId, ...r }],
    notedAtMs: null,
    mode: typed.at(-1)?.mode ?? "short",
  });
  return { sessionId: src.sessionId, entry };
}

/** Continue an entry on another page (or add another frame). */
export function addRegion(s: ProjectStore, entryId: Id, sourceId: Id, region: Region): Id {
  const src = requirePage(s, sourceId);
  const e = s.getDiaryEntry(entryId);
  if (e.sessionId !== src.sessionId) throw E.pageOtherSession();
  s.updateDiaryEntry(entryId, { regions: [...e.regions, { sourceId, ...cleanRegion(region) }] });
  return e.sessionId;
}

/** Remove a frame; without frames the entry disappears. */
export function removeRegion(s: ProjectStore, entryId: Id, index: number): Id {
  const e = s.getDiaryEntry(entryId);
  const regions = e.regions.filter((_, i) => i !== index);
  if (regions.length) s.updateDiaryEntry(entryId, { regions });
  else deleteEntry(s, entryId);
  return e.sessionId;
}

/**
 * Move or resize a frame. Page, source and page number stay, only the position on the scan changes; so a small
 * correction does not need a new entry.
 */
export function moveRegion(s: ProjectStore, entryId: Id, index: number, region: Region): Id {
  const e = s.getDiaryEntry(entryId);
  const old = e.regions[index];
  if (!old) throw E.regionNotFound();
  const { page: _page, ...box } = cleanRegion({ ...region, page: old.page ?? 0 });
  if (box.w < 0.01 || box.h < 0.01) throw E.regionTooSmall();
  s.updateDiaryEntry(entryId, { regions: e.regions.map((r, i) => (i === index ? { ...r, ...box } : r)) });
  return e.sessionId;
}

/** Set the notebook page number on a frame; null = back to the scan's numbering. */
export function setRegionPage(s: ProjectStore, entryId: Id, index: number, pageNo: number | null): Id {
  const e = s.getDiaryEntry(entryId);
  if (!e.regions[index]) throw E.regionNotFound();
  if (pageNo !== null && (!Number.isInteger(pageNo) || pageNo < 0 || pageNo > 99_999)) throw E.pageNumber();
  const regions = e.regions.map((r, i) => {
    if (i !== index) return r;
    const { pageNo: _old, ...rest } = r;
    return pageNo === null ? rest : { ...rest, pageNo };
  });
  s.updateDiaryEntry(entryId, { regions });
  return e.sessionId;
}

/** Delete an entry, including other entries' references to it as a context item. Returns the session id. */
export function deleteEntry(s: ProjectStore, entryId: Id): Id {
  const e = s.getDiaryEntry(entryId);
  s.transaction(() => {
    s.deleteDiaryEntry(entryId);
    dropRefsTo(s, e.sessionId, [contextKey.entry(entryId)]);
  });
  return e.sessionId;
}

/**
 * Change noted-at time, lookback, title, form and text of an entry; only the fields given. The noted-at time arrives as
 * a time of day without a date and is assigned to the matching day (`parseTimeOfDayNear`). Returns the session id.
 */
export function patchEntry(s: ProjectStore, entryId: Id, patch: DiaryPatch): Id {
  const e = s.getDiaryEntry(entryId);
  const session = s.getSession(e.sessionId);
  const next: Partial<DiaryEntry> = {};
  if (patch.notedAt !== undefined) {
    next.notedAtMs = patch.notedAt.trim()
      ? parseTimeOfDayNear(session.date, patch.notedAt, sessionSpan(s, session.id))
      : null;
  }
  if (patch.lookbackMin !== undefined) {
    if (patch.lookbackMin !== null && (patch.lookbackMin < 0 || patch.lookbackMin > 24 * 60)) {
      throw E.lookback();
    }
    next.lookbackMs = patch.lookbackMin === null ? null : Math.round(patch.lookbackMin * 60_000);
  }
  if (patch.title !== undefined) next.title = patch.title.trim();
  if (patch.mode !== undefined) next.mode = patch.mode;
  if (patch.shortText !== undefined) next.shortText = patch.shortText;
  if (patch.fullText !== undefined) next.fullText = patch.fullText;
  s.updateDiaryEntry(entryId, next);
  return e.sessionId;
}
