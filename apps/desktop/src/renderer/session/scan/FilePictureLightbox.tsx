/**
 * The picture of a file shown large (“Groß ansehen”), the same in the rooms “Zeitachse” and “Material”: a photo, an
 * image scan or a PDF scan, with the further pictures of the same diary page or photo stack to page through.
 */
import { Trans } from "@lingui/react/macro";
import { useState, type KeyboardEvent } from "react";
import type { SessionView, SourceView } from "../../../shared/api.ts";
import type { Command } from "../../commands/index.ts";
import { Button, hasModifierKey, LightboxKeyHints, LightboxTrouble, type LightboxKeyHint } from "../../ui/index.ts";
import { FileLightbox } from "../FileLightbox.tsx";
import {
  arePagesOfOnePDF,
  getImageDescriptionOfLargePictures,
  getLargePictures,
  LARGE_PICTURE_STEPS,
  type LargePicture,
  type LargePictureStep,
} from "./largePictures.ts";
import { LargeScanPage } from "./LargeScanPage.tsx";
import { PicturePosition, PictureStrip } from "./PictureStrip.tsx";
import styles from "./FilePictureLightbox.module.css";

/** Properties of `FilePictureLightbox`. */
export interface FilePictureLightboxProps {
  open: boolean;
  onClose: () => void;
  /** The file whose picture is shown first; `undefined` while none is named (then nothing is shown). */
  source: SourceView | undefined;
  sessionView: SessionView;
  /** Commands of the room whose keys apply while the picture is shown (`LightboxProps.commandsInLightbox`). */
  commandsInLightbox?: readonly Command[];
  /**
   * Leads to where missing originals are looked for (the page “Originaldateien”). With it, a picture whose original
   * is missing offers “Originale suchen…”.
   */
  onSearchOriginals?: () => void;
}

/** Which picture each arrow key asks for. */
const PICTURE_STEP_BY_KEY: Partial<Record<string, LargePictureStep>> = { ArrowLeft: "previous", ArrowRight: "next" };
/** The arrow keys in the line of keys, where there are several pictures. */
const PAGING_KEY_HINTS: readonly LightboxKeyHint[] = [
  {
    keyLabels: ["←", "→"],
    action: (
      <Trans comment="In the line of keys below a picture shown large, after the keys ← →: they show the picture before and after">
        Blättern
      </Trans>
    ),
  },
];

/**
 * The lightbox with the picture of a file, under the magnifier (“Lupe”, key L). When the file belongs to a diary page
 * with several images, to a photo stack or is a PDF scan with several pages, the strip of small pictures below it
 * leads to each of them, ‹ and › (or the keys ← →) to the one before and after, and “Bild 2 von 3” or “Scanseite 17
 * von 40 · S. 12” beside the strip says where one is (the raw page of the scan and, where known, the notebook's). It opens on the file itself. Left of the strip stands what the photo shows in
 * words, if that was written down, the same at every photo of a stack (the description is the stack's); right of it the keys. The footer is as high for a single picture as for a stack, so
 * the picture and the keys stay where they are from file to file. A picture that cannot be shown says so on the stage,
 * with “Erneut laden” and, when its original is missing, why and “Originale suchen…”.
 */
export function FilePictureLightbox(props: FilePictureLightboxProps) {
  const { source, sessionView, onClose } = props;
  // Which picture was chosen in the strip; `null` until then: the file it was opened for.
  const [chosenPictureIndex, setChosenPictureIndex] = useState<number | null>(null);
  // The picture that could not be shown, by its key; `null` while the shown one can or is tried once more.
  const [failedPictureKey, setFailedPictureKey] = useState<string | null>(null);
  const largePictures = source ? getLargePictures(sessionView, source) : [];
  const openedPictureIndex = largePictures.findIndex((largePicture) => largePicture.source.id === source?.id);
  const shownPictureIndex = chosenPictureIndex ?? openedPictureIndex;
  const shownPicture = largePictures[shownPictureIndex];
  const shownPictureKey = shownPicture && getLargePictureKey(shownPicture);
  const isShownPictureFailed = shownPictureKey !== undefined && failedPictureKey === shownPictureKey;
  const countsPages = arePagesOfOnePDF(largePictures);
  const showPicture = (pictureIndex: number) => {
    if (largePictures[pictureIndex]) setChosenPictureIndex(pictureIndex);
  };
  const showPictureOnArrowKeyDown = (event: KeyboardEvent) => {
    const step = PICTURE_STEP_BY_KEY[event.key];
    if (step === undefined || hasModifierKey(event)) return;
    event.preventDefault();
    showPicture(shownPictureIndex + LARGE_PICTURE_STEPS[step]);
  };
  return (
    <FileLightbox
      open={props.open && shownPicture !== undefined}
      onClose={() => {
        setChosenPictureIndex(null);
        setFailedPictureKey(null);
        onClose();
      }}
      source={shownPicture?.source}
      isMagnifiable={!isShownPictureFailed}
      rotationDegrees={shownPicture?.scanPage.rotationDegrees}
      onKeyDown={showPictureOnArrowKeyDown}
      commandsInLightbox={props.commandsInLightbox}
      footer={
        <PictureFooter
          largePictures={largePictures}
          shownPictureIndex={shownPictureIndex}
          arePagesOfOnePDF={countsPages}
          onShowPicture={showPicture}
        />
      }
    >
      {shownPicture && isShownPictureFailed && (
        <PictureTrouble
          source={shownPicture.source}
          onRetry={() => setFailedPictureKey(null)}
          onSearchOriginals={props.onSearchOriginals}
        />
      )}
      {shownPicture && !isShownPictureFailed && (
        <LargeScanPage
          key={shownPictureKey}
          scan={shownPicture.source}
          scanPage={shownPicture.scanPage}
          onFailureChange={(isFailed) => setFailedPictureKey(isFailed && shownPictureKey ? shownPictureKey : null)}
        />
      )}
    </FileLightbox>
  );
}

/**
 * The footer below the picture: left what the photo shows in words, in the middle the strip of small pictures, right
 * which picture is shown and the keys. A single picture has neither strip nor count, and keeps the footer's height.
 */
function PictureFooter(props: {
  largePictures: readonly LargePicture[];
  shownPictureIndex: number;
  arePagesOfOnePDF: boolean;
  onShowPicture: (pictureIndex: number) => void;
}) {
  const { largePictures, shownPictureIndex } = props;
  const hasSeveralPictures = largePictures.length > 1;
  return (
    <div className={styles.filePictureLightbox}>
      <PictureDescription imageDescription={getImageDescriptionOfLargePictures(largePictures)} />
      {hasSeveralPictures ? <PictureStrip {...props} /> : <span />}
      <div className={styles.footerEnd}>
        {hasSeveralPictures && (
          <PicturePosition
            pictureNumber={shownPictureIndex + 1}
            pictureCount={largePictures.length}
            arePagesOfOnePDF={props.arePagesOfOnePDF}
            diaryPageLabel={largePictures[shownPictureIndex]?.scanPage.diaryPageLabel ?? null}
          />
        )}
        <LightboxKeyHints keyHints={hasSeveralPictures ? PAGING_KEY_HINTS : undefined} />
      </div>
    </div>
  );
}

/**
 * What a photo or a stack of photos shows, in words (“Beschreibung”), left of the strip: at most three lines, the rest
 * is cut. Empty for a picture without a description; it keeps its place, so the strip stays in the middle.
 */
function PictureDescription({ imageDescription }: { imageDescription: string }) {
  if (imageDescription === "") return <span />;
  return (
    <p className={styles.description}>
      <small className={styles.descriptionLabel}>
        <Trans comment="Small label above the description of a photo, below the photo shown large">Beschreibung</Trans>
      </small>
      {imageDescription}
    </p>
  );
}

/**
 * On the stage in the place of a picture that cannot be shown: the sentence that names it, “Erneut laden”, and for a
 * file whose original is not at its place (the project's check says so) the reason and “Originale suchen…”.
 */
function PictureTrouble(props: {
  source: Pick<SourceView, "fileName" | "isPDF" | "file">;
  onRetry: () => void;
  onSearchOriginals: (() => void) | undefined;
}) {
  const { fileName, isPDF, file: fileState } = props.source;
  const isOriginalMissing = fileState === "missing";
  return (
    <LightboxTrouble
      heading={
        isPDF ? (
          <Trans>Diese PDF-Seite lässt sich nicht anzeigen.</Trans>
        ) : (
          <Trans comment="In the place of a picture (scan or photo) that could not be loaded; {fileName}: its file name">
            {fileName} lässt sich nicht anzeigen.
          </Trans>
        )
      }
      actions={
        <>
          {isOriginalMissing && props.onSearchOriginals && (
            <Button onClick={props.onSearchOriginals}>
              <Trans comment="Button in the place of a picture shown large whose original file is missing: leads to the page “Originaldateien”, where missing originals are looked for">
                Originale suchen…
              </Trans>
            </Button>
          )}
          <Button onClick={props.onRetry}>
            <Trans comment="Button at the sentence that a picture or a page of a PDF cannot be shown: loads it once more">
              Erneut laden
            </Trans>
          </Button>
        </>
      }
    >
      {isOriginalMissing ? (
        <Trans comment="Below the sentence that a picture shown large cannot be shown, when its original file is not at its place">
          Feldspur findet das Original nicht. Im Projekt ist nichts verloren; oft ist nur die Festplatte nicht
          angeschlossen.
        </Trans>
      ) : undefined}
    </LightboxTrouble>
  );
}

/** What tells one large picture from every other: its file and its page. */
function getLargePictureKey(largePicture: LargePicture): string {
  return `${largePicture.source.id}#${largePicture.scanPage.scanPageIndex}`;
}
