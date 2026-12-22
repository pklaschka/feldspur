/**
 * The sheet for describing a photo in words in the room “Transkription”. The design shows no screen for it; it is the
 * diary transcription sheet with fewer parts. Describing is optional: nothing here waits or counts as open.
 */
import { Trans } from "@lingui/react/macro";
import type { ReactNode } from "react";
import type { SessionView, SourceView } from "../../../../shared/api.ts";
import { Sheet } from "../../../ui/index.ts";
import { JumpOriginBar } from "../JumpOriginBar.tsx";
import { ImageDescriptionField } from "./ImageDescriptionField.tsx";
import { PhotoDescriptionBar } from "./PhotoDescriptionBar.tsx";
import { PhotoDescriptionFooter } from "./PhotoDescriptionFooter.tsx";
import { PhotoDescriptionStepButtons } from "./PhotoDescriptionStepButtons.tsx";
import { PhotoImageTileStrip } from "./PhotoImageTileStrip.tsx";
import { PhotoPicture } from "./PhotoPicture.tsx";
import { PhotoStackImageActions } from "./PhotoStackImageActions.tsx";
import { findPhotoImagePlace, getPhotoImages, hasImageDescription } from "./photoDescriptionOrder.ts";
import type { PhotoImagePlace } from "./photoDescriptionOrder.ts";
import { useImageDescriptionDraft } from "./useImageDescriptionDraft.ts";
import { usePhotoDescriptionSteps } from "./usePhotoDescriptionSteps.ts";
import { usePhotoStackChanges } from "./usePhotoStackChanges.ts";
import styles from "./PhotoDescriptionSheet.module.css";

/** Properties of `PhotoDescriptionSheet`. */
export interface PhotoDescriptionSheetProps {
  sessionView: SessionView;
  /** The image shown: a photo of the list, or one of its further images. */
  shownImageSource: SourceView;
}

/**
 * The photo sheet over the whole width right of the list. Above it the bar (when the photo was taken, “Foto 3 von 14”)
 * and, for a stack of photos that show the same, a tile per image with what can be done with the one shown; on the
 * sheet the whole picture on the left, on the right “Bildbeschreibung”, one for the whole stack, and the buttons that
 * lead from photo to photo; below it what comes next and the way to the time axis. The text saves itself; every step
 * saves first. The room gives the sheet a `key` per photo, so the text stays while one looks through a stack.
 */
export function PhotoDescriptionSheet({ sessionView, shownImageSource }: PhotoDescriptionSheetProps): ReactNode {
  const openPlace = findPhotoImagePlace(sessionView, shownImageSource.id);
  return openPlace && <OpenPhotoSheet sessionView={sessionView} openPlace={openPlace} />;
}

/** The sheet with the image at its place among the photos. */
function OpenPhotoSheet({ sessionView, openPlace }: { sessionView: SessionView; openPlace: PhotoImagePlace }) {
  const sessionId = sessionView.session.id;
  const { image, photo } = openPlace;
  const draftHandle = useImageDescriptionDraft(sessionId, photo);
  const steps = usePhotoDescriptionSteps(sessionView, openPlace, draftHandle);
  const { previousPhoto } = steps.neighbors;
  const stackChanges = usePhotoStackChanges(sessionView, openPlace, previousPhoto, draftHandle);
  return (
    <div className={styles.photoDescriptionSheet}>
      <div className={styles.column}>
        <PhotoDescriptionBar openPlace={openPlace} onShowNextWithoutDescription={steps.showNextWithoutDescription} />
        <JumpOriginBar sessionView={sessionView} />
        {openPlace.imageCount > 1 && (
          <div className={styles.stack}>
            <PhotoImageTileStrip
              images={getPhotoImages(sessionView, photo)}
              openImageId={image.id}
              onOpenImage={steps.openImage}
            />
            {openPlace.imageNumber > 1 && (
              <PhotoStackImageActions
                isBlocked={stackChanges.isBlocked}
                onPutOnTop={stackChanges.putImageOnTop}
                onTakeOut={stackChanges.takeImageOut}
              />
            )}
          </div>
        )}
        <Sheet className={styles.sheet}>
          <PhotoPicture key={image.id} sessionId={sessionId} image={image} />
          <div className={styles.text}>
            <ImageDescriptionField
              draftHandle={draftHandle}
              isFocusedOnOpening
              hasSavedDescription={hasImageDescription(photo)}
              hint={<DescriptionHint imageCount={openPlace.imageCount} />}
              previousPhotoOffers={
                previousPhoto && {
                  previousPhoto,
                  onStack: stackChanges.stackWithPreviousPhoto,
                  isStackingBlocked: stackChanges.isBlocked,
                }
              }
            />
            <PhotoDescriptionStepButtons
              neighbors={steps.neighbors}
              isBlocked={draftHandle.saving.status === "failed"}
            />
          </div>
        </Sheet>
        <PhotoDescriptionFooter sessionId={sessionId} photo={photo} nextPhoto={steps.neighbors.nextPhoto} />
      </div>
    </div>
  );
}

/** What belongs into the field and where the text shows up; for a stack also that it holds for all its images. */
function DescriptionHint({ imageCount }: { imageCount: number }) {
  return (
    <>
      <Trans comment="Hint below the field “Bildbeschreibung” of a photo in the room “Transkription”">
        Was auf dem Bild zu sehen ist, in deinen Worten. Steht im Einsatztranskript unter dem Foto und wird in der Suche
        gefunden.
      </Trans>
      {imageCount > 1 && (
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
