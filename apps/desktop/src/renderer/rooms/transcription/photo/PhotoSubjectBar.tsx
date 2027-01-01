/** The bar above the photo subject sheet: when the photo was taken, which subject it belongs to, and the way to the next without a text. */
import { Trans, useLingui } from "@lingui/react/macro";
import { ShowSourceInFolderButton } from "../../../files/index.ts";
import { LinkButton } from "../../../ui/index.ts";
import { SheetBar } from "../SheetBar.tsx";
import { toHourMinutePlainTimeString } from "../../../model/index.ts";
import type { PhotoPlace } from "../model/index.ts";

/** Properties of `PhotoSubjectBar`. */
export interface PhotoSubjectBarProps {
  sessionId: string;
  openPlace: PhotoPlace;
  /** Leads to the next photo subject without a description; `null` while the link is not offered. */
  onShowNextWithoutDescription: (() => void) | null;
}

/**
 * The bar above the photo subject sheet: the time the photo was taken, its short label (“F-003”), its number (“Motiv 3
 * von 14”, in a stack also “Foto 2 von 3”), its file name, and the button that shows it in the file manager. The link
 * “Zum nächsten ohne Beschreibung” appears once the open photo subject has a description, as long as others have none.
 */
export function PhotoSubjectBar(props: PhotoSubjectBarProps) {
  const { t } = useLingui();
  const { photoSubject, photo, photoSubjectNumber, photoSubjectCount, photoNumber, photoCount } = props.openPlace;
  const { startPlainDateTimeMs } = photoSubject;
  const { fileName } = photo;
  return (
    <SheetBar
      label={photo.label}
      labelColorSourceKind="photo"
      plainTimeString={startPlainDateTimeMs === null ? null : toHourMinutePlainTimeString(startPlainDateTimeMs)}
      title={
        photoCount > 1
          ? t({
              comment:
                "Bar above the photo subject sheet of the room “Transkription”: which photo subject is open and which of its photos; a subject (= “Motiv”) is a single photo or a stack of photos that show the same",
              message: `Motiv ${photoSubjectNumber} von ${photoSubjectCount} · Foto ${photoNumber} von ${photoCount}`,
            })
          : t({
              comment:
                "Bar above the photo subject sheet of the room “Transkription”: which of the session's photo subjects is open; a subject (= “Motiv”) is a single photo or a stack of photos that show the same",
              message: `Motiv ${photoSubjectNumber} von ${photoSubjectCount}`,
            })
      }
      detail={
        startPlainDateTimeMs === null ? (
          <Trans comment="Bar above the photo subject sheet of the room “Transkription”: the open photo has no time; {fileName}: its file">
            ohne Uhrzeit · {fileName}
          </Trans>
        ) : (
          <Trans comment="Bar above the photo subject sheet of the room “Transkription”, beside a large time like 10:41: this is when the photo was taken; {fileName}: its file">
            Aufnahmezeit · {fileName}
          </Trans>
        )
      }
    >
      {props.onShowNextWithoutDescription && (
        <LinkButton onClick={props.onShowNextWithoutDescription}>
          <Trans comment="Link in the bar above the photo subject sheet: saves and opens the next photo subject that has no description in words">
            Zum nächsten ohne Beschreibung
          </Trans>
        </LinkButton>
      )}
      <ShowSourceInFolderButton sessionId={props.sessionId} sourceId={photo.id} />
    </SheetBar>
  );
}
