/**
 * The draft of the typing-up sheet: what is typed stays in the sheet and saves itself after a pause, when a field is
 * left and before the sheet is left.
 */
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { DiaryEntryView, DiaryMode, SessionView } from "../../../../shared/api.ts";
import { usePlatform } from "../../../platform/index.ts";
import {
  getDiaryPatch,
  getSavedDiaryEntryDraft,
  getShownDiaryMode,
  isTypedUpAfterSaving,
  type DiaryEntryDraft,
} from "./diaryEntryDraft.ts";
import { useSerialSaving, type SerialSaving } from "./useSerialSaving.ts";

/** How long after the last key press the text saves itself, in ms: one burst of typing is one step for “Rückgängig”. */
export const TYPING_PAUSE_DURATION_MS = 800;

/** What `useDiaryEntryDraft` gives the sheet. */
export interface DiaryEntryDraftHandle {
  draft: DiaryEntryDraft;
  /** Changes a text or the title; it saves itself after a pause in typing. */
  changeText: (field: "shortText" | "fullText" | "title", text: string) => void;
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
  isTypedUpAfterSaving: boolean;
  /** Whether something typed is not on its way to the project yet. */
  hasUnsavedChange: boolean;
  saving: SerialSaving;
  /** Reads the draft outside rendering: for what happens when the sheet is left. */
  getCurrentDraft: () => DiaryEntryDraft;
  /** From now on nothing is saved any more: the entry was deleted. */
  stopSaving: () => void;
}

/** The entry with this id in a view of the session. */
const findDiaryEntry = (sessionView: SessionView, diaryEntryId: string) =>
  sessionView.diaryEntries.find((candidate) => candidate.id === diaryEntryId);

/**
 * The draft of one diary entry in the typing-up sheet. The sheet is mounted per entry (`key`), so the draft starts
 * from the project and lives as long as the entry is open; a change from elsewhere (“Rückgängig”) replaces it.
 */
export function useDiaryEntryDraft(sessionId: string, diaryEntry: DiaryEntryView): DiaryEntryDraftHandle {
  const platform = usePlatform();
  const saving = useSerialSaving(sessionId);
  const [draft, setDraft] = useState<DiaryEntryDraft>(() => ({
    ...getSavedDiaryEntryDraft(diaryEntry),
    mode: getShownDiaryMode(diaryEntry),
  }));
  const [hasUnsavedChange, setHasUnsavedChange] = useState(false);
  // The draft as the handlers left it, for saves that run later or while the sheet is being left.
  const draftRef = useRef(draft);
  // What the sheet has sent to the project (at first: the entry it opened with); the next save sends what differs.
  const savedRef = useRef({ ...getSavedDiaryEntryDraft(diaryEntry), isTypedUp: diaryEntry.isTypedUp });
  // The entry's fields as the project answered them to the sheet's own saves (it may have tidied a text): a project
  // that shows anything else was changed from elsewhere.
  const ownReplyRef = useRef(getSavedDiaryEntryDraft(diaryEntry));
  const isModeChosenRef = useRef(false);
  const isSavingStoppedRef = useRef(false);
  const pauseTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const applyDraft = (nextDraft: DiaryEntryDraft) => {
    draftRef.current = nextDraft;
    setDraft(nextDraft);
  };
  const rememberSaved = (sessionView: SessionView) => {
    const savedDiaryEntry = findDiaryEntry(sessionView, diaryEntry.id);
    if (!savedDiaryEntry) return;
    ownReplyRef.current = getSavedDiaryEntryDraft(savedDiaryEntry);
    savedRef.current = { ...savedRef.current, isTypedUp: savedDiaryEntry.isTypedUp };
  };
  const saveNow = () => {
    clearTimeout(pauseTimerRef.current);
    return saving.run(async () => {
      if (isSavingStoppedRef.current) return null;
      const sentDraft = draftRef.current;
      const patch = getDiaryPatch(sentDraft, savedRef.current, isModeChosenRef.current, savedRef.current.isTypedUp);
      if (draftRef.current === sentDraft) setHasUnsavedChange(false);
      if (patch === null) return null;
      const sessionView = await platform.patchDiaryEntry(diaryEntry.id, patch);
      savedRef.current = { ...savedRef.current, ...patch };
      rememberSaved(sessionView);
      return sessionView;
    });
  };
  const saveAndConfirm = async () => {
    if (!(await saveNow())) return false;
    return saving.run(async () => {
      const isScanToConfirm = draftRef.current.mode === "scan" && !savedRef.current.isTypedUp;
      if (!isScanToConfirm || isSavingStoppedRef.current) return null;
      const sessionView = await platform.setDiaryEntryTypedUp(diaryEntry.id, true);
      rememberSaved(sessionView);
      return sessionView;
    });
  };
  const changeText: DiaryEntryDraftHandle["changeText"] = (field, text) => {
    applyDraft({ ...draftRef.current, [field]: text });
    setHasUnsavedChange(true);
    clearTimeout(pauseTimerRef.current);
    pauseTimerRef.current = setTimeout(() => void saveNow(), TYPING_PAUSE_DURATION_MS);
  };
  const chooseMode = (mode: DiaryMode) => {
    isModeChosenRef.current = true;
    applyDraft({ ...draftRef.current, mode });
    void saveNow();
  };

  const { mode: projectMode, shortText: projectShortText, fullText: projectFullText, title: projectTitle } = diaryEntry;
  const adoptProjectChange = useEffectEvent(() => {
    const project = getSavedDiaryEntryDraft(diaryEntry);
    const ownReply = ownReplyRef.current;
    const isOwnSave =
      project.mode === ownReply.mode &&
      project.shortText === ownReply.shortText &&
      project.fullText === ownReply.fullText &&
      project.title === ownReply.title;
    if (isOwnSave) return;
    // Changed from elsewhere (“Rückgängig”, another window): the project's fields replace the draft.
    ownReplyRef.current = project;
    savedRef.current = { ...project, isTypedUp: diaryEntry.isTypedUp };
    clearTimeout(pauseTimerRef.current);
    applyDraft({ ...project, mode: getShownDiaryMode(diaryEntry) });
    setHasUnsavedChange(false);
  });
  // Syncs the draft (state of the sheet) with the entry in the project whenever the project's fields change: its own
  // saves come back unchanged, anything else replaces what the sheet shows.
  useEffect(() => adoptProjectChange(), [projectMode, projectShortText, projectFullText, projectTitle]);

  const saveOnLeaving = useEffectEvent(() => void saveNow());
  // Syncs the project with the draft when the sheet is left (another entry, another room): what was typed within the
  // last pause is saved on the way out, and the timer of the pause ends.
  useEffect(() => () => saveOnLeaving(), []);

  return {
    draft,
    changeText,
    chooseMode,
    saveNow,
    saveAndConfirm,
    isTypedUpAfterSaving: isTypedUpAfterSaving(draft, diaryEntry.isTypedUp),
    hasUnsavedChange,
    saving,
    getCurrentDraft: () => draftRef.current,
    stopSaving: () => {
      isSavingStoppedRef.current = true;
      clearTimeout(pauseTimerRef.current);
    },
  };
}
