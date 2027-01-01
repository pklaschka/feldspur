import { useLingui } from "@lingui/react/macro";
import { useEffect, useEffectEvent, type RefObject } from "react";
import type { SourceView } from "../../../../../shared/api/index.ts";
import { formatErrorLine } from "../../../../errors/index.ts";
import { useSaveBeforeWindowCloses } from "../../../../platform/index.ts";
import { showToast } from "../../../../ui/index.ts";
import { useShowSubjectFunction } from "../../subject/index.ts";
import { isImageDescriptionDraftUnsaved, type ImageDescriptionDraftMemory } from "./imageDescriptionDraftMemory.ts";
import { findUnsavedImageDescriptionDraft, unsavedImageDescriptionDrafts } from "./unsavedImageDescriptionDrafts.ts";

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
    if (!isImageDescriptionDraftUnsaved(memory)) return forgetKeptDraft();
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
