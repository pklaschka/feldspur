/**
 * The saves of the diary transcription sheet's draft: what is sent to the project and when, and what happens to a
 * text that has not arrived when the sheet is left.
 */
import { useLingui } from "@lingui/react/macro";
import { useEffect, useEffectEvent, type RefObject } from "react";
import type { DiaryEntryView, SessionView } from "../../../../../shared/api.ts";
import { formatErrorLine } from "../../../../errors/index.ts";
import { usePlatform, useSaveBeforeWindowCloses } from "../../../../platform/index.ts";
import { showToast } from "../../../../ui/index.ts";
import { getDiaryEntryPatch, getSavedDiaryEntryDraft, type DiaryEntryDraft } from "./diaryEntryDraft.ts";
import { findUnsavedDiaryEntryDraft, unsavedDiaryEntryDrafts } from "./unsavedDiaryEntryDrafts.ts";
import type { SessionSaveQueue } from "./useSessionSaveQueue.ts";
import { useShowSubjectFunction } from "../../subject/useShowSubjectFunction.ts";

/** What of an entry the project can change under an open sheet: the fields of the draft, and whether it is typed up. */
export type SavedDiaryEntryState = DiaryEntryDraft & Pick<DiaryEntryView, "isTranscribed">;

/** What the sheet keeps outside rendering about its draft and the project. */
export interface DraftMemory {
  /** The draft as the handlers left it, for saves that run later or while the sheet is being left. */
  draft: DiaryEntryDraft;
  /** What the sheet has sent to the project (at first: the entry it opened with); the next save sends what differs. */
  sent: DiaryEntryDraft;
  /**
   * The entry as the project answered it to the sheet's own saves (it may have tidied a text): a project that shows
   * anything else was changed from elsewhere.
   */
  ownReply: SavedDiaryEntryState;
  /** The entry mode was chosen by a click since the sheet opened. */
  isDiaryEntryModeChosen: boolean;
  /** Nothing is saved any more (the entry was deleted). */
  isSavingStopped: boolean;
  /** Why the last save failed; `null` while none did. */
  lastError: unknown;
  /** The timer of the pause after the last key press. */
  pauseTimer: ReturnType<typeof setTimeout> | undefined;
}

/**
 * The saves of the draft, each through the sheet's queue.
 *
 * @param markAllSent Called with the draft a save is about to send.
 */
export function useDiaryEntryDraftSaves(
  diaryEntryId: string,
  memoryRef: RefObject<DraftMemory>,
  saveQueue: SessionSaveQueue,
  markAllSent: (sentDraft: DiaryEntryDraft) => void,
) {
  const platform = usePlatform();
  /** Makes a call of the sheet and remembers its reply, or why it failed. */
  const callProject = async (call: () => Promise<SessionView>) => {
    const memory = memoryRef.current;
    try {
      const sessionView = await call();
      const savedDiaryEntry = sessionView.diaryEntries.find((candidate) => candidate.id === diaryEntryId);
      if (savedDiaryEntry) memory.ownReply = getSavedDiaryEntryState(savedDiaryEntry);
      return sessionView;
    } catch (error) {
      memory.lastError = error;
      throw error;
    }
  };
  const saveNow = () => {
    clearTimeout(memoryRef.current.pauseTimer);
    return saveQueue.run(async () => {
      const memory = memoryRef.current;
      if (memory.isSavingStopped) return null;
      const sentDraft = memory.draft;
      const patch = getOpenPatch(memory);
      markAllSent(sentDraft);
      if (patch === null) return null;
      const sessionView = await callProject(() => platform.patchDiaryEntry(diaryEntryId, patch));
      memory.sent = { ...memory.sent, ...patch };
      return sessionView;
    });
  };
  const saveAndConfirm = async () => {
    if (!(await saveNow())) return false;
    return saveQueue.run(async () => {
      const memory = memoryRef.current;
      const isScanToConfirm = memory.draft.diaryEntryMode === "scan" && !memory.ownReply.isTranscribed;
      if (!isScanToConfirm || memory.isSavingStopped) return null;
      return callProject(() => platform.setDiaryEntryTranscribed(diaryEntryId, true));
    });
  };
  return { saveNow, saveAndConfirm };
}

/**
 * Saves on the way out what the project does not hold yet. The draft is kept meanwhile (`unsavedDiaryEntryDrafts`): if
 * the save fails, a message says so, and the sheet opens with the draft again and tries once more.
 */
export function useSavingOnLeaving(
  sessionId: string,
  diaryEntry: DiaryEntryView,
  memoryRef: RefObject<DraftMemory>,
  saveNow: () => Promise<boolean>,
): void {
  const showNotSavedToast = useShowNotSavedToastFunction(sessionId, diaryEntry);
  const diaryEntryId = diaryEntry.id;
  const forgetKeptDraft = () => unsavedDiaryEntryDrafts.send({ type: "forgetDraft", diaryEntryId });
  // Saves what is not saved yet. The draft is kept until that worked; if it fails, a message leads back to the entry.
  const saveOnLeaving = useEffectEvent(async () => {
    const memory = memoryRef.current;
    // All of it arrived, or the entry is gone: a draft kept from an earlier failure is out of date.
    if (memory.isSavingStopped || getOpenPatch(memory) === null) return forgetKeptDraft();
    const { draft, isDiaryEntryModeChosen } = memory;
    const unsavedDraft = { draft, isDiaryEntryModeChosen, savedDraft: getSavedDiaryEntryDraft(diaryEntry) };
    unsavedDiaryEntryDrafts.send({ type: "keepDraft", diaryEntryId, unsavedDraft });
    if (await saveNow()) return forgetKeptDraft();
    showNotSavedToast(memory.lastError);
  });
  // Sends once more what an earlier save on the way out did not bring into the project.
  const saveKeptDraft = useEffectEvent(async () => {
    if (findUnsavedDiaryEntryDraft(diaryEntry) !== null && (await saveNow())) forgetKeptDraft();
  });
  useSaveBeforeWindowCloses(async () => {
    const isSaved = await saveNow();
    if (isSaved) forgetKeptDraft();
    return isSaved;
  });
  // Syncs the project with the draft as the sheet opens (what a save on the way out did not bring there is sent once
  // more) and as it is left (another entry, another room): what was typed within the last pause is saved.
  useEffect(() => {
    void saveKeptDraft();
    return () => void saveOnLeaving();
  }, []);
}

/** What the project holds of an entry that the sheet follows. */
export function getSavedDiaryEntryState(diaryEntry: DiaryEntryView): SavedDiaryEntryState {
  return {
    ...getSavedDiaryEntryDraft(diaryEntry),
    isTranscribed: diaryEntry.isTranscribed,
  };
}

/** Says that a text did not arrive after its sheet was left, with the way back to it: the sheet still has it. */
function useShowNotSavedToastFunction(sessionId: string, diaryEntry: DiaryEntryView): (error: unknown) => void {
  const { t, i18n } = useLingui();
  const showSubject = useShowSubjectFunction(sessionId);
  const diaryEntryLabel = diaryEntry.label;
  return (error) =>
    showToast({
      tone: "bad",
      persistent: true,
      lead: t({
        comment:
          "First sentence of the message when the typed text of a diary entry could not be saved after its sheet was left; the reason follows; {diaryEntryLabel}: the entry's short label like T-02 · 2",
        message: `Der Text von ${diaryEntryLabel} ist nicht gespeichert.`,
      }),
      text: formatErrorLine(error, i18n),
      action: {
        label: t({
          comment:
            "Action of the message that a typed text was not saved: opens the diary entry, where the text still stands",
          message: "Zum Text",
        }),
        run: () => showSubject({ diaryEntry: diaryEntry.id }),
      },
    });
}

/** The change that brings the project to the draft; `null` when it is there already. */
function getOpenPatch({ draft, sent, isDiaryEntryModeChosen, ownReply }: DraftMemory) {
  return getDiaryEntryPatch(draft, sent, isDiaryEntryModeChosen, ownReply.isTranscribed);
}
