/**
 * The picture of a file in the lightbox (“Groß ansehen”), the same in the rooms “Zeitachse”, “Transkription” and
 * “Material”: a photo, an image scan or a PDF scan, with the further pictures of the same diary page or photo stack to
 * page through.
 */
import { Trans } from "@lingui/react/macro";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent, useState, type KeyboardEvent } from "react";
import type { SessionView, SourceView } from "../../../shared/api/index.ts";
import type { Command } from "../../commands/index.ts";
import { invalidateSessionView } from "../../platform/index.ts";
import {
  Button,
  hasModifierKey,
  LightboxKeyHints,
  LightboxTrouble,
  LineClampedText,
  setTroubleDisplayNameOnHalloween,
  type LightboxKeyHint,
} from "../../ui/index.ts";
import { FileLightbox } from "../FileLightbox.tsx";
import {
  arePagesOfOnePDF,
  getImageDescriptionOfLightboxPictures,
  getLightboxPictureKey,
  getLightboxPictures,
  LIGHTBOX_PICTURE_STEPS,
  type LightboxPicture,
  type LightboxPictureStep,
} from "./lightboxPictures.ts";
import { LightboxScanPage } from "./LightboxScanPage.tsx";
import { PicturePosition, PictureThumbnailPager } from "./PictureThumbnailPager.tsx";
import styles from "./FilePictureLightbox.module.css";

/** Properties of `FilePictureLightbox`. */
export interface FilePictureLightboxProps {
  open: boolean;
  onClose: () => void;
  /** The file whose picture is shown first; `undefined` while none is named (then nothing is shown). */
  source: SourceView | undefined;
  /**
   * Which page of the file is shown first, from 0, where the room has one open (a PDF scan of the diary in the diary
   * transcription sheet); without it the file's first.
   */
  openedScanPageIndex?: number;
  sessionView: SessionView;
  /** Commands of the room whose keys apply while the picture is shown (`LightboxProps.commandsInLightbox`). */
  commandsInLightbox?: readonly Command[];
  /**
   * Leads to where missing originals are looked for (the page “Originaldateien”). With it, a picture whose original
   * is missing offers “Originale suchen…”.
   */
  onSearchOriginals?: () => void;
}

/** A picture that had failed and is being loaded once more. */
interface RetriedPicture {
  /** Which one it is (`getLightboxPictureKey`). */
  pictureKey: string;
  /** Whether its original counted as missing when “Erneut laden” was pressed. */
  wasOriginalMissing: boolean;
}

/** The pictures that could not be shown while none has failed. */
const NO_FAILED_PICTURE_KEYS: ReadonlySet<string> = new Set();

/** How many lines of a picture's description the footer shows at most. */
const DESCRIPTION_MAX_LINE_COUNT = 3;
/** Which picture each arrow key asks for. */
const PICTURE_STEP_BY_KEY: Partial<Record<string, LightboxPictureStep>> = { ArrowLeft: "previous", ArrowRight: "next" };
/** The arrow keys in the line of keys, where there are several pictures. */
const PAGING_KEY_HINTS: readonly LightboxKeyHint[] = [
  {
    keyLabels: ["←", "→"],
    actionText: (
      <Trans comment="In the line of keys below a picture in the lightbox, after the keys ← →: they show the picture before and after">
        Blättern
      </Trans>
    ),
  },
];

setTroubleDisplayNameOnHalloween(PictureTrouble);

/**
 * The lightbox with the picture of a file, under the magnifier (“Lupe”, key L). When the file belongs to a diary page
 * with several images, to a photo stack or is a PDF scan with several pages, the thumbnail pager below it
 * leads to each of them, ‹ and › (or the keys ← →) to the one before and after, and “Bild 2 von 3” or “Scanseite 17
 * von 40 · S. 12” beside the thumbnail pager says where one is (the raw page of the scan and, where known, the notebook's). It
 * opens on the file itself. Left of the thumbnail pager stands what the photo shows in words, if that was written down, the same
 * at every photo of a stack (the description is the stack's); right of it the keys. The footer is as high for a single
 * picture as for a stack, so the picture and the keys stay where they are from file to file. While a picture loads, the
 * stage stays dark and the top line as it is. A picture that cannot be shown says so on the stage, with “Erneut laden”
 * and, when its original is missing, why and “Originale suchen…”; “Lupe” rests meanwhile.
 */
export function FilePictureLightbox(props: FilePictureLightboxProps) {
  const { source, sessionView, onClose } = props;
  // What was chosen and what failed belongs to one opening of one file: however that ends (the person closes, the
  // caller does, another file comes), the next opening begins anew.
  const openedSourceId = props.open ? source?.id : undefined;
  const [chosenPictureIndex, setChosenPictureIndex] = useChosenPictureIndex(openedSourceId);
  const failedPictures = useFailedLightboxPictures(sessionView.session.id, openedSourceId);
  const lightboxPictures = source ? getLightboxPictures(sessionView, source) : [];
  const openedPictureIndex = source ? findOpenedPictureIndex(lightboxPictures, source, props.openedScanPageIndex) : -1;
  const shownPictureIndex = chosenPictureIndex ?? openedPictureIndex;
  const shownPicture = lightboxPictures[shownPictureIndex];
  const shownPictureKey = shownPicture && getLightboxPictureKey(shownPicture);
  const isShownPictureFailed = shownPictureKey !== undefined && failedPictures.keys.has(shownPictureKey);
  const isShownOriginalMissing = shownPicture?.source.file === "missing";
  const showPicture = (pictureIndex: number) => {
    if (lightboxPictures[pictureIndex]) setChosenPictureIndex(pictureIndex);
  };
  const showPictureOnArrowKeyDown = (event: KeyboardEvent) => {
    const step = PICTURE_STEP_BY_KEY[event.key];
    if (step === undefined || hasModifierKey(event)) return;
    event.preventDefault();
    showPicture(shownPictureIndex + LIGHTBOX_PICTURE_STEPS[step]);
  };
  useClosedWithoutPicture(props.open && shownPicture === undefined, onClose);
  return (
    <FileLightbox
      open={props.open && shownPicture !== undefined}
      onClose={onClose}
      source={shownPicture?.source}
      isMagnifiable
      // Also for a picture whose original the project knows to be missing: it fails in a moment, and “Lupe” would
      // flicker on and off while paging through a stack without its originals.
      isMagnifierResting={isShownPictureFailed || isShownOriginalMissing}
      rotationDegrees={shownPicture?.scanPage.rotationDegrees}
      onKeyDown={showPictureOnArrowKeyDown}
      commandsInLightbox={props.commandsInLightbox}
      footer={
        <FilePictureLightboxFooter
          lightboxPictures={lightboxPictures}
          shownPictureIndex={shownPictureIndex}
          arePagesOfOnePDF={arePagesOfOnePDF(lightboxPictures)}
          onShowPicture={showPicture}
        />
      }
    >
      {shownPicture && (
        <PictureOnStage
          key={shownPictureKey}
          lightboxPicture={shownPicture}
          isFailed={isShownPictureFailed}
          retriedPicture={failedPictures.retried?.pictureKey === shownPictureKey ? failedPictures.retried : null}
          onFailed={() => failedPictures.markFailed(shownPictureKey!)}
          onRetry={() => failedPictures.retry(shownPictureKey!, isShownOriginalMissing)}
          onShown={() => failedPictures.markShown(shownPictureKey!, isShownOriginalMissing)}
          onSearchOriginals={props.onSearchOriginals}
        />
      )}
    </FileLightbox>
  );
}

/**
 * What stands on the stage: the picture, or in its place that it cannot be shown (`PictureTrouble`). Loaded once more,
 * the picture waits unseen behind the sentence until it is there, so a try that fails changes nothing to the eye.
 */
function PictureOnStage(props: {
  lightboxPicture: LightboxPicture;
  isFailed: boolean;
  /** Set while this picture, which had failed, is being loaded once more. */
  retriedPicture: RetriedPicture | null;
  onFailed: () => void;
  onRetry: () => void;
  onShown: () => void;
  onSearchOriginals: (() => void) | undefined;
}) {
  const { source, scanPage } = props.lightboxPicture;
  const { retriedPicture } = props;
  // One element per place, so the picture that was loaded behind the sentence is the one that then stands there.
  return (
    <>
      {props.isFailed && (
        <PictureTrouble
          source={source}
          // While it is loaded once more, the sentence stays word for word, whatever the project finds meanwhile.
          isOriginalMissing={retriedPicture?.wasOriginalMissing ?? source.file === "missing"}
          isRetrying={retriedPicture !== null}
          onRetry={props.onRetry}
          onSearchOriginals={props.onSearchOriginals}
        />
      )}
      {(!props.isFailed || retriedPicture !== null) && (
        <LightboxScanPage
          scan={source}
          scanPage={scanPage}
          onFailureChange={(isFailed) => isFailed && props.onFailed()}
          onShown={props.onShown}
        />
      )}
    </>
  );
}

/**
 * The footer of the lightbox, below the picture: left what the photo shows in words, in the middle the thumbnail
 * pager, right which picture is shown and the keys. A single picture has neither thumbnail pager nor count, and keeps
 * the footer's height.
 */
function FilePictureLightboxFooter(props: {
  lightboxPictures: readonly LightboxPicture[];
  shownPictureIndex: number;
  arePagesOfOnePDF: boolean;
  onShowPicture: (pictureIndex: number) => void;
}) {
  const { lightboxPictures, shownPictureIndex } = props;
  const hasSeveralPictures = lightboxPictures.length > 1;
  return (
    <div className={styles.filePictureLightbox}>
      <PictureDescription imageDescription={getImageDescriptionOfLightboxPictures(lightboxPictures)} />
      {hasSeveralPictures && <PictureThumbnailPager {...props} />}
      <div className={styles.footerEnd}>
        {hasSeveralPictures && (
          <PicturePosition
            pictureNumber={shownPictureIndex + 1}
            pictureCount={lightboxPictures.length}
            arePagesOfOnePDF={props.arePagesOfOnePDF}
            diaryPageLabel={lightboxPictures[shownPictureIndex]?.scanPage.diaryPageLabel ?? null}
          />
        )}
        <LightboxKeyHints keyHints={hasSeveralPictures ? PAGING_KEY_HINTS : undefined} />
      </div>
    </div>
  );
}

/**
 * What a photo or a stack of photos shows, in words (“Beschreibung”), left of the thumbnail pager: at most three lines, the rest
 * is cut. Nothing for a picture without a description; its column stays, so the thumbnail pager stays in the middle.
 */
function PictureDescription({ imageDescription }: { imageDescription: string }) {
  if (imageDescription === "") return null;
  return (
    <LineClampedText isParagraph maxLineCount={DESCRIPTION_MAX_LINE_COUNT} className={styles.description}>
      <small className={styles.descriptionLabel}>
        <Trans comment="Small label above the description of a photo, below the photo in the lightbox">
          Beschreibung
        </Trans>
      </small>
      {imageDescription}
    </LineClampedText>
  );
}

/**
 * On the stage in the place of a picture that cannot be shown: the sentence that names it, “Erneut laden”, and for a
 * file whose original is not at its place (the project's check says so) the reason and “Originale suchen…”.
 */
function PictureTrouble(props: {
  source: Pick<SourceView, "fileName" | "isPDF">;
  isOriginalMissing: boolean;
  isRetrying: boolean;
  onRetry: () => void;
  onSearchOriginals: (() => void) | undefined;
}) {
  const { fileName, isPDF } = props.source;
  const { isOriginalMissing } = props;
  return (
    <LightboxTrouble
      isRetrying={props.isRetrying}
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
              <Trans comment="Button in the place of a picture in the lightbox whose original file is missing: leads to the page “Originaldateien”, where missing originals are looked for">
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
        <Trans comment="Below the sentence that a picture in the lightbox cannot be shown, when its original file is not at its place">
          Feldspur findet das Original nicht. Im Projekt ist nichts verloren; oft ist nur die Festplatte nicht
          angeschlossen.
        </Trans>
      ) : undefined}
    </LightboxTrouble>
  );
}

/**
 * Which of the lightbox pictures could not be shown, by their keys, while the lightbox is open: a picture that failed is
 * not loaded again by paging back to it (the stage would flicker), only by “Erneut laden”; it counts as failed until
 * that has shown it. A failure makes the project look at its originals again (`invalidateSessionView`): whether they
 * are at their place is known from when the session was last read, and a folder renamed since then shows only now. With
 * the fresh state the stage says why, and offers “Originale suchen…”.
 *
 * @param openedSourceId The file the lightbox is open for, `undefined` while it is closed: when it changes, nothing
 *   counts as failed any more.
 */
function useFailedLightboxPictures(sessionId: string, openedSourceId: string | undefined) {
  const queryClient = useQueryClient();
  const [failedPictureKeys, setFailedPictureKeys] = useState(NO_FAILED_PICTURE_KEYS);
  const [retriedPicture, setRetriedPicture] = useState<RetriedPicture | null>(null);
  const [stateSourceId, setStateSourceId] = useState(openedSourceId);
  if (stateSourceId !== openedSourceId) {
    setStateSourceId(openedSourceId);
    setFailedPictureKeys(NO_FAILED_PICTURE_KEYS);
    setRetriedPicture(null);
  }
  const refreshOriginalStates = () => invalidateSessionView(queryClient, sessionId);
  return {
    keys: failedPictureKeys,
    retried: retriedPicture,
    markFailed: (pictureKey: string) => {
      setFailedPictureKeys((failedBefore) => new Set(failedBefore).add(pictureKey));
      setRetriedPicture(null);
      refreshOriginalStates();
    },
    /** The picture is there, perhaps after it had failed; an original taken for missing is looked for again. */
    markShown: (pictureKey: string, wasOriginalMissing: boolean) => {
      if (failedPictureKeys.has(pictureKey)) {
        setFailedPictureKeys(new Set([...failedPictureKeys].filter((failedKey) => failedKey !== pictureKey)));
        setRetriedPicture(null);
      }
      if (wasOriginalMissing) refreshOriginalStates();
    },
    /** Tries the picture once more, with the project's state of the originals read anew. */
    retry: (pictureKey: string, wasOriginalMissing: boolean) => {
      setRetriedPicture({ pictureKey, wasOriginalMissing });
      refreshOriginalStates();
    },
  };
}

/**
 * Which picture was chosen in the thumbnail pager, as state with its setter; `null` until one is chosen: the lightbox then shows
 * the file it was opened for.
 *
 * @param openedSourceId The file the lightbox is open for, `undefined` while it is closed: when it changes, the choice
 *   is forgotten.
 */
function useChosenPictureIndex(openedSourceId: string | undefined) {
  const [chosenPictureIndex, setChosenPictureIndex] = useState<number | null>(null);
  const [stateSourceId, setStateSourceId] = useState(openedSourceId);
  if (stateSourceId !== openedSourceId) {
    setStateSourceId(openedSourceId);
    setChosenPictureIndex(null);
  }
  return [chosenPictureIndex, setChosenPictureIndex] as const;
}

/**
 * Tells the caller that the lightbox is closed when the file it holds open has no picture to show (any more), such
 * as after its import was undone: the lightbox is closed then, and the caller would otherwise go on taking it for open.
 */
function useClosedWithoutPicture(isOpenWithoutPicture: boolean, onClose: () => void): void {
  const reportClosed = useEffectEvent(onClose);
  // Syncs the caller's `open`, which lives outside this component, with the lightbox that cannot be shown.
  useEffect(() => {
    if (isOpenWithoutPicture) reportClosed();
  }, [isOpenWithoutPicture]);
}

/**
 * At which of the pictures the lightbox opens: the page asked for of the file, else the file's first.
 *
 * @returns -1 when the file is not among the pictures.
 */
function findOpenedPictureIndex(
  lightboxPictures: readonly LightboxPicture[],
  source: SourceView,
  openedScanPageIndex: number | undefined,
): number {
  const openedPageIndex = lightboxPictures.findIndex(
    (lightboxPicture) =>
      lightboxPicture.source.id === source.id && lightboxPicture.scanPage.scanPageIndex === openedScanPageIndex,
  );
  if (openedPageIndex !== -1) return openedPageIndex;
  return lightboxPictures.findIndex((lightboxPicture) => lightboxPicture.source.id === source.id);
}
