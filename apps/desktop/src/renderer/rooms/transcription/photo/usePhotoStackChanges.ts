/** Stacking photos that show the same on the photo subject sheet, and undoing or rearranging a stack. */
import type { SessionView, SourceView } from "../../../../shared/api/index.ts";
import { useErrorToast } from "../../../errors/index.ts";
import { useSessionChangeMutation } from "../../../files/index.ts";
import type { PhotoPlace } from "./photoSubjectOrder.ts";
import type { ImageDescriptionDraftHandle } from "./imageDescription/index.ts";

/** What `usePhotoStackChanges` gives the sheet. */
export interface PhotoStackChanges {
  /**
   * Stacks the open subject with the one before, a stack with all its photos and whichever of them is shown: so one can
   * go on stacking right after the first time. `null` where that is not offered: for the first subject, and when the
   * two come from different devices (a stacked photo takes over the device of the one on top).
   */
  stackWithPreviousPhotoSubject: (() => void) | null;
  /** Makes the photo shown the one on top. */
  putPhotoOnTop: () => void;
  /** Makes the photo shown a subject of its own again. */
  takePhotoOut: () => void;
  /** Saving the text failed or a change is under way: no further change for now. */
  isBlocked: boolean;
}

/**
 * The changes of the stack for the photo shown. Each saves the text first and does nothing while that fails; the photo
 * stays open, and the sheet then shows the description of the stack it belongs to.
 */
export function usePhotoStackChanges(
  sessionView: SessionView,
  { photoSubject, photo }: PhotoPlace,
  previousPhotoSubject: SourceView | null,
  draftHandle: ImageDescriptionDraftHandle,
): PhotoStackChanges {
  const sessionChangeMutation = useSessionChangeMutation(sessionView.session.id);
  const showErrorToast = useErrorToast();
  const saveAndChange = async (sessionChange: Parameters<typeof sessionChangeMutation.mutate>[0]) => {
    if (await draftHandle.saveNow()) sessionChangeMutation.mutate(sessionChange, { onError: showErrorToast });
  };
  const isStackable = previousPhotoSubject !== null && previousPhotoSubject.deviceId === photoSubject.deviceId;
  return {
    stackWithPreviousPhotoSubject: isStackable
      ? () => void saveAndChange((platform) => platform.setMainImage(photoSubject.id, previousPhotoSubject.id))
      : null,
    putPhotoOnTop: () => void saveAndChange((platform) => platform.setPhotoStackMainImage(photo.id)),
    takePhotoOut: () => void saveAndChange((platform) => platform.setMainImage(photo.id, null)),
    isBlocked: draftHandle.saveQueue.savingStatus === "failed" || sessionChangeMutation.isPending,
  };
}
