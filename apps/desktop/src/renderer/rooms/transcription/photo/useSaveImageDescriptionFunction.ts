import type { RefObject } from "react";
import { usePlatform } from "../../../platform/index.ts";
import type { SessionSaveQueue } from "../diary/diaryEntryText/useSessionSaveQueue.ts";
import { isImageDescriptionDraftUnsaved, type ImageDescriptionDraftMemory } from "./imageDescriptionDraftMemory.ts";

/**
 * Gives the function that saves the draft now, through the queue of the field.
 *
 * @param markAllSent Called with the draft a save is about to send.
 */
export function useSaveImageDescriptionFunction(
  imageId: string,
  memoryRef: RefObject<ImageDescriptionDraftMemory>,
  saveQueue: SessionSaveQueue,
  markAllSent: (sentDraft: string) => void,
): () => Promise<boolean> {
  const platform = usePlatform();
  return () => {
    clearTimeout(memoryRef.current.pauseTimer);
    return saveQueue.run(async () => {
      const memory = memoryRef.current;
      const hasChange = isImageDescriptionDraftUnsaved(memory);
      const text = memory.draft.trim();
      markAllSent(memory.draft);
      if (!hasChange) return null;
      const previousSavedText = memory.savedText;
      // Before the reply: the session's view may arrive first, and is then known as the field's own save.
      memory.savedText = text;
      try {
        return await platform.setImageDescription(imageId, text);
      } catch (error) {
        memory.savedText = previousSavedText;
        memory.lastError = error;
        throw error;
      }
    });
  };
}
