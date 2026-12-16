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
  const entries = store.listDiaryEntries(session.id).filter((e) => e.regions.some((r) => r.sourceId === sourceId));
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
  handle(IPC.envelopes, (_e, id: string) => getTimelineEnvelopes(requireStore(), id));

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
  handleSessionChange(IPC.updateTranscriptLine, "Zeile geändert", (s, lineId: string, patch: TranscriptPatch) =>
    updateLine(s, lineId, patch),
  );
  handleSessionChange(IPC.deleteTranscriptLine, "Zeile gelöscht", (s, lineId: string) => deleteLine(s, lineId));

  handleSessionChange(IPC.addSourceNote, "Notiz angelegt", (s, sourceId: string, note: SourceNoteInput) =>
    addNote(s, sourceId, note),
  );
  handleSessionChange(IPC.updateSourceNote, "Notiz geändert", (s, noteId: string, patch: SourceNoteInput) =>
    updateNote(s, noteId, patch),
  );
  handleSessionChange(IPC.deleteSourceNote, NOTIFYING_STEP.noteDeleted, (s, noteId: string) => deleteNote(s, noteId));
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
  handleSessionChange(IPC.setDiaryNote, "Randnotiz eingetragen", (s, sourceId: string, notePlainTimeString: string) =>
    setDiaryNote(s, sourceId, notePlainTimeString),
  );

  handleUndoableChange(IPC.createDiaryEntry, "Tagebucheintrag angelegt", (_event, sourceId: string, region: Region) => {
    const store = requireStore();
    const createdEntry = createEntry(store, sourceId, region);
    return { sessionView: getSessionView(store, createdEntry.sessionId), entryId: createdEntry.entry.id };
  });
  handleSessionChange(IPC.addDiaryRegion, "Rahmen ergänzt", (s, entryId: string, sourceId: string, region: Region) =>
    addRegion(s, entryId, sourceId, region),
  );
  handleSessionChange(IPC.removeDiaryRegion, "Rahmen entfernt", (s, entryId: string, index: number) =>
    removeRegion(s, entryId, index),
  );
  handleSessionChange(IPC.moveDiaryRegion, "Rahmen verschoben", (s, entryId: string, index: number, region: Region) =>
    moveRegion(s, entryId, index, region),
  );
  handleSessionChange(
    IPC.setDiaryRegionPage,
    "Seitenzahl geändert",
    (s, entryId: string, index: number, pageNo: number | null) => setRegionPage(s, entryId, index, pageNo),
  );
  handleSessionChange(IPC.deleteDiaryEntry, NOTIFYING_STEP.diaryEntryDeleted, (s, entryId: string) =>
    deleteEntry(s, entryId),
  );
  handleSessionChange(IPC.patchDiaryEntry, "Tagebucheintrag geändert", (s, entryId: string, patch: DiaryPatch) =>
    patchEntry(s, entryId, patch),
  );

  handleSessionChange(IPC.setPageNumbering, "Seitenzählung geändert", (s, items: PageNumberingInput[]) =>
    setPageNumbering(s, items),
  );

  // Context (issue #108): labels name the item so the change log documents the decision.
  handleSessionChange(
    IPC.setContext,
    (s, key: string, on: boolean) =>
      `${on ? "Als Kontext geführt" : "Zurück in die Chronologie"}: ${getContextLocation(s, key)}`,
    (s, key: string, on: boolean) => setContext(s, key, on),
  );
  handleSessionChange(
    IPC.setContextDetails,
    (s, key: string, _details: ContextDetails) => `Kontext geändert: ${getContextName(s, key)}`,
    (s, key: string, details: ContextDetails) => setContextDetails(s, key, details),
  );
  handleSessionChange(
    IPC.moveContext,
    (s, key: string, position: number) =>
      `Kontext umsortiert: ${getContextName(s, key)} von Stelle ${getContextPosition(s, key)} auf ${position}`,
    (s, key: string, position: number) => moveContext(s, key, position),
  );
  handleSessionChange(IPC.sortContextByPage, "Kontext nach Seite geordnet", (s, sessionId: string) =>
    sortContextByPage(s, sessionId),
  );
  handleSessionChange(
    IPC.setEntryRefs,
    (store, entryId: string, refs: string[]) => {
      const before = store.getDiaryEntry(entryId).contextRefs;
      const added = refs.filter((k) => !before.includes(k));
      const removed = before.filter((k) => !refs.includes(k));
      const getName = (k: string) => {
        try {
          return getContextName(store, k);
        } catch {
          return "?";
        }
      };
      if (added.length === 1 && !removed.length) return `Verweis gesetzt: → ${getName(added[0]!)}`;
      if (removed.length === 1 && !added.length) return `Verweis entfernt: → ${getName(removed[0]!)}`;
      return "Verweise geändert";
    },
    (s, entryId: string, refs: string[]) => setEntryRefs(s, entryId, refs),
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
