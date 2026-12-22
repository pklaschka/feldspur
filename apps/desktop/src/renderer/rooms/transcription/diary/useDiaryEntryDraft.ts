/**
 * The draft of the diary transcription sheet: what is typed stays in the sheet and saves itself after a pause, when a field is
 * left and before the sheet is left.
 */
import { useEffect, useEffectEvent, useRef, useState, type RefObject } from "react";
import type { DiaryEntryView, DiaryMode, SessionView } from "../../../../shared/api.ts";
import { usePlatform } from "../../../platform/index.ts";
import {
  getDiaryPatch,
  getSavedDiaryEntryDraft,
  getShownDiaryMode,
  isTranscribedAfterSaving,
  type DiaryEntryDraft,
  type DraftTextField,
} from "./diaryEntryDraft.ts";
import { useSerialSaving, type SerialSaving } from "./useSerialSaving.ts";

/** How long after the last key press the text saves itself, in ms: one burst of typing is one step for “Rückgängig”. */
export const TYPING_PAUSE_DURATION_MS = 800;

/** What `useDiaryEntryDraft` gives the sheet. */
export interface DiaryEntryDraftHandle {
  draft: DiaryEntryDraft;
  /** Changes a text or the title; it saves itself after a pause in typing. */
  changeText: (field: DraftTextField, text: string) => void;
  /** Chooses the form (“Nur Scan”, “Kurzform”, “Volltext”) and saves it at once. */
  chooseMode: (mode: DiaryMode) => void;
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
  saving: SerialSaving;
  /** Reads the draft outside rendering: for what happens when the sheet is left. */
  getCurrentDraft: () => DiaryEntryDraft;
  /** From now on nothing is saved any more: the entry was deleted. */
  stopSaving: () => void;
}

/** What the sheet keeps outside rendering about its draft and the project. */
interface DraftMemory {
  /** The draft as the handlers left it, for saves that run later or while the sheet is being left. */
  draft: DiaryEntryDraft;
  /** What the sheet has sent to the project (at first: the entry it opened with); the next save sends what differs. */
  sent: DiaryEntryDraft;
  /**
   * The entry's fields as the project answered them to the sheet's own saves (it may have tidied a text): a project
   * that shows anything else was changed from elsewhere.
   */
  ownReply: DiaryEntryDraft;
  /** Whether the entry counts as typed up in the project, as far as the sheet knows. */
  isTranscribed: boolean;
  /** The form was chosen by a click since the sheet opened. */
  isModeChosen: boolean;
  /** Nothing is saved any more (the entry was deleted). */
  isSavingStopped: boolean;
  /** The timer of the pause after the last key press. */
  pauseTimer: ReturnType<typeof setTimeout> | undefined;
}

/** The saves of the draft, each through the sheet's queue. */
function useDraftSaves(
  diaryEntryId: string,
  memoryRef: RefObject<DraftMemory>,
  saving: SerialSaving,
  markAllSent: (sentDraft: DiaryEntryDraft) => void,
) {
  const platform = usePlatform();
  const rememberReply = (sessionView: SessionView) => {
    const savedDiaryEntry = sessionView.diaryEntries.find((candidate) => candidate.id === diaryEntryId);
    if (!savedDiaryEntry) return;
    memoryRef.current.ownReply = getSavedDiaryEntryDraft(savedDiaryEntry);
    memoryRef.current.isTranscribed = savedDiaryEntry.isTranscribed;
  };
  const saveNow = () => {
    clearTimeout(memoryRef.current.pauseTimer);
    return saving.run(async () => {
      const memory = memoryRef.current;
      if (memory.isSavingStopped) return null;
      const sentDraft = memory.draft;
      const patch = getDiaryPatch(sentDraft, memory.sent, memory.isModeChosen, memory.isTranscribed);
      markAllSent(sentDraft);
      if (patch === null) return null;
      const sessionView = await platform.patchDiaryEntry(diaryEntryId, patch);
      memory.sent = { ...memory.sent, ...patch };
      rememberReply(sessionView);
      return sessionView;
    });
  };
  const saveAndConfirm = async () => {
    if (!(await saveNow())) return false;
    return saving.run(async () => {
      const memory = memoryRef.current;
      const isScanToConfirm = memory.draft.mode === "scan" && !memory.isTranscribed;
      if (!isScanToConfirm || memory.isSavingStopped) return null;
      const sessionView = await platform.setDiaryEntryTranscribed(diaryEntryId, true);
      rememberReply(sessionView);
      return sessionView;
    });
  };
  return { saveNow, saveAndConfirm };
}

/**
 * Replaces the draft by the entry's fields when the project changed them from elsewhere (“Rückgängig”, another
 * window); the sheet's own saves come back as it sent them and change nothing.
 */
function useProjectChangeAdoption(
  diaryEntry: DiaryEntryView,
  memoryRef: RefObject<DraftMemory>,
  adoptDraft: (draft: DiaryEntryDraft) => void,
): void {
  const { mode, shortText, fullText, title } = diaryEntry;
  const adoptProjectChange = useEffectEvent(() => {
    const project = getSavedDiaryEntryDraft(diaryEntry);
    const memory = memoryRef.current;
    const isOwnSave = (Object.keys(project) as (keyof DiaryEntryDraft)[]).every(
      (field) => project[field] === memory.ownReply[field],
    );
    if (isOwnSave) return;
    memory.ownReply = project;
    memory.sent = project;
    memory.isTranscribed = diaryEntry.isTranscribed;
    clearTimeout(memory.pauseTimer);
    adoptDraft({ ...project, mode: getShownDiaryMode(diaryEntry) });
  });
  // Syncs the draft (state of the sheet) with the entry in the project whenever the project's fields change: its own
  // saves come back unchanged, anything else replaces what the sheet shows.
  useEffect(() => adoptProjectChange(), [mode, shortText, fullText, title]);
}

/**
 * The draft of one diary entry in the diary transcription sheet. The sheet is mounted per entry (`key`), so the draft starts
 * from the project and lives as long as the entry is open; a change from elsewhere (“Rückgängig”) replaces it. What
 * was typed within the last pause is saved as the sheet is left.
 */
export function useDiaryEntryDraft(sessionId: string, diaryEntry: DiaryEntryView): DiaryEntryDraftHandle {
  const saving = useSerialSaving(sessionId);
  const [draft, setDraft] = useState<DiaryEntryDraft>(() => ({
    ...getSavedDiaryEntryDraft(diaryEntry),
    mode: getShownDiaryMode(diaryEntry),
  }));
  const [hasUnsavedChange, setHasUnsavedChange] = useState(false);
  const memoryRef = useRef<DraftMemory>({
    draft,
    sent: getSavedDiaryEntryDraft(diaryEntry),
    ownReply: getSavedDiaryEntryDraft(diaryEntry),
    isTranscribed: diaryEntry.isTranscribed,
    isModeChosen: false,
    isSavingStopped: false,
    pauseTimer: undefined,
  });
  const applyDraft = (nextDraft: DiaryEntryDraft, isUnsaved: boolean) => {
    memoryRef.current.draft = nextDraft;
    setDraft(nextDraft);
    setHasUnsavedChange(isUnsaved);
  };
  const { saveNow, saveAndConfirm } = useDraftSaves(diaryEntry.id, memoryRef, saving, (sentDraft) => {
    // Typed on while the save waited for its turn: that part is still unsaved.
    if (memoryRef.current.draft === sentDraft) setHasUnsavedChange(false);
  });
  useProjectChangeAdoption(diaryEntry, memoryRef, (projectDraft) => applyDraft(projectDraft, false));
  const saveOnLeaving = useEffectEvent(() => void saveNow());
  // Syncs the project with the draft when the sheet is left (another entry, another room): what was typed within the
  // last pause is saved on the way out, and the timer of the pause ends.
  useEffect(() => () => saveOnLeaving(), []);
  return {
    draft,
    changeText: (field, text) => {
      applyDraft({ ...memoryRef.current.draft, [field]: text }, true);
      clearTimeout(memoryRef.current.pauseTimer);
      memoryRef.current.pauseTimer = setTimeout(() => void saveNow(), TYPING_PAUSE_DURATION_MS);
    },
    chooseMode: (mode) => {
      memoryRef.current.isModeChosen = true;
      applyDraft({ ...memoryRef.current.draft, mode }, hasUnsavedChange);
      void saveNow();
    },
    saveNow,
    saveAndConfirm,
    isTranscribedAfterSaving: isTranscribedAfterSaving(draft, diaryEntry.isTranscribed),
    hasUnsavedChange,
    saving,
    getCurrentDraft: () => memoryRef.current.draft,
    stopSaving: () => {
      memoryRef.current.isSavingStopped = true;
      clearTimeout(memoryRef.current.pauseTimer);
    },
  };
}
