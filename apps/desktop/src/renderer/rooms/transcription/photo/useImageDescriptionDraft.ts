/**
 * The draft of an image's description: what is typed stays in the sheet and saves itself after a pause, when the field
 * is left and before the sheet is left.
 */
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { SourceView } from "../../../../shared/api.ts";
import { getSessionViewQuery, usePlatform } from "../../../platform/index.ts";
import { TYPING_PAUSE_DURATION_MS } from "../diary/diaryEntryText/useDiaryEntryDraft.ts";
import { useSessionSaveQueue, type SessionSaveQueue } from "../diary/diaryEntryText/useSessionSaveQueue.ts";
import type { ImageDescriptionDraftMemory } from "./imageDescriptionDraftMemory.ts";
import { findUnsavedImageDescriptionDraft } from "./unsavedImageDescriptionDrafts.ts";
import { useSaveImageDescriptionFunction } from "./useSaveImageDescriptionFunction.ts";
import { useSavingImageDescriptionOnLeaving } from "./useSavingImageDescriptionOnLeaving.ts";

/** What `useImageDescriptionDraft` gives the sheet. */
export interface ImageDescriptionDraftHandle {
  draft: string;
  /** Changes the text; it saves itself after a pause in typing. */
  changeText: (text: string) => void;
  /**
   * Saves what is not saved yet, now.
   *
   * @returns Whether the project holds the draft afterwards; `false` when saving failed.
   */
  saveNow: () => Promise<boolean>;
  /** Whether something typed is not on its way to the project yet. */
  hasUnsavedChange: boolean;
  saveQueue: SessionSaveQueue;
}

/**
 * The draft of one image's description. The sheet is mounted per image (`key`), so the draft starts from the project
 * (or from what was typed here before and never arrived) and lives as long as the image is open; a change from
 * elsewhere (“Rückgängig”) replaces it.
 */
export function useImageDescriptionDraft(sessionId: string, image: SourceView): ImageDescriptionDraftHandle {
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const saveQueue = useSessionSaveQueue(sessionId);
  const [unsavedDraft] = useState(() => findUnsavedImageDescriptionDraft(image));
  const [draft, setDraft] = useState(unsavedDraft ?? image.imageDescription);
  const [hasUnsavedChange, setHasUnsavedChange] = useState(unsavedDraft !== null);
  const memoryRef = useRef<ImageDescriptionDraftMemory>({
    draft,
    savedText: image.imageDescription,
    lastError: null,
    pauseTimer: undefined,
  });
  const applyDraft = (nextDraft: string, isUnsaved: boolean) => {
    memoryRef.current.draft = nextDraft;
    setDraft(nextDraft);
    setHasUnsavedChange(isUnsaved);
  };
  const saveNow = useSaveImageDescriptionFunction(image.id, memoryRef, saveQueue, (sentDraft) => {
    // Typed on while the save waited for its turn: that part is still unsaved.
    if (memoryRef.current.draft === sentDraft) setHasUnsavedChange(false);
  });
  // Takes over the description from the project unless it is the one this sheet stored.
  const adoptProjectChange = useEffectEvent(() => {
    // From the cache, not from the last rendering: that one may lie one own save behind.
    const sessionView = queryClient.getQueryData(getSessionViewQuery(platform, sessionId).queryKey);
    const latestImage = sessionView?.sources.find((source) => source.id === image.id);
    const memory = memoryRef.current;
    if (!latestImage || latestImage.imageDescription === memory.savedText) return;
    memory.savedText = latestImage.imageDescription;
    clearTimeout(memory.pauseTimer);
    applyDraft(latestImage.imageDescription, false);
  });
  // Syncs the draft (state of the sheet) with the description in the project whenever that changes: its own saves come
  // back as they were sent, anything else replaces what the sheet shows.
  useEffect(() => adoptProjectChange(), [image.imageDescription]);
  useSavingImageDescriptionOnLeaving(sessionId, image, memoryRef, saveNow);
  return {
    draft,
    changeText: (text) => {
      applyDraft(text, true);
      clearTimeout(memoryRef.current.pauseTimer);
      memoryRef.current.pauseTimer = setTimeout(() => void saveNow(), TYPING_PAUSE_DURATION_MS);
    },
    saveNow,
    hasUnsavedChange,
    saveQueue,
  };
}
