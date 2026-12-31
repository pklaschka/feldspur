/**
 * Prepare context items (issue #108) for display and export: name, location, text, images.
 * Order and references are computed by time resolution (`ResolveResult.context`,
 * `packages/core/src/resolve.ts`).
 *
 * Context: pure, without project file. Used by `packages/media/src/documents/session-transcript.ts` (section “Kontext” in the
 * session transcript, i.e. export) and by `apps/desktop/src/main/view/view-diary.ts` (the context items of the session
 * view). That way app and export show the same names and locations.
 */
import type { PlainDateTimeMs } from "@feldspur/core/time";
import {
  getScanAndDiaryPageLabel,
  getLabelledScan,
  type ScanPage,
  toPlainTimeString,
  type ContextItem,
  type ContextMode,
  type DiaryEntry,
  type Id,
  type ResolveInput,
  type ResolveResult,
  type Source,
  type SourceKind,
} from "@feldspur/core";
import { getNoteText } from "./documents/note-text.ts";
import { formatImageDescription, toImageRef } from "./documents/image-description.ts";
import type { ImageRef } from "./documents/session-transcript.ts";

/** A context item, fully labelled. It is either a diary entry (`diaryEntry`) or a whole source. */
export interface LabelledContextItem {
  /** Position and references from time resolution. */
  item: ContextItem;
  /** The diary entry; null if the item is a source. */
  diaryEntry: DiaryEntry | null;
  /** The source (photo, note, …); null if the item is a diary entry. */
  source: Source | null;
  /** Kind of source; always “diary” for diary entries. */
  sourceKind: SourceKind;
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
  contextMode: ContextMode;
  /** Text without prefix. */
  text: string;
  /** Free text on when the item was made (“am Vorabend”); empty = none. */
  made: string;
  /** Noted-at time “13:05”; null = none. */
  notedAtPlainTimeString: string | null;
  /** Times of day of the dated entries that refer here (“10:24”). */
  mentionedAt: string[];
  /** Images for the item: for photos the file with its further images, for diary entries the cut-outs. */
  images: ImageRef[];
}

const SOURCE_KIND_WORD: Partial<Record<SourceKind, string>> = {
  photo: "Foto",
  note: "Notiz",
  gps: "GPS",
  other: "Datei",
};

/** All context items of a session, prepared, in export order. */
export function getLabelledContextItems(
  input: ResolveInput,
  resolvedTimeline: ResolveResult,
  persons: Map<Id, string>,
  scanPages: readonly ScanPage[],
): LabelledContextItem[] {
  const sourceById = new Map(input.sources.map((source) => [source.id, source]));
  const devices = new Map(input.devices.map((device) => [device.id, device]));
  const diaryEntries = new Map(input.diaryEntries.map((diaryEntry) => [diaryEntry.id, diaryEntry]));
  // The person who carried the device a source comes from (for a diary entry: the device of its scan).
  const getPersonOfSourceDevice = (source: Source | undefined) => {
    const device = source?.deviceId ? devices.get(source.deviceId) : undefined;
    return device?.personId ? (persons.get(device.personId) ?? "") : "";
  };
  const formatDeviceAndPerson = (source: Source | undefined) => {
    const device = source?.deviceId ? devices.get(source.deviceId) : undefined;
    return [device?.label, getPersonOfSourceDevice(source)].filter(Boolean).join(", ");
  };
  return resolvedTimeline.context.map((item) => {
    const mentionedAt = item.mentionedBy.map((mention) => formatHoursAndMinutes(mention.notedAtPlainDateTimeMs));
    if (item.sourceId) {
      const source = sourceById.get(item.sourceId)!;
      const text = source.sourceKind === "note" ? (getNoteText(source) ?? "") : source.imageDescription;
      const word = SOURCE_KIND_WORD[source.sourceKind] ?? "Datei";
      const find = `${word} ${source.label}, ${source.fileName}`;
      const furtherImages = input.sources.filter((inputSource) => inputSource.mainImageId === source.id);
      return {
        item,
        diaryEntry: null,
        source,
        sourceKind: source.sourceKind,
        title: source.title.trim(),
        name: source.title.trim() || find,
        find,
        who: formatDeviceAndPerson(source),
        person: getPersonOfSourceDevice(source),
        contextMode: text ? "full" : "scan",
        text,
        made: source.contextMade,
        notedAtPlainTimeString: null,
        mentionedAt,
        images: source.sourceKind === "photo" ? [source, ...furtherImages].map(toImageRef) : [],
      };
    }
    // Otherwise a diary entry. Device and person come from the scan its first frame lies on.
    const diaryEntry = diaryEntries.get(item.diaryEntryId!)!;
    const first = diaryEntry.frames[0] ? sourceById.get(diaryEntry.frames[0].sourceId) : undefined;
    const scan = first?.mainImageId ? sourceById.get(first.mainImageId) : first;
    const find =
      first && diaryEntry.frames[0]
        ? `Tagebuch ${getScanAndDiaryPageLabel(getLabelledScan(first, scanPages), diaryEntry.frames[0])}`
        : "Text ohne Scan";
    const text =
      diaryEntry.diaryEntryMode === "full"
        ? diaryEntry.fullText
        : diaryEntry.diaryEntryMode === "short"
          ? diaryEntry.shortText
          : "";
    return {
      item,
      diaryEntry,
      source: null,
      sourceKind: "diary",
      title: diaryEntry.title.trim(),
      name: diaryEntry.title.trim() || find,
      find,
      who: formatDeviceAndPerson(scan),
      person: getPersonOfSourceDevice(scan),
      contextMode: diaryEntry.diaryEntryMode,
      text,
      made: diaryEntry.contextMade,
      notedAtPlainTimeString:
        diaryEntry.notedAtPlainDateTimeMs === null ? null : formatHoursAndMinutes(diaryEntry.notedAtPlainDateTimeMs),
      mentionedAt,
      images: diaryEntry.frames.map((diaryEntryFrame) => ({
        sourceId: diaryEntryFrame.sourceId,
        diaryEntryFrame,
      })),
    };
  });
}

/**
 * Grey part of the heading line in the document, right after “Kontext · {Name}”: location (only if a title comes before
 * it), person, made, noted, mentioned at. Starts with “ · ” or “ (”; empty if there is nothing.
 */
export function formatContextHeadDetails(contextItem: LabelledContextItem): string {
  const person = contextItem.person ? ` (${contextItem.person})` : "";
  const first = contextItem.title ? ` · ${contextItem.find}${person}` : person;
  const rest = [
    contextItem.made ? `entstanden: ${contextItem.made}` : "",
    contextItem.notedAtPlainTimeString ? `notiert ${contextItem.notedAtPlainTimeString}` : "",
    contextItem.mentionedAt.length ? `erwähnt um ${contextItem.mentionedAt.join(", ")}` : "",
  ].filter(Boolean);
  return first + rest.map((detail) => ` · ${detail}`).join("");
}

/** Text of a context item in the document: “Kurzform: …”, “Volltext: …”, “nur Scan” (empty for photos without text). */
export function formatContextBody(contextItem: LabelledContextItem): string {
  if (contextItem.source?.imageDescription) return formatImageDescription(contextItem.source);
  if (contextItem.source) return contextItem.text ? `Volltext: ${contextItem.text}` : "";
  const contextModeLabel =
    contextItem.contextMode === "full" ? "Volltext" : contextItem.contextMode === "short" ? "Kurzform" : "nur Scan";
  return contextItem.text ? `${contextModeLabel}: ${contextItem.text}` : contextModeLabel;
}

/** Time of day without seconds (“13:05”). */
function formatHoursAndMinutes(plainDateTimeMs: PlainDateTimeMs) {
  return toPlainTimeString(plainDateTimeMs).slice(0, 5);
}
