/**
 * The sheet for describing a photo in words in the room “Transkription”. The design shows no screen for it; it is the
 * diary transcription sheet with fewer parts. Describing is optional: nothing here waits or counts as open.
 */
import { msg } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import type { ReactNode } from "react";
import type { SessionView, SourceView } from "../../../../shared/api/index.ts";
import { Sheet } from "../../../ui/index.ts";
import { TextFieldGroup } from "../textFields/index.ts";
import { JumpOriginBar } from "../subject/index.ts";
import { ImageDescriptionField, useImageDescriptionDraft } from "./imageDescription/index.ts";
import { PhotoSubjectBar } from "./PhotoSubjectBar.tsx";
import { PhotoSubjectFooter } from "./PhotoSubjectFooter.tsx";
import { PhotoSubjectStepButtons } from "./PhotoSubjectStepButtons.tsx";
import { PhotoTileStrip } from "./PhotoTileStrip.tsx";
import { PhotoPicture } from "./PhotoPicture.tsx";
import { PhotoStackActions } from "./PhotoStackActions.tsx";
import { usePhotoSubjectSteps } from "./usePhotoSubjectSteps.ts";
import { useWasPhotoOpenBefore } from "./useWasPhotoOpenBefore.ts";
import { usePhotoStackChanges } from "./usePhotoStackChanges.ts";
import { findPhotoPlace, getPhotosOfSubject, hasImageDescription, type PhotoPlace } from "../model/index.ts";
import styles from "./PhotoSubjectSheet.module.css";

/** Properties of `PhotoSubjectSheet`. */
export interface PhotoSubjectSheetProps {
  sessionView: SessionView;
  /** The photo shown: the one on top of a subject, or one below it in its stack. */
  shownPhotoSource: SourceView;
}

const DESCRIPTION_GROUP_LABEL = msg({
  comment:
    "Name of the right half of the photo subject sheet, read out only: the field for the description and the buttons that lead on",
  message: "Beschreibung des Motivs",
});

/**
 * The photo subject sheet over the whole width right of the list. Above it the bar (when the photo was taken, “Motiv 3
 * von 14”) and, for a stack of photos that show the same, a tile per photo with what can be done with the one shown; on
 * the sheet the whole picture on the left, on the right “Bildbeschreibung”, one for the whole stack, and the buttons
 * that lead from subject to subject; below it what comes next and the way to the time axis. The text saves itself;
 * every step saves first. Opening a photo puts the focus into the text; where the open photo only gets another subject
 * (stacked, taken out, undone), it goes to the half with the text instead, so that Mod + Z takes the change back.
 */
export function PhotoSubjectSheet({ sessionView, shownPhotoSource }: PhotoSubjectSheetProps): ReactNode {
  const openPlace = findPhotoPlace(sessionView, shownPhotoSource.id);
  const photoSubjectId = shownPhotoSource.mainImageId ?? shownPhotoSource.id;
  const wasPhotoOpenBefore = useWasPhotoOpenBefore(shownPhotoSource.id, photoSubjectId);
  if (!openPlace) return null;
  return (
    // A key per subject, so the text stays while one looks through a stack.
    <OpenPhotoSheet
      key={photoSubjectId}
      sessionView={sessionView}
      openPlace={openPlace}
      wasPhotoOpenBefore={wasPhotoOpenBefore}
    />
  );
}

/** The sheet with the photo at its place among the subjects. */
function OpenPhotoSheet(props: { sessionView: SessionView; openPlace: PhotoPlace; wasPhotoOpenBefore: boolean }) {
  const { sessionView, openPlace, wasPhotoOpenBefore } = props;
  const sessionId = sessionView.session.id;
  const { photo, photoSubject } = openPlace;
  const draftHandle = useImageDescriptionDraft(sessionId, photoSubject);
  const steps = usePhotoSubjectSteps(sessionView, openPlace, draftHandle);
  const { previousPhotoSubject } = steps.neighbours;
  const stackChanges = usePhotoStackChanges(sessionView, openPlace, previousPhotoSubject, draftHandle);
  return (
    <div className={styles.photoSubjectSheet}>
      <div className={styles.column}>
        <PhotoSubjectBar
          sessionId={sessionId}
          openPlace={openPlace}
          onShowNextWithoutDescription={steps.showNextWithoutDescription}
        />
        <JumpOriginBar sessionView={sessionView} />
        <PhotoStackSection
          photos={getPhotosOfSubject(sessionView, photoSubject)}
          openPlace={openPlace}
          stackChanges={stackChanges}
          onOpenPhoto={steps.openPhoto}
        />
        <Sheet className={styles.sheet}>
          <PhotoPicture key={photo.id} sessionId={sessionId} photo={photo} />
          <TextFieldGroup
            takesLostFocusOnOpening={wasPhotoOpenBefore}
            label={DESCRIPTION_GROUP_LABEL}
            className={styles.text}
          >
            <ImageDescriptionField
              draftHandle={draftHandle}
              isFocusedOnOpening={!wasPhotoOpenBefore}
              imageSourceId={photoSubject.id}
              hasSavedDescription={hasImageDescription(photoSubject)}
              hint={<DescriptionHint photoCount={openPlace.photoCount} />}
              previousPhotoSubjectOffers={
                previousPhotoSubject && {
                  previousPhotoSubject,
                  onStack: stackChanges.stackWithPreviousPhotoSubject,
                  isStackingBlocked: stackChanges.isBlocked,
                }
              }
            />
            <PhotoSubjectStepButtons
              neighbours={steps.neighbours}
              isBlocked={draftHandle.saveQueue.savingStatus === "failed"}
            />
          </TextFieldGroup>
        </Sheet>
        <PhotoSubjectFooter
          sessionId={sessionId}
          photoSubject={photoSubject}
          nextPhotoSubject={steps.neighbours.nextPhotoSubject}
        />
      </div>
    </div>
  );
}

/**
 * The photos of the open stack as tiles. If the open photo is not the top one, there are also the buttons to put it on
 * top or take it out. Nothing for a single photo.
 */
function PhotoStackSection(props: {
  photos: SourceView[];
  openPlace: PhotoPlace;
  stackChanges: ReturnType<typeof usePhotoStackChanges>;
  onOpenPhoto: (photoId: string) => void;
}) {
  const { openPlace, stackChanges } = props;
  if (openPlace.photoCount === 1) return null;
  return (
    <div className={styles.stack}>
      <PhotoTileStrip photos={props.photos} openPhotoId={openPlace.photo.id} onOpenPhoto={props.onOpenPhoto} />
      {openPlace.photoNumber > 1 && (
        <PhotoStackActions
          isBlocked={stackChanges.isBlocked}
          onPutOnTop={stackChanges.putPhotoOnTop}
          onTakeOut={stackChanges.takePhotoOut}
        />
      )}
    </div>
  );
}

/** What belongs into the field and where the text shows up; for a stack also that it holds for all its photos. */
function DescriptionHint({ photoCount }: { photoCount: number }) {
  return (
    <>
      <Trans comment="Hint below the field “Bildbeschreibung” of a photo in the room “Transkription”">
        Was auf dem Bild zu sehen ist, in deinen Worten. Steht im Einsatztranskript unter dem Foto und wird in der Suche
        gefunden.
      </Trans>
      {photoCount > 1 && (
        <>
          {" "}
          <Trans comment="Hint below the field “Bildbeschreibung”, after the first sentences, for a stack of photos that show the same; the text belongs to all of them">
            Gilt für den ganzen Stapel.
          </Trans>
        </>
      )}
    </>
  );
}
