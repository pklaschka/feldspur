/**
 * Going from subject to subject on the photo subject sheet: “Nächstes Motiv”, “Voriges Motiv”, “Zum nächsten ohne
 * Beschreibung”. Every step saves first and does not go on while saving fails.
 */
import type { SessionView } from "../../../../shared/api.ts";
import { useCommand } from "../../../commands/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../commands.ts";
import { useShowSubjectFunction } from "../subject/useShowSubjectFunction.ts";
import {
  getPhotoSubjectNeighbours,
  getPhotoSubjects,
  hasImageDescription,
  type PhotoPlace,
  type PhotoSubjectNeighbours,
} from "./photoSubjectOrder.ts";
import type { ImageDescriptionDraftHandle } from "./useImageDescriptionDraft.ts";

/** What `usePhotoSubjectSteps` gives the sheet. */
export interface PhotoSubjectSteps {
  neighbours: PhotoSubjectNeighbours;
  /** “Zum nächsten ohne Beschreibung”; `null` while the open photo subject has none or no other lacks one. */
  showNextWithoutDescription: (() => void) | null;
  /** Saves and opens another photo. */
  openPhoto: (photoId: string) => void;
}

/**
 * The steps of the photo subject sheet for the open photo, and the commands `showNextPhotoSubject` and
 * `showPreviousPhotoSubject`. They lead from subject to subject; the other photos of a stack are reached through its
 * tiles.
 */
export function usePhotoSubjectSteps(
  sessionView: SessionView,
  openPlace: PhotoPlace,
  draftHandle: ImageDescriptionDraftHandle,
): PhotoSubjectSteps {
  const showSubject = useShowSubjectFunction(sessionView.session.id);
  const neighbours = getPhotoSubjectNeighbours(getPhotoSubjects(sessionView), openPlace.photoSubject.id);
  const { previousPhotoSubject, nextPhotoSubject, nextPhotoSubjectWithoutDescription } = neighbours;
  const openPhoto = async (photoId: string) => {
    if (await draftHandle.saveNow()) showSubject({ source: photoId });
  };
  useCommand(
    TRANSCRIPTION_COMMANDS.showNextPhotoSubject,
    () => {
      if (nextPhotoSubject) void openPhoto(nextPhotoSubject.id);
    },
    nextPhotoSubject !== null,
  );
  useCommand(
    TRANSCRIPTION_COMMANDS.showPreviousPhotoSubject,
    () => {
      if (previousPhotoSubject) void openPhoto(previousPhotoSubject.id);
    },
    previousPhotoSubject !== null,
  );
  return {
    neighbours,
    showNextWithoutDescription:
      hasImageDescription(openPlace.photoSubject) && nextPhotoSubjectWithoutDescription
        ? () => void openPhoto(nextPhotoSubjectWithoutDescription.id)
        : null,
    openPhoto: (photoId) => void openPhoto(photoId),
  };
}
