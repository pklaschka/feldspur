/**
 * Going from photo to photo on the photo sheet: “Nächstes Foto”, “Voriges Foto”, “Zum nächsten ohne Beschreibung”.
 * Every step saves first and does not go on while saving fails.
 */
import type { SessionView } from "../../../../shared/api.ts";
import { useCommand } from "../../../commands/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../commands.ts";
import { useShowSubjectFunction } from "../useShowSubjectFunction.ts";
import {
  getPhotoNeighbors,
  getPhotos,
  hasImageDescription,
  type PhotoImagePlace,
  type PhotoNeighbors,
} from "./photoDescriptionOrder.ts";
import type { ImageDescriptionDraftHandle } from "./useImageDescriptionDraft.ts";

/** What `usePhotoDescriptionSteps` gives the sheet. */
export interface PhotoDescriptionSteps {
  neighbors: PhotoNeighbors;
  /** “Zum nächsten ohne Beschreibung”; `null` while the open photo has none or no other lacks one. */
  showNextWithoutDescription: (() => void) | null;
  /** Saves and opens another image. */
  openImage: (imageId: string) => void;
}

/**
 * The steps of the photo sheet for the open image, and the commands `showNextPhoto` and `showPreviousPhoto`. They lead
 * from photo to photo; the further images of a stack are reached through its tiles.
 */
export function usePhotoDescriptionSteps(
  sessionView: SessionView,
  openPlace: PhotoImagePlace,
  draftHandle: ImageDescriptionDraftHandle,
): PhotoDescriptionSteps {
  const showSubject = useShowSubjectFunction(sessionView.session.id);
  const neighbors = getPhotoNeighbors(getPhotos(sessionView), openPlace.photo.id);
  const { previousPhoto, nextPhoto, nextPhotoWithoutDescription } = neighbors;
  const openImage = async (imageId: string) => {
    if (await draftHandle.saveNow()) showSubject({ source: imageId });
  };
  useCommand(
    TRANSCRIPTION_COMMANDS.showNextPhoto,
    () => {
      if (nextPhoto) void openImage(nextPhoto.id);
    },
    nextPhoto !== null,
  );
  useCommand(
    TRANSCRIPTION_COMMANDS.showPreviousPhoto,
    () => {
      if (previousPhoto) void openImage(previousPhoto.id);
    },
    previousPhoto !== null,
  );
  return {
    neighbors,
    showNextWithoutDescription:
      hasImageDescription(openPlace.photo) && nextPhotoWithoutDescription
        ? () => void openImage(nextPhotoWithoutDescription.id)
        : null,
    openImage: (imageId) => void openImage(imageId),
  };
}
