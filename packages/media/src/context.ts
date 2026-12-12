/**
 * Prepare context items (issue #108) for display and export: name, location, text, images.
 * Order and references are computed by time resolution (`ResolveResult.context`,
 * `packages/core/src/resolve.ts`).
 *
 * Context: pure, without project file. Used by `packages/media/src/session-transcript.ts` (section “Kontext” in the
 * session transcript, i.e. export) and by `apps/desktop/src/main/view.ts` (context rows in the session view). That way
 * app and export show the same names and locations.
 */
import {
  diaryPageLabel,
  formatTimeOfDay,
  type ContextItem,
  type DiaryEntry,
  type DiaryMode,
  type Id,
  type ResolveInput,
  type ResolveResult,
  type Source,
  type SourceKind,
} from "@feldspur/core";
import { noteText } from "./note-text.ts";
import type { ImageRef } from "./session-transcript.ts";

/** A context item, fully labelled. It is either a diary entry (`entry`) or a whole source. */
export interface LabelledContextItem {
  /** Position and references from time resolution. */
  item: ContextItem;
  /** The diary entry; null if the item is a source. */
  entry: DiaryEntry | null;
  /** The source (photo, note, …); null if the item is a diary entry. */
  source: Source | null;
  /** Kind of source; always “diary” for diary entries. */
  kind: SourceKind;
  /** Own title; empty = none. */
  title: string;
  /** Title, otherwise location. */
  name: string;
  /** “Tagebuch T-01 · S. 3”, “Foto F-005, IMG_0007.jpg”, “Notiz N-01, plan.txt”, “Text ohne Scan”. */
  find: string;
  /** Device and person as in the other rows (“Tagebuch, Testperson A”). */
  who: string;
  /** Only the person; empty if no person is assigned to the device. */
  person: string;
  /** How much text comes with it: full text, short form or only the scan. Sources without text count as “scan”. */
  mode: DiaryMode;
  /** Text without prefix. */
  text: string;
  /** Free text on when the item was made (“am Vorabend”); empty = none. */
  made: string;
  /** Noted-at time “13:05”; null = none. */
  notedAt: string | null;
  /** Times of day of the dated entries that refer here (“10:24”). */
  mentionedAt: string[];
  /** Images for the item: for photos the file with its parts, for diary entries the cut-outs. */
  images: ImageRef[];
}

/** Time of day without seconds (“13:05”). */
const hm = (ms: number) => formatTimeOfDay(ms).slice(0, 5);

const KIND_WORD: Partial<Record<SourceKind, string>> = { photo: "Foto", note: "Notiz", gps: "GPS", other: "Datei" };

/** All context items of a session, prepared, in export order. */
export function getLabelledContextItems(
  input: ResolveInput,
  resolvedTimeline: ResolveResult,
  persons: Map<Id, string>,
): LabelledContextItem[] {
  const sourceById = new Map(input.sources.map((s) => [s.id, s]));
  const devices = new Map(input.devices.map((d) => [d.id, d]));
  const entries = new Map(input.diaryEntries.map((e) => [e.id, e]));
  const personOf = (s: Source | undefined) => {
    const d = s?.deviceId ? devices.get(s.deviceId) : undefined;
    return d?.personId ? (persons.get(d.personId) ?? "") : "";
  };
  const whoOf = (s: Source | undefined) => {
    const d = s?.deviceId ? devices.get(s.deviceId) : undefined;
    return [d?.label, personOf(s)].filter(Boolean).join(", ");
  };
  return resolvedTimeline.context.map((item) => {
    const mentionedAt = item.mentionedBy.map((m) => hm(m.notedAtMs));
    if (item.sourceId) {
      const s = sourceById.get(item.sourceId)!;
      const text = s.kind === "note" ? (noteText(s) ?? "") : "";
      const word = KIND_WORD[s.kind] ?? "Datei";
      const find = `${word} ${s.label}, ${s.fileName}`;
      const parts = input.sources.filter((x) => x.partOf === s.id);
      return {
        item,
        entry: null,
        source: s,
        kind: s.kind,
        title: s.title.trim(),
        name: s.title.trim() || find,
        find,
        who: whoOf(s),
        person: personOf(s),
        mode: text ? "full" : "scan",
        text,
        made: s.contextMade,
        notedAt: null,
        mentionedAt,
        images: s.kind === "photo" ? [s, ...parts].map((x) => ({ sourceId: x.id })) : [],
      };
    }
    // Otherwise a diary entry. Device and person come from the page its first cut-out lies on.
    const e = entries.get(item.entryId!)!;
    const first = e.regions[0] ? sourceById.get(e.regions[0].sourceId) : undefined;
    const page = first?.partOf ? sourceById.get(first.partOf) : first;
    const find = first && e.regions[0] ? `Tagebuch ${diaryPageLabel(first, e.regions[0])}` : "Text ohne Scan";
    const text = e.mode === "full" ? e.fullText : e.mode === "short" ? e.shortText : "";
    return {
      item,
      entry: e,
      source: null,
      kind: "diary",
      title: e.title.trim(),
      name: e.title.trim() || find,
      find,
      who: whoOf(page),
      person: personOf(page),
      mode: e.mode,
      text,
      made: e.contextMade,
      notedAt: e.notedAtMs === null ? null : hm(e.notedAtMs),
      mentionedAt,
      images: e.regions.map((r) => ({ sourceId: r.sourceId, region: r })),
    };
  });
}

/**
 * Grey part of the heading line in the document, right after “Kontext · {Name}”: location (only if a title comes before
 * it), person, made, noted, mentioned at. Starts with “ · ” or “ (”; empty if there is nothing.
 */
export function contextHeadDetails(p: LabelledContextItem): string {
  const person = p.person ? ` (${p.person})` : "";
  const first = p.title ? ` · ${p.find}${person}` : person;
  const rest = [
    p.made ? `entstanden: ${p.made}` : "",
    p.notedAt ? `notiert ${p.notedAt}` : "",
    p.mentionedAt.length ? `erwähnt um ${p.mentionedAt.join(", ")}` : "",
  ].filter(Boolean);
  return first + rest.map((r) => ` · ${r}`).join("");
}

/** Text of a context item in the document: “Kurzform: …”, “Volltext: …”, “nur Scan” (empty for photos without text). */
export function contextBody(p: LabelledContextItem): string {
  if (p.source) return p.text ? `Volltext: ${p.text}` : "";
  const modeLabel = p.mode === "full" ? "Volltext" : p.mode === "short" ? "Kurzform" : "nur Scan";
  return p.text ? `${modeLabel}: ${p.text}` : modeLabel;
}
