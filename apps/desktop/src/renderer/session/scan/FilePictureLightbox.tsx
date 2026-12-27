/**
 * The picture of a file shown large (“Groß ansehen”), the same in the rooms “Zeitachse” and “Material”: a photo, an
 * image scan or a PDF scan, with the further pictures of the same diary page or photo stack to page through.
 */
import { useState, type KeyboardEvent } from "react";
import type { SessionView, SourceView } from "../../../shared/api.ts";
import type { Command } from "../../commands/index.ts";
import { hasModifierKey, Lightbox } from "../../ui/index.ts";
import { LightboxFileTitle } from "../LightboxFileTitle.tsx";
import { getLargePictures, LARGE_PICTURE_STEPS, type LargePictureStep } from "./largePictures.ts";
import { LargeScanPage } from "./LargeScanPage.tsx";
import { PicturePager } from "./PicturePager.tsx";

/** Properties of `FilePictureLightbox`. */
export interface FilePictureLightboxProps {
  open: boolean;
  onClose: () => void;
  /** The file whose picture is shown first; `undefined` while none is named (then nothing is shown). */
  source: SourceView | undefined;
  sessionView: SessionView;
  /** Commands of the room whose keys apply while the picture is shown (`LightboxProps.commandsInLightbox`). */
  commandsInLightbox?: readonly Command[];
}

/** Which picture each arrow key asks for. */
const PICTURE_STEP_BY_KEY: Partial<Record<string, LargePictureStep>> = { ArrowLeft: "previous", ArrowRight: "next" };

/**
 * The lightbox with the picture of a file, under the magnifier (“Lupe”, key L). When the file belongs to a diary page
 * with several images, to a photo stack or is a PDF scan with several pages, ‹ and › in the heading (or the keys ← →)
 * page through them, and “Bild 2 von 3” between them says where one is. It opens on the file itself.
 */
export function FilePictureLightbox(props: FilePictureLightboxProps) {
  const { source, sessionView, onClose } = props;
  // Which picture was chosen with ‹ ›; `null` until then: the file it was opened for.
  const [chosenPictureIndex, setChosenPictureIndex] = useState<number | null>(null);
  const largePictures = source ? getLargePictures(sessionView, source) : [];
  const openedPictureIndex = largePictures.findIndex((largePicture) => largePicture.source.id === source?.id);
  const shownPictureIndex = chosenPictureIndex ?? openedPictureIndex;
  const shownPicture = largePictures[shownPictureIndex];
  const showNeighbouringPicture = (step: LargePictureStep) => {
    const neighbouringPictureIndex = shownPictureIndex + LARGE_PICTURE_STEPS[step];
    if (largePictures[neighbouringPictureIndex]) setChosenPictureIndex(neighbouringPictureIndex);
  };
  const showPictureOnArrowKeyDown = (event: KeyboardEvent) => {
    const step = PICTURE_STEP_BY_KEY[event.key];
    if (step === undefined || hasModifierKey(event)) return;
    event.preventDefault();
    showNeighbouringPicture(step);
  };
  return (
    <Lightbox
      open={props.open && shownPicture !== undefined}
      onClose={() => {
        setChosenPictureIndex(null);
        onClose();
      }}
      isMagnifiable
      rotationDegrees={shownPicture?.scanPage.rotationDegrees}
      title={shownPicture && <LightboxFileTitle source={shownPicture.source} />}
      controls={
        largePictures.length > 1 && (
          <PicturePager
            pictureIndex={shownPictureIndex}
            pictureCount={largePictures.length}
            onShowPicture={showNeighbouringPicture}
          />
        )
      }
      onKeyDown={showPictureOnArrowKeyDown}
      commandsInLightbox={props.commandsInLightbox}
    >
      {shownPicture && (
        <LargeScanPage
          key={`${shownPicture.source.id}#${shownPicture.scanPage.scanPageIndex}`}
          scan={shownPicture.source}
          scanPage={shownPicture.scanPage}
        />
      )}
    </Lightbox>
  );
}
