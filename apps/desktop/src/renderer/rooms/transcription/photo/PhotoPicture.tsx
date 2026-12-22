/** The left half of the photo subject sheet: the whole picture, or the sentence why there is none. */
import { Trans } from "@lingui/react/macro";
import { useState } from "react";
import type { SourceView } from "../../../../shared/api.ts";
import { ScanPagePicture } from "../../../session/index.ts";
import { toCSSVars } from "../../../ui/index.ts";
import { EnlargeablePicture } from "../EnlargeablePicture.tsx";
import { MissingOriginalNote } from "../MissingOriginalNote.tsx";
import styles from "./PhotoPicture.module.css";

/** Only PDF pages are drawn at a resolution; an image file is shown as it is. */
const UNUSED_RESOLUTION_WIDTH_PX = 0;

/**
 * The picture of the open photo, never cut, as large as its half of the sheet allows; a click or “Groß ansehen” shows
 * it large under the magnifier. With the original missing it says so and leads to “Material”; a file the app cannot
 * show says that.
 */
export function PhotoPicture({ sessionId, photo }: { sessionId: string; photo: SourceView }) {
  const [aspectRatio, setAspectRatio] = useState<number | null>(null);
  const { fileName } = photo;
  if (photo.file === "missing")
    return (
      <div>
        <MissingOriginalNote tone="warn" sessionId={sessionId} sourceId={photo.id}>
          <Trans comment="Note in the place of the picture on the photo subject sheet of the room “Transkription” while the photo's original file cannot be found">
            Das Original fehlt. Beschreiben kannst du das Foto trotzdem.
          </Trans>
        </MissingOriginalNote>
      </div>
    );
  if (!photo.previewable)
    return (
      <div className={styles.photoPicture}>
        <p className={styles.noPicture}>
          <Trans comment="In the place of the picture in the sheet of a file whose picture the app cannot show; {fileName}: its file name">
            {fileName} hat kein Bild.
          </Trans>
        </p>
      </div>
    );
  const picture = (
    <ScanPagePicture
      scan={photo}
      scanPageIndex={0}
      resolutionWidthPx={UNUSED_RESOLUTION_WIDTH_PX}
      onMeasured={setAspectRatio}
    />
  );
  return (
    <div
      className={styles.photoPicture}
      style={toCSSVars({ "picture-aspect-ratio": aspectRatio === null ? undefined : String(aspectRatio) })}
    >
      <EnlargeablePicture className={styles.picture} title={`${photo.label} ${fileName}`} largePicture={picture}>
        {picture}
      </EnlargeablePicture>
    </div>
  );
}
