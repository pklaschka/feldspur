/** The bar above the photo sheet: when the photo was taken, which one it is, and the way to the next without a text. */
import { Trans, useLingui } from "@lingui/react/macro";
import { toHourMinutePlainTimeString } from "../../../session/index.ts";
import { LinkButton } from "../../../ui/index.ts";
import { SheetBar } from "../diary/SheetBar.tsx";
import type { PhotoImagePlace } from "./photoDescriptionOrder.ts";

/** Properties of `PhotoDescriptionBar`. */
export interface PhotoDescriptionBarProps {
  openPlace: PhotoImagePlace;
  /** Leads to the next image without a description; `null` while the link is not offered. */
  onShowNextWithoutDescription: (() => void) | null;
}

/**
 * The bar above the photo sheet: the time the photo was taken, large, its short label (“F-003”), “Foto 3 von 14” (with
 * further images also “Bild 2 von 3”), its file name, and the link “Zum nächsten ohne Beschreibung” while the open one
 * has a description and others have none.
 */
export function PhotoDescriptionBar(props: PhotoDescriptionBarProps) {
  const { t } = useLingui();
  const { photo, image, photoNumber, photoCount, imageNumber, imageCount } = props.openPlace;
  const { startPlainDateTimeMs } = photo;
  const { fileName } = image;
  return (
    <SheetBar
      label={image.label}
      kind="photo"
      plainTimeString={startPlainDateTimeMs === null ? null : toHourMinutePlainTimeString(startPlainDateTimeMs)}
      title={
        imageCount > 1
          ? t({
              comment:
                "Bar above the photo sheet of the room “Transkription”: which photo is open and which of its images",
              message: `Foto ${photoNumber} von ${photoCount} · Bild ${imageNumber} von ${imageCount}`,
            })
          : t({
              comment: "Bar above the photo sheet of the room “Transkription”: which of the session's photos is open",
              message: `Foto ${photoNumber} von ${photoCount}`,
            })
      }
      detail={
        startPlainDateTimeMs === null ? (
          <Trans comment="Bar above the photo sheet of the room “Transkription”: the open photo has no time; {fileName}: its file">
            ohne Uhrzeit · {fileName}
          </Trans>
        ) : (
          <Trans comment="Bar above the photo sheet of the room “Transkription”, beside a large time like 10:41: this is when the photo was taken; {fileName}: its file">
            Aufnahmezeit · {fileName}
          </Trans>
        )
      }
    >
      {props.onShowNextWithoutDescription && (
        <LinkButton onClick={props.onShowNextWithoutDescription}>
          <Trans comment="Link in the bar above the photo sheet: saves and opens the next photo that has no description in words">
            Zum nächsten ohne Beschreibung
          </Trans>
        </LinkButton>
      )}
    </SheetBar>
  );
}
