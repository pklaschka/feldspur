/**
 * What the room “Transkription” shows on the right, decided from the address alone: a recording to transcribe, a diary
 * entry (or a context item with an entry) to type up, a photo to describe, or a file kept as context. The address
 * carries it in the values every room shares (`?source=`, `?at=`, `?diaryEntry=`); without any of them the room opens
 * what was open last, or the first thing there is to do (`findDefaultSubjectSearch`). Pure functions, tested in
 * `apps/desktop/test/renderer/rooms/transcription/room-transcription-subject.test.ts`.
 */
import type { ContextView, DiaryEntryView, SessionView, SourceView } from "../../../../shared/api/index.ts";
import { isRecording } from "../../../model/index.ts";
import { getPhotosOfSubject, getPhotoSubjects } from "./photoSubjectOrder.ts";

/**
 * The part of the room's address after the `?` that names the subject: the same names as the jump target of every
 * room (`shell/search/jumpTarget.ts`), of which the room reads these three.
 */
export interface TranscriptionSubjectSearch {
  /** Id of a recording to transcribe, of a photo (also one below another in a stack), or of a file kept as context. */
  source?: string;
  /**
   * Point in the recording in ms from the start of the file, that the playback jumps to when this address is opened.
   */
  at?: number;
  /** Id of a diary entry to type up; a context item with an entry (a frame, or a text without a scan) is one too. */
  diaryEntry?: string;
}

/**
 * What the room shows on the right (no word of the UI). `recording`: a sound or video recording, to transcribe.
 * `diaryEntry`: a diary entry or a context item with an entry, in the diary transcription sheet. `contextFile`: a file
 * kept as context (a photo, a PDF, a scan). `photoSubject`: a photo subject with a place in the session or without a
 * time, on the photo sheet; `source` is its photo on top, `shownPhotoSource` the photo shown. `missing`: the address
 * names something the session does not hold (any more). `none`: the address names nothing.
 */
export type TranscriptionSubject =
  | { kind: "recording"; source: SourceView }
  | { kind: "diaryEntry"; diaryEntry: DiaryEntryView }
  | { kind: "contextFile"; context: ContextView }
  | { kind: "photoSubject"; source: SourceView; shownPhotoSource: SourceView }
  | { kind: "missing" }
  | { kind: "none" };

/** The session's sound and video recordings, in the order of “Material” and the time axis. */
export function getRecordings(sessionView: Pick<SessionView, "sources">): SourceView[] {
  return sessionView.sources.filter(isRecording);
}

/**
 * What the address names.
 *
 * @param search The values after the `?`. `diaryEntry` goes before `source` when both are given.
 * @returns `none` for an address without `source` and `diaryEntry`; `missing` when the id is not in the session, or is
 *   a file that is neither a recording nor a photo nor context (a scan, a GPS track).
 */
export function getTranscriptionSubject(
  sessionView: Pick<SessionView, "sources" | "diaryEntries" | "context">,
  search: TranscriptionSubjectSearch,
): TranscriptionSubject {
  if (search.diaryEntry !== undefined) {
    const diaryEntry = sessionView.diaryEntries.find((candidate) => candidate.id === search.diaryEntry);
    return diaryEntry ? { kind: "diaryEntry", diaryEntry } : { kind: "missing" };
  }
  if (search.source === undefined) return { kind: "none" };
  const source = sessionView.sources.find((candidate) => candidate.id === search.source);
  if (!source) return { kind: "missing" };
  if (isRecording(source)) return { kind: "recording", source };
  const context = sessionView.context.find((candidate) => candidate.sourceId === source.id);
  if (context) return { kind: "contextFile", context };
  const photoSubject = getPhotoSubjects(sessionView).find((candidate) =>
    getPhotosOfSubject(sessionView, candidate).some((photo) => photo.id === source.id),
  );
  return photoSubject ? { kind: "photoSubject", source: photoSubject, shownPhotoSource: source } : { kind: "missing" };
}

/**
 * Where the room opens when its address names nothing: what was open last in this session if it is still there,
 * otherwise the first recording without lines whose original is there, otherwise the first recording, otherwise the
 * first diary entry (a context item with an entry is one), otherwise the first file kept as context, otherwise the
 * first photo subject.
 *
 * @param lastSubjectSearch What the room showed last (from its store); `null` before anything was open.
 * @returns The values for the address, or `null` in a session that holds nothing to transcribe or type up.
 */
export function findDefaultSubjectSearch(
  sessionView: Pick<SessionView, "sources" | "diaryEntries" | "context" | "transcriptLines">,
  lastSubjectSearch: TranscriptionSubjectSearch | null,
): TranscriptionSubjectSearch | null {
  if (lastSubjectSearch) {
    const lastSubjectKind = getTranscriptionSubject(sessionView, lastSubjectSearch).kind;
    if (lastSubjectKind !== "missing" && lastSubjectKind !== "none") return lastSubjectSearch;
  }
  const recordings = getRecordings(sessionView);
  const sourceIdsWithTranscriptLines = new Set(
    sessionView.transcriptLines.map((transcriptLine) => transcriptLine.sourceId),
  );
  // As the list counts “noch ohne Zeilen”: a recording whose original is missing does not wait for lines.
  const firstRecording =
    recordings.find((recording) => !sourceIdsWithTranscriptLines.has(recording.id) && recording.file !== "missing") ??
    recordings[0];
  if (firstRecording) return { source: firstRecording.id };
  const firstDiaryEntry = sessionView.diaryEntries[0];
  if (firstDiaryEntry) return { diaryEntry: firstDiaryEntry.id };
  const firstContextFile = sessionView.context.find((context) => context.sourceId !== null);
  if (firstContextFile?.sourceId) return { source: firstContextFile.sourceId };
  const firstPhotoSubject = getPhotoSubjects(sessionView)[0];
  return firstPhotoSubject ? { source: firstPhotoSubject.id } : null;
}

/** The values of the address that name a subject, without what else the address carries. */
export function getSubjectSearch(subject: TranscriptionSubject): TranscriptionSubjectSearch | null {
  if (subject.kind === "recording") return { source: subject.source.id };
  if (subject.kind === "diaryEntry") return { diaryEntry: subject.diaryEntry.id };
  if (subject.kind === "photoSubject") return { source: subject.shownPhotoSource.id };
  if (subject.kind === "contextFile" && subject.context.sourceId) return { source: subject.context.sourceId };
  return null;
}

/** The short label of a context item by its place in the session transcript (“K 2”); the same in every language. */
export function getContextLabel(context: Pick<ContextView, "contextPosition">) {
  return `K ${context.contextPosition}`;
}

/** The address values under which a context item opens: its entry in the diary transcription sheet, or its file. */
export function getContextSubjectSearch(context: ContextView): TranscriptionSubjectSearch {
  if (context.diaryEntryId !== null) return { diaryEntry: context.diaryEntryId };
  return { source: context.sourceId ?? undefined };
}

/** Whether a context item is what the room shows. */
export function isOpenContext(context: ContextView, subject: TranscriptionSubject): boolean {
  if (subject.kind === "diaryEntry") return context.diaryEntryId === subject.diaryEntry.id;
  return subject.kind === "contextFile" && subject.context.key === context.key;
}
