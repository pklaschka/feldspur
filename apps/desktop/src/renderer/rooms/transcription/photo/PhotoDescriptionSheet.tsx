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
import { getPhotoImagePlaces, getPhotoImages, hasImageDescription } from "./photoDescriptionOrder.ts";
import type { PhotoImagePlace } from "./photoDescriptionOrder.ts";
import { useImageDescriptionDraft } from "./useImageDescriptionDraft.ts";
import { usePhotoDescriptionSteps } from "./usePhotoDescriptionSteps.ts";
import styles from "./PhotoDescriptionSheet.module.css";

/** Properties of `PhotoDescriptionSheet`. */
export interface PhotoDescriptionSheetProps {
  sessionView: SessionView;
  /** The image shown: a photo of the list, or one of its further images. */
  shownImageSource: SourceView;
}

/**
 * The photo sheet over the whole width right of the list. Above it the bar (when the photo was taken, “Foto 3 von 14”)
 * and, for a photo of several images, a tile per image; on the sheet the whole picture on the left, on the right
 * “Bildbeschreibung” and the buttons that lead from photo to photo; below it what comes next and the way to the time
 * axis. The text saves itself; every step saves first. The room gives the sheet a `key` per image.
 */
export function PhotoDescriptionSheet({ sessionView, shownImageSource }: PhotoDescriptionSheetProps): ReactNode {
  const openPlace = getPhotoImagePlaces(sessionView).find((place) => place.image.id === shownImageSource.id);
  return openPlace && <OpenPhotoSheet sessionView={sessionView} openPlace={openPlace} />;
}

/** The sheet with the image at its place among the photos. */
function OpenPhotoSheet({ sessionView, openPlace }: { sessionView: SessionView; openPlace: PhotoImagePlace }) {
  const sessionId = sessionView.session.id;
  const { image, photo } = openPlace;
  const draftHandle = useImageDescriptionDraft(sessionId, image);
  const steps = usePhotoDescriptionSteps(sessionView, openPlace, draftHandle);
  return (
    <div className={styles.photoDescriptionSheet}>
      <div className={styles.column}>
        <PhotoDescriptionBar openPlace={openPlace} onShowNextWithoutDescription={steps.showNextWithoutDescription} />
        <JumpOriginBar sessionView={sessionView} />
        {openPlace.imageCount > 1 && (
          <PhotoImageTileStrip
            images={getPhotoImages(sessionView, photo)}
            openImageId={image.id}
            onOpenImage={steps.openImage}
          />
        )}
        <Sheet className={styles.sheet}>
          <PhotoPicture sessionId={sessionId} image={image} />
          <div className={styles.text}>
            <ImageDescriptionField
              draftHandle={draftHandle}
              isFocusedOnOpening
              previousImage={steps.neighbors.previousPlace?.image ?? null}
              hasSavedDescription={hasImageDescription(image)}
              hint={
                <Trans comment="Hint below the field “Bildbeschreibung” of a photo in the room “Transkription”">
                  Was auf dem Bild zu sehen ist, in deinen Worten. Steht im Einsatztranskript unter dem Foto und wird in
                  der Suche gefunden.
                </Trans>
              }
            />
            <PhotoDescriptionStepButtons
              openPlace={openPlace}
              neighbors={steps.neighbors}
              isBlocked={draftHandle.saving.status === "failed"}
            />
          </div>
        </Sheet>
        <PhotoDescriptionFooter sessionId={sessionId} photo={photo} nextPlace={steps.neighbors.nextPlace} />
      </div>
    </div>
  );
}
