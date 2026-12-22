/** The line below the photo sheet: which photo comes next, and the way to the time axis. */
import { Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import type { SourceView } from "../../../../shared/api.ts";
import { toHourMinutePlainTimeString } from "../../../session/index.ts";
import { SubjectLink } from "../diary/SubjectLink.tsx";
import type { PhotoImagePlace } from "./photoDescriptionOrder.ts";
import styles from "./PhotoDescriptionFooter.module.css";

/** Properties of `PhotoDescriptionFooter`. */
export interface PhotoDescriptionFooterProps {
  sessionId: string;
  photo: SourceView;
  /** What “Nächstes Foto” leads to; `null` at the last one. */
  nextPlace: PhotoImagePlace | null;
}

/**
 * Below the sheet: “Danach:” with the next photo as a link (“F-004, aufgenommen 10:52”), and at the right end “Stimmt
 * die Uhrzeit nicht?” with the link to the photo on the time axis.
 */
export function PhotoDescriptionFooter({ sessionId, photo, nextPlace }: PhotoDescriptionFooterProps) {
  return (
    <div className={styles.photoDescriptionFooter}>
      {nextPlace && (
        <p className={styles.upcoming}>
          <span className={styles.muted}>
            <Trans comment="Label below the photo sheet, before the next photo">Danach:</Trans>
          </span>{" "}
          <SubjectLink
            to="/session/$sessionId/$room"
            params={{ sessionId, room: "transcription" }}
            search={{ source: nextPlace.image.id }}
          >
            <b className={styles.label}>{nextPlace.image.label}</b>
            {", "}
            <TakenAt photo={nextPlace.photo} />
          </SubjectLink>
        </p>
      )}
      <p className={styles.timeline}>
        <span className={styles.muted}>
          <Trans comment="Question below the photo sheet, before the link “Auf der Zeitachse ändern”">
            Stimmt die Uhrzeit nicht?
          </Trans>
        </span>{" "}
        <Link to="/session/$sessionId/timeline/clocks" params={{ sessionId }} search={{ source: photo.id }}>
          <Trans comment="Link below the photo sheet: opens the photo in the room “Zeitachse”, where its time can be changed">
            Auf der Zeitachse ändern
          </Trans>
        </Link>
      </p>
    </div>
  );
}

/** When a photo was taken: “aufgenommen 10:52”, or “ohne Uhrzeit”. */
function TakenAt({ photo }: { photo: SourceView }) {
  if (photo.startPlainDateTimeMs === null)
    return (
      <Trans comment="After “Danach:” below the photo sheet, behind the short label of a photo without a time">
        ohne Uhrzeit
      </Trans>
    );
  const takenAtPlainTimeString = toHourMinutePlainTimeString(photo.startPlainDateTimeMs);
  return (
    <Trans comment="After “Danach:” below the photo sheet, behind a photo's short label like F-004; {takenAtPlainTimeString}: a time like 10:52">
      aufgenommen {takenAtPlainTimeString}
    </Trans>
  );
}
