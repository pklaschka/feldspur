/**
 * Going from photo to photo on the photo sheet: “Nächstes Foto”, “Voriges Foto”, “Zum nächsten ohne Beschreibung”.
 * Every step saves first and does not go on while saving fails.
 */
import type { SessionView } from "../../../../shared/api.ts";
import { useCommand } from "../../../commands/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../commands.ts";
import { useShowSubjectFunction } from "../useShowSubjectFunction.ts";
import {
  getPhotoImageNeighbors,
  getPhotoImagePlaces,
  hasImageDescription,
  type PhotoImageNeighbors,
  type PhotoImagePlace,
} from "./photoDescriptionOrder.ts";
import type { ImageDescriptionDraftHandle } from "./useImageDescriptionDraft.ts";

/** What `usePhotoDescriptionSteps` gives the sheet. */
export interface PhotoDescriptionSteps {
  neighbors: PhotoImageNeighbors;
  /** “Zum nächsten ohne Beschreibung”; `null` while the open image has none or no other lacks one. */
  showNextWithoutDescription: (() => void) | null;
  /** Saves and opens another image. */
  openImage: (imageId: string) => void;
}

/** The steps of the photo sheet for the open image, and the commands `showNextPhoto` and `showPreviousPhoto`. */
export function usePhotoDescriptionSteps(
  sessionView: SessionView,
  openPlace: PhotoImagePlace,
  draftHandle: ImageDescriptionDraftHandle,
): PhotoDescriptionSteps {
  const showSubject = useShowSubjectFunction(sessionView.session.id);
  const neighbors = getPhotoImageNeighbors(getPhotoImagePlaces(sessionView), openPlace.image.id);
  const { previousPlace, nextPlace, nextPlaceWithoutDescription } = neighbors;
  const openImage = async (imageId: string) => {
    if (await draftHandle.saveNow()) showSubject({ source: imageId });
  };
  useCommand(
    TRANSCRIPTION_COMMANDS.showNextPhoto,
    () => {
      if (nextPlace) void openImage(nextPlace.image.id);
    },
    nextPlace !== null,
  );
  useCommand(
    TRANSCRIPTION_COMMANDS.showPreviousPhoto,
    () => {
      if (previousPlace) void openImage(previousPlace.image.id);
    },
    previousPlace !== null,
  );
  return {
    neighbors,
    showNextWithoutDescription:
      hasImageDescription(openPlace.image) && nextPlaceWithoutDescription
        ? () => void openImage(nextPlaceWithoutDescription.image.id)
        : null,
    openImage: (imageId) => void openImage(imageId),
  };
}
