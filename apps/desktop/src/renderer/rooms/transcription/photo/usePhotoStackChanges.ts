/** Stacking photos that show the same on the photo sheet, and undoing or rearranging a stack. */
import type { SessionView, SourceView } from "../../../../shared/api.ts";
import { useErrorToast } from "../../../errors/index.ts";
import { useSessionChangeMutation } from "../../../files/index.ts";
import type { PhotoImagePlace } from "./photoDescriptionOrder.ts";
import type { ImageDescriptionDraftHandle } from "./useImageDescriptionDraft.ts";

/** What `usePhotoStackChanges` gives the sheet. */
export interface PhotoStackChanges {
  /**
   * Stacks the open photo with the one before; `null` where that is not offered: for a further image, for the first
   * photo, and when the two come from different devices (a stacked image takes over the device of its photo).
   */
  stackWithPreviousPhoto: (() => void) | null;
  /** Makes the image shown the one on top. */
  putImageOnTop: () => void;
  /** Makes the image shown a photo of its own again. */
  takeImageOut: () => void;
  /** Saving the text failed or a change is under way: no further change for now. */
  isBlocked: boolean;
}

/**
 * The changes of the stack for the image shown. Each saves the text first and does nothing while that fails; the image
 * stays open, and the sheet then shows the description of the stack it belongs to.
 */
export function usePhotoStackChanges(
  sessionView: SessionView,
  { photo, image }: PhotoImagePlace,
  previousPhoto: SourceView | null,
  draftHandle: ImageDescriptionDraftHandle,
): PhotoStackChanges {
  const sessionChangeMutation = useSessionChangeMutation(sessionView.session.id);
  const showErrorToast = useErrorToast();
  const saveAndChange = async (sessionChange: Parameters<typeof sessionChangeMutation.mutate>[0]) => {
    if (await draftHandle.saveNow()) sessionChangeMutation.mutate(sessionChange, { onError: showErrorToast });
  };
  const isStackable = previousPhoto !== null && image.id === photo.id && previousPhoto.deviceId === photo.deviceId;
  return {
    stackWithPreviousPhoto: isStackable
      ? () => void saveAndChange((platform) => platform.setPartOf(photo.id, previousPhoto.id))
      : null,
    putImageOnTop: () => void saveAndChange((platform) => platform.setPhotoStackTopImage(image.id)),
    takeImageOut: () => void saveAndChange((platform) => platform.setPartOf(image.id, null)),
    isBlocked: draftHandle.saving.status === "failed" || sessionChangeMutation.isPending,
  };
}
