/**
 * The picture of a file shown large (“Groß ansehen”), the same in the rooms “Zeitachse” and “Material”: a photo, an
 * image scan or a PDF scan, with the further pictures of the same diary page or photo stack to page through.
 */
import { Trans } from "@lingui/react/macro";
import { useState, type KeyboardEvent } from "react";
import type { SessionView, SourceView } from "../../../shared/api.ts";
import { Lightbox } from "../../ui/index.ts";
import { getLargePictures } from "./largePictures.ts";
import { LargeScanPage } from "./LargeScanPage.tsx";
import { PicturePager } from "./PicturePager.tsx";

/** Properties of `FilePictureLightbox`. */
export interface FilePictureLightboxProps {
  open: boolean;
  onClose: () => void;
  /** The file whose picture is shown first; `undefined` while none is named (then nothing is shown). */
  source: SourceView | undefined;
  sessionView: SessionView;
}

/** How far each arrow key pages. */
const PICTURE_STEP_BY_KEY: Partial<Record<string, number>> = { ArrowLeft: -1, ArrowRight: 1 };

/**
 * The lightbox with the picture of a file, under the magnifier (“Lupe”, key L). When the file belongs to a diary page
 * with several images, to a photo stack or is a PDF scan with several pages, ‹ and › in the heading (or the keys ← →)
 * page through them, and “Bild 2 von 3” between them says where one is. It opens on the file itself.
 */
export function FilePictureLightbox(props: FilePictureLightboxProps) {
  const { source, sessionView, onClose } = props;
  // Which picture was paged to; `null` until then: the file it was opened for.
  const [pagedToIndex, setPagedToIndex] = useState<number | null>(null);
  const largePictures = source ? getLargePictures(sessionView, source) : [];
  const openedIndex = largePictures.findIndex((largePicture) => largePicture.source.id === source?.id);
  const shownIndex = pagedToIndex ?? openedIndex;
  const shownPicture = largePictures[shownIndex];
  const pageBy = (step: number) => {
    if (largePictures[shownIndex + step]) setPagedToIndex(shownIndex + step);
  };
  const pageByArrowKey = (event: KeyboardEvent) => {
    const step = PICTURE_STEP_BY_KEY[event.key];
    if (step === undefined || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    pageBy(step);
  };
  return (
    <Lightbox
      open={props.open && shownPicture !== undefined}
      onClose={() => {
        setPagedToIndex(null);
        onClose();
      }}
      isMagnifiable
      rotationDegrees={shownPicture?.scanPage.rotationDegrees}
      title={shownPicture && <PictureTitle source={shownPicture.source} />}
      controls={
        largePictures.length > 1 && (
          <PicturePager pictureIndex={shownIndex} pictureCount={largePictures.length} onPageBy={pageBy} />
        )
      }
      onKeyDown={pageByArrowKey}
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

/** The heading: the file's short label and its name. */
function PictureTitle({ source }: { source: SourceView }) {
  const { label: fileLabel, fileName } = source;
  return (
    <Trans comment="Heading of a file's picture shown large: its short label like V-02 and its file name">
      {fileLabel} · {fileName}
    </Trans>
  );
}
