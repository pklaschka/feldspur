/**
 * The draft of the diary transcription sheet: what is typed stays in the sheet and saves itself after a pause, when a
 * field is left and before the sheet is left.
 */
import { toMilliseconds } from "@feldspur/core/time";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent, useRef, useState, type RefObject } from "react";
import type { DiaryEntryView, DiaryEntryMode } from "../../../../../shared/api/index.ts";
import { getSessionViewQuery, usePlatform } from "../../../../platform/index.ts";
import {
  getSavedDiaryEntryDraft,
  getShownDiaryEntryMode,
  isSameDiaryEntryDraft,
  isTranscribedAfterSaving,
  type DiaryEntryDraft,
  type DraftTextField,
} from "./diaryEntryDraft.ts";
import { findUnsavedDiaryEntryDraft } from "./unsavedDiaryEntryDrafts.ts";
import {
  getSavedDiaryEntryState,
  useDiaryEntryDraftSaves,
  useSavingOnLeaving,
  type DraftMemory,
} from "./useDiaryEntryDraftSaves.ts";
import { useSessionSaveQueue, type SessionSaveQueue } from "./useSessionSaveQueue.ts";

/** What `useDiaryEntryDraft` gives the sheet. */
export interface DiaryEntryDraftHandle {
  draft: DiaryEntryDraft;
  /** Changes a text or the title; it saves itself after a pause in typing. */
  changeText: (field: DraftTextField, text: string) => void;
  /** Chooses the entry mode (“Nur Scan”, “Kurzform”, “Volltext”) and saves it at once. */
  chooseDiaryEntryMode: (diaryEntryMode: DiaryEntryMode) => void;
  /**
   * Saves what is not saved yet, now.
   *
   * @returns Whether the project holds the draft afterwards; `false` when saving failed.
   */
  saveNow: () => Promise<boolean>;
  /**
   * Saves the draft and, where the entry shows “Nur Scan” without ever having been confirmed, says that it is typed
   * up: going on from it is that confirmation.
   *
   * @returns Whether all of it arrived.
   */
  saveAndConfirm: () => Promise<boolean>;
  /** Whether the entry will count as typed up once the draft is saved. */
  isTranscribedAfterSaving: boolean;
  /** Whether something typed is not on its way to the project yet. */
  hasUnsavedChange: boolean;
  saveQueue: SessionSaveQueue;
  /** Reads the draft outside rendering: for what happens when the sheet is left. */
  getCurrentDraft: () => DiaryEntryDraft;
  /** From now on nothing is saved any more: the entry was deleted. */
  stopSaving: () => void;
}

/** How long after the last key press the text saves itself, in ms: one burst of typing is one step for “Rückgängig”. */
export const TYPING_PAUSE_DURATION_MS = toMilliseconds({ milliseconds: 800 });

/**
 * The draft of one diary entry in the diary transcription sheet. The sheet is mounted per entry (`key`), so the draft
 * starts from the project (or from what was typed here before and never arrived) and lives as long as the entry is
 * open; a change from elsewhere (“Rückgängig”) replaces it. What was typed within the last pause is saved as the sheet
 * is left.
 */
export function useDiaryEntryDraft(sessionId: string, diaryEntry: DiaryEntryView): DiaryEntryDraftHandle {
  const saveQueue = useSessionSaveQueue(sessionId);
  const [unsavedDraft] = useState(() => findUnsavedDiaryEntryDraft(diaryEntry));
  const [draft, setDraft] = useState<DiaryEntryDraft>(
    unsavedDraft?.draft ?? {
      ...getSavedDiaryEntryDraft(diaryEntry),
      diaryEntryMode: getShownDiaryEntryMode(diaryEntry),
    },
  );
  const [hasUnsavedChange, setHasUnsavedChange] = useState(unsavedDraft !== null);
  const memoryRef = useRef<DraftMemory>({
    draft,
    sent: getSavedDiaryEntryDraft(diaryEntry),
    ownReply: getSavedDiaryEntryState(diaryEntry),
    isDiaryEntryModeChosen: unsavedDraft?.isDiaryEntryModeChosen ?? false,
    isSavingStopped: false,
    lastError: null,
    pauseTimer: undefined,
  });
  const applyDraft = (nextDraft: DiaryEntryDraft, isUnsaved: boolean) => {
    memoryRef.current.draft = nextDraft;
    setDraft(nextDraft);
    setHasUnsavedChange(isUnsaved);
  };
  const { saveNow, saveAndConfirm } = useDiaryEntryDraftSaves(diaryEntry.id, memoryRef, saveQueue, (sentDraft) => {
    // Typed on while the save waited for its turn: that part is still unsaved.
    if (memoryRef.current.draft === sentDraft) setHasUnsavedChange(false);
  });
  useProjectChangeAdoption(sessionId, diaryEntry, memoryRef, (projectDraft) => applyDraft(projectDraft, false));
  useSavingOnLeaving(sessionId, diaryEntry, memoryRef, saveNow);
  return {
    draft,
    changeText: (field, text) => {
      applyDraft({ ...memoryRef.current.draft, [field]: text }, true);
      clearTimeout(memoryRef.current.pauseTimer);
      memoryRef.current.pauseTimer = setTimeout(() => void saveNow(), TYPING_PAUSE_DURATION_MS);
    },
    chooseDiaryEntryMode: (diaryEntryMode) => {
      memoryRef.current.isDiaryEntryModeChosen = true;
      applyDraft({ ...memoryRef.current.draft, diaryEntryMode }, hasUnsavedChange);
      void saveNow();
    },
    saveNow,
    saveAndConfirm,
    isTranscribedAfterSaving: isTranscribedAfterSaving(draft, diaryEntry),
    hasUnsavedChange,
    saveQueue,
    getCurrentDraft: () => memoryRef.current.draft,
    stopSaving: () => {
      memoryRef.current.isSavingStopped = true;
      clearTimeout(memoryRef.current.pauseTimer);
    },
  };
}

/**
 * Replaces the draft by the entry's fields when the project changed them from elsewhere (“Rückgängig”, another
 * window); the sheet's own saves come back as it sent them and change nothing.
 */
function useProjectChangeAdoption(
  sessionId: string,
  diaryEntry: DiaryEntryView,
  memoryRef: RefObject<DraftMemory>,
  adoptDraft: (draft: DiaryEntryDraft) => void,
): void {
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const { diaryEntryMode, shortText, fullText, title, isTranscribed } = diaryEntry;
  // Takes over the entry from the project unless it is what this sheet stored.
  const adoptProjectChange = useEffectEvent(() => {
    // From the cache, not from the last rendering: that one may lie one own save behind.
    const sessionView = queryClient.getQueryData(getSessionViewQuery(platform, sessionId).queryKey);
    const latestDiaryEntry = sessionView?.diaryEntries.find((candidate) => candidate.id === diaryEntry.id);
    if (!latestDiaryEntry) return;
    const project = getSavedDiaryEntryState(latestDiaryEntry);
    const memory = memoryRef.current;
    const isOwnSave =
      isSameDiaryEntryDraft(project, memory.ownReply) && project.isTranscribed === memory.ownReply.isTranscribed;
    if (isOwnSave) return;
    memory.ownReply = project;
    memory.sent = getSavedDiaryEntryDraft(latestDiaryEntry);
    // A choice that was undone is not made again as the sheet is left.
    memory.isDiaryEntryModeChosen = false;
    clearTimeout(memory.pauseTimer);
    adoptDraft({ ...memory.sent, diaryEntryMode: getShownDiaryEntryMode(latestDiaryEntry) });
  });
  // Syncs the draft (state of the sheet) with the entry in the project whenever the project's fields change: its own
  // saves come back unchanged, anything else replaces what the sheet shows.
  useEffect(() => adoptProjectChange(), [diaryEntryMode, shortText, fullText, title, isTranscribed]);
}
