/** The photo subject before the open one in small: what the offers below the field “Bildbeschreibung” are about. */
import { Trans } from "@lingui/react/macro";
import type { SourceView } from "../../../../../shared/api/index.ts";
import { toHourMinutePlainTimeString } from "../../../../model/index.ts";
import { ScanPagePicture } from "../../../../session/index.ts";
import { UnfoldableText } from "../../../../ui/index.ts";
import { EnlargeablePicture } from "../../EnlargeablePicture.tsx";
import { hasImageDescription } from "../../model/index.ts";
import styles from "./PreviousPhotoSubjectPreview.module.css";

/** As high as the small picture beside it, together with the line above. */
const MAX_DESCRIPTION_LINE_COUNT = 3;

/**
 * The small picture, which opens in the lightbox (key F stays with the open photo), the short label with the time, and
 * the description, which is cut after three lines and unfolds.
 * Without a picture to show (the original is missing, or the app cannot show the file) the words take its place.
 */
export function PreviousPhotoSubjectPreview({ previousPhotoSubject }: { previousPhotoSubject: SourceView }) {
  const { label, startPlainDateTimeMs, imageDescription } = previousPhotoSubject;
  const hasPicture = previousPhotoSubject.file !== "missing" && previousPhotoSubject.previewable;
  return (
    <div className={styles.previousPhotoSubjectPreview}>
      {hasPicture && (
        <EnlargeablePicture
          className={styles.picture}
          lightboxPicture={{ sourceId: previousPhotoSubject.id, scanPageIndex: 0 }}
          hasKeyboardShortcut={false}
        >
          <ScanPagePicture scan={previousPhotoSubject} scanPageIndex={0} onFailureShow="nothing" />
        </EnlargeablePicture>
      )}
      <div className={styles.words}>
        <p className={styles.subjectLine}>
          <Trans comment="Above the offers below the field “Bildbeschreibung” of a photo, beside a small picture: which photo they are about, the subject (= “Motiv”) before the open one; {label}: its short label, like F-002">
            Motiv davor: <strong className={styles.label}>{label}</strong>
          </Trans>
          {startPlainDateTimeMs !== null && <time>{toHourMinutePlainTimeString(startPlainDateTimeMs)}</time>}
        </p>
        {hasImageDescription(previousPhotoSubject) ? (
          <UnfoldableText maxLineCount={MAX_DESCRIPTION_LINE_COUNT} text={imageDescription} />
        ) : (
          <p className={styles.noDescription}>
            <Trans comment="In the place of the description of the photo subject before the open one, which has none">
              Noch ohne Beschreibung
            </Trans>
          </p>
        )}
      </div>
    </div>
  );
}
