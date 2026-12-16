/**
 * IPC calls for reviewing and transcribing: episodes, transcript, notes, diary and context.
 *
 * Counterparts in the UI (`apps/desktop/src/renderer/`): “Durchsehen” (review) step (`Review.tsx`, `review/`),
 * transcribing (`Transcriber.tsx`, `Waveform.tsx`), work notes (`Notes.tsx`), “Tagebuch abtippen” (type up diary,
 * `DiaryEditor.tsx`, `PageNumbering.tsx`) and context (`context/`). The rules live in `../episodes.ts`,
 * `../transcript.ts`, `../notes.ts`, `../diary.ts` and `../context.ts`.
 */
import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { dialog } from "electron";
import type { ProjectStore } from "@feldspur/core";
import { parseTranscript, readPeaks, TRANSCRIPT_EXTENSIONS } from "@feldspur/media";
import {
  IPC,
  type ContextDetails,
  type DiaryPatch,
  type PageNumberingInput,
  type Region,
  type TranscriptPatch,
  type SourceNoteInput,
} from "../../shared/api.ts";
import {
  getContextLocation,
  getContextName,
  getContextPosition,
  createContextText,
  moveContext,
  setContext,
  setContextDetails,
  setEntryRefs,
  sortContextByPage,
} from "../context.ts";
import { getNativeText } from "../native-texts.ts";
import { handle } from "./handle.ts";
import { addRegion, createEntry, deleteEntry, moveRegion, patchEntry, removeRegion, setRegionPage } from "../diary.ts";
import { parsePlainTimeStringNear, getSessionTimeRange, setPageNumbering } from "../edits.ts";
import { addNote, deleteNote, updateNote } from "../notes.ts";
import { addLine, deleteLine, importLines, updateLine } from "../transcript.ts";
import { addEpisodeAround, moveEpisodeEdge, getTimelineEnvelopes } from "../episodes.ts";
import { getSessionView } from "../view.ts";
import { getParentWindow, requireStore, requireStillOpen } from "../state.ts";
import { NOTIFYING_STEP } from "../../shared/steps.ts";
import { handleUndoableChange, handleSessionChange } from "./undoable.ts";
import { defineErrors, type ErrorsOf, state } from "@feldspur/core/errors";

const E = defineErrors("main/ipc/review", {
  notDiaryPage: state(),
  noSoundTrack: state<{ label: string }>(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type ReviewIpcErrors = ErrorsOf<typeof E>;

/**
 * Margin note of a diary page: the noted-at time of its first entry. If the page has none yet, one is created covering
 * the whole page (frame without dimensions). An empty time withdraws the noted-at time. Returns the session id.
 */
function setDiaryNote(store: ProjectStore, sourceId: string, notePlainTimeString: string): string {
  const source = store.getSource(sourceId);
  if (source.kind !== "diary") throw E.notDiaryPage();
  const session = store.getSession(source.sessionId);
  const entries = store
    .listDiaryEntries(session.id)
    .filter((diaryEntry) => diaryEntry.regions.some((region) => region.sourceId === sourceId));
  const notedAtPlainDateTimeMs = notePlainTimeString.trim()
    ? parsePlainTimeStringNear(session.date, notePlainTimeString, getSessionTimeRange(store, session.id), {
        seconds: false,
      })
    : null;
  const first = entries[0];
  if (first) store.updateDiaryEntry(first.id, { notedAtPlainDateTimeMs });
  else if (notedAtPlainDateTimeMs !== null)
    store.addDiaryEntry({ sessionId: session.id, regions: [{ sourceId }], notedAtPlainDateTimeMs });
  return session.id;
}

export function registerReviewIpc(): void {
  // Adjust episodes by hand and envelopes for the timeline.
  handleSessionChange(
    IPC.moveEpisodeEdge,
    "Episodengrenze verschoben",
    (store, id: string, edge: "start" | "end", from: number, to: number) => {
      moveEpisodeEdge(store, id, edge, from, to);
      return id;
    },
  );
  handleSessionChange(IPC.addEpisodeAround, "Mini-Episode angelegt", (store, id: string, plainDateTimeMs: number) => {
    addEpisodeAround(store, id, plainDateTimeMs);
    return id;
  });
  handleSessionChange(IPC.resetEpisodes, "Episoden zurückgesetzt", (store, id: string) => {
    store.clearEpisodeEdits(id);
    return id;
  });
  handle(IPC.envelopes, (_event, id: string) => getTimelineEnvelopes(requireStore(), id));

  // Transcript and work notes.
  handleUndoableChange(
    IPC.addTranscriptLine,
    "Zeile angelegt",
    (_event, sourceId: string, line: { atMediaMs: number; speaker: string; text: string }) => {
      const store = requireStore();
      const addedLine = addLine(store, sourceId, line);
      return { sessionView: getSessionView(store, store.getSource(sourceId).sessionId), lineId: addedLine.id };
    },
  );
  handleSessionChange(IPC.updateTranscriptLine, "Zeile geändert", (store, lineId: string, patch: TranscriptPatch) =>
    updateLine(store, lineId, patch),
  );
  handleSessionChange(IPC.deleteTranscriptLine, "Zeile gelöscht", (store, lineId: string) => deleteLine(store, lineId));

  handleSessionChange(IPC.addSourceNote, "Notiz angelegt", (store, sourceId: string, note: SourceNoteInput) =>
    addNote(store, sourceId, note),
  );
  handleSessionChange(IPC.updateSourceNote, "Notiz geändert", (store, noteId: string, patch: SourceNoteInput) =>
    updateNote(store, noteId, patch),
  );
  handleSessionChange(IPC.deleteSourceNote, NOTIFYING_STEP.noteDeleted, (store, noteId: string) =>
    deleteNote(store, noteId),
  );
  handle(IPC.waveformPeaks, (_event, sourceId: string, fromMediaMs: number, toMediaMs: number, buckets: number) => {
    const source = requireStore().getSource(sourceId);
    if (source.kind !== "audio" && source.kind !== "video") throw E.noSoundTrack({ label: source.label });
    return readPeaks(source.originalPath, fromMediaMs, toMediaMs, buckets);
  });

  handle(
    IPC.importTranscript,
    async (_event, sourceId: string, options: { mode: "append" | "replace"; path?: string }) => {
      const store = requireStore();
      let path = options.path;
      if (!path) {
        const dialogResult = await dialog.showOpenDialog(getParentWindow(), {
          title: getNativeText("importTranscript"),
          properties: ["openFile"],
          filters: [{ name: getNativeText("transcriptFiles"), extensions: TRANSCRIPT_EXTENSIONS }],
        });
        if (dialogResult.canceled || !dialogResult.filePaths[0]) return null;
        path = dialogResult.filePaths[0];
      }
      const lines = parseTranscript(await readFile(path, "utf8"), basename(path));
      requireStillOpen(store);
      // Only the writing part is an undo step; file dialog and parsing come before it.
      const label = options.mode === "replace" ? "Mitschrift ersetzt" : "Transkript importiert";
      const imported = store.history.record(label, () => importLines(store, sourceId, lines, options.mode));
      return {
        sessionView: getSessionView(store, imported.sessionId),
        count: imported.count,
        dropped: imported.dropped,
      };
    },
  );

  // Diary: margin note, entries with frames, page numbering.
  handleSessionChange(
    IPC.setDiaryNote,
    "Randnotiz eingetragen",
    (store, sourceId: string, notePlainTimeString: string) => setDiaryNote(store, sourceId, notePlainTimeString),
  );

  handleUndoableChange(IPC.createDiaryEntry, "Tagebucheintrag angelegt", (_event, sourceId: string, region: Region) => {
    const store = requireStore();
    const createdEntry = createEntry(store, sourceId, region);
    return { sessionView: getSessionView(store, createdEntry.sessionId), entryId: createdEntry.entry.id };
  });
  handleSessionChange(
    IPC.addDiaryRegion,
    "Rahmen ergänzt",
    (store, entryId: string, sourceId: string, region: Region) => addRegion(store, entryId, sourceId, region),
  );
  handleSessionChange(IPC.removeDiaryRegion, "Rahmen entfernt", (store, entryId: string, index: number) =>
    removeRegion(store, entryId, index),
  );
  handleSessionChange(
    IPC.moveDiaryRegion,
    "Rahmen verschoben",
    (store, entryId: string, index: number, region: Region) => moveRegion(store, entryId, index, region),
  );
  handleSessionChange(
    IPC.setDiaryRegionPage,
    "Seitenzahl geändert",
    (store, entryId: string, index: number, pageNo: number | null) => setRegionPage(store, entryId, index, pageNo),
  );
  handleSessionChange(IPC.deleteDiaryEntry, NOTIFYING_STEP.diaryEntryDeleted, (store, entryId: string) =>
    deleteEntry(store, entryId),
  );
  handleSessionChange(IPC.patchDiaryEntry, "Tagebucheintrag geändert", (store, entryId: string, patch: DiaryPatch) =>
    patchEntry(store, entryId, patch),
  );

  handleSessionChange(IPC.setPageNumbering, "Seitenzählung geändert", (store, items: PageNumberingInput[]) =>
    setPageNumbering(store, items),
  );

  // Context (issue #108): labels name the item so the change log documents the decision.
  handleSessionChange(
    IPC.setContext,
    (store, key: string, on: boolean) =>
      `${on ? "Als Kontext geführt" : "Zurück in die Chronologie"}: ${getContextLocation(store, key)}`,
    (store, key: string, on: boolean) => setContext(store, key, on),
  );
  handleSessionChange(
    IPC.setContextDetails,
    (store, key: string, _details: ContextDetails) => `Kontext geändert: ${getContextName(store, key)}`,
    (store, key: string, details: ContextDetails) => setContextDetails(store, key, details),
  );
  handleSessionChange(
    IPC.moveContext,
    (store, key: string, position: number) =>
      `Kontext umsortiert: ${getContextName(store, key)} von Stelle ${getContextPosition(store, key)} auf ${position}`,
    (store, key: string, position: number) => moveContext(store, key, position),
  );
  handleSessionChange(IPC.sortContextByPage, "Kontext nach Seite geordnet", (store, sessionId: string) =>
    sortContextByPage(store, sessionId),
  );
  handleSessionChange(
    IPC.setEntryRefs,
    (store, entryId: string, refs: string[]) => {
      const before = store.getDiaryEntry(entryId).contextRefs;
      const added = refs.filter((contextRef) => !before.includes(contextRef));
      const removed = before.filter((contextRef) => !refs.includes(contextRef));
      const getName = (contextRef: string) => {
        try {
          return getContextName(store, contextRef);
        } catch {
          return "?";
        }
      };
      if (added.length === 1 && !removed.length) return `Verweis gesetzt: → ${getName(added[0]!)}`;
      if (removed.length === 1 && !added.length) return `Verweis entfernt: → ${getName(removed[0]!)}`;
      return "Verweise geändert";
    },
    (store, entryId: string, refs: string[]) => setEntryRefs(store, entryId, refs),
  );
  handleUndoableChange(
    IPC.createContextText,
    "Kontext als Text angelegt",
    (_event, sessionId: string, input: { title: string; text: string }) => {
      const store = requireStore();
      const id = createContextText(store, sessionId, input);
      return { sessionView: getSessionView(store, sessionId), key: `entry:${id}` };
    },
  );
}
