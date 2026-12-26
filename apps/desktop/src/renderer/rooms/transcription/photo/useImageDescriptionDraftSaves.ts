/**
 * The saves of an image description's draft: what is sent to the project and when, and what happens to a text that has
 * not arrived when the sheet is left.
 */
import { useLingui } from "@lingui/react/macro";
import { useEffect, useEffectEvent, type RefObject } from "react";
import type { SourceView } from "../../../../shared/api.ts";
import { formatErrorLine } from "../../../errors/index.ts";
import { usePlatform, useSaveBeforeWindowCloses } from "../../../platform/index.ts";
import { showToast } from "../../../ui/index.ts";
import type { SessionSaveQueue } from "../diary/useSessionSaveQueue.ts";
import { useShowSubjectFunction } from "../useShowSubjectFunction.ts";
import { findUnsavedImageDescriptionDraft, unsavedImageDescriptionDrafts } from "./unsavedImageDescriptionDrafts.ts";

/** What the field keeps outside rendering about its draft and the project. */
export interface ImageDescriptionDraftMemory {
  /** The draft as the handlers left it, for saves that run later or while the sheet is being left. */
  draft: string;
  /** What the project holds as far as the field knows: what it opened with, sent, or was told from elsewhere. */
  savedText: string;
  /** Why the last save failed; `null` while none did. */
  lastError: unknown;
  /** The timer of the pause after the last key press. */
  pauseTimer: ReturnType<typeof setTimeout> | undefined;
}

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
      const hasChange = isUnsaved(memory);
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

/**
 * Saves on the way out what the project does not hold yet. The draft is kept meanwhile
 * (`unsavedImageDescriptionDrafts`): if the save fails, a message says so, and the sheet opens with the draft again and
 * tries once more.
 */
export function useSavingImageDescriptionOnLeaving(
  sessionId: string,
  image: SourceView,
  memoryRef: RefObject<ImageDescriptionDraftMemory>,
  saveNow: () => Promise<boolean>,
): void {
  const showNotSavedToast = useShowNotSavedToastFunction(sessionId, image);
  const sourceId = image.id;
  const forgetKeptDraft = () => unsavedImageDescriptionDrafts.send({ type: "forgetDraft", sourceId });
  // Saves what is not saved yet. The draft is kept until that worked; if it fails, a message leads back to the photo.
  const saveOnLeaving = useEffectEvent(async () => {
    const memory = memoryRef.current;
    if (!isUnsaved(memory)) return forgetKeptDraft();
    const unsavedDraft = { draft: memory.draft, savedText: memory.savedText };
    unsavedImageDescriptionDrafts.send({ type: "keepDraft", sourceId, unsavedDraft });
    if (await saveNow()) return forgetKeptDraft();
    showNotSavedToast(memory.lastError);
  });
  // Sends once more what an earlier save on the way out did not bring into the project.
  const saveKeptDraft = useEffectEvent(async () => {
    if (findUnsavedImageDescriptionDraft(image) !== null && (await saveNow())) forgetKeptDraft();
  });
  useSaveBeforeWindowCloses(async () => {
    const isSaved = await saveNow();
    if (isSaved) forgetKeptDraft();
    return isSaved;
  });
  // Syncs the project with the draft as the sheet opens (what a save on the way out did not bring there is sent once
  // more) and as it is left (another photo, another room): what was typed within the last pause is saved.
  useEffect(() => {
    void saveKeptDraft();
    return () => void saveOnLeaving();
  }, []);
}

/** Whether the project does not hold the draft yet. Blanks at its ends do not count, the project drops them. */
const isUnsaved = ({ draft, savedText }: ImageDescriptionDraftMemory) => draft.trim() !== savedText;

/** Says that a description did not arrive after its sheet was left, with the way back to it: the sheet still has it. */
function useShowNotSavedToastFunction(sessionId: string, image: SourceView): (error: unknown) => void {
  const { t, i18n } = useLingui();
  const showSubject = useShowSubjectFunction(sessionId);
  const imageLabel = image.label;
  return (error) =>
    showToast({
      tone: "bad",
      persistent: true,
      lead: t({
        comment:
          "First sentence of the message when the typed description of a photo could not be saved after its sheet was left; the reason follows; {imageLabel}: the photo's short label like F-003",
        message: `Die Bildbeschreibung zu ${imageLabel} ist nicht gespeichert.`,
      }),
      text: formatErrorLine(error, i18n),
      action: {
        label: t({
          comment:
            "Action of the message that a typed text was not saved: opens the diary entry or photo, where the text still stands",
          message: "Zum Text",
        }),
        run: () => showSubject({ source: image.id }),
      },
    });
}
