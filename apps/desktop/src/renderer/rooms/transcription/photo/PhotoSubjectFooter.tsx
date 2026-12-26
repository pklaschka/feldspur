/** The line below the photo subject sheet: which photo subject comes next, and the way to the time axis. */
import { Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import type { SourceView } from "../../../../shared/api.ts";
import { toHourMinutePlainTimeString } from "../../../session/index.ts";
import { SubjectLink } from "../diary/SubjectLink.tsx";
import styles from "./PhotoSubjectFooter.module.css";

/** Properties of `PhotoSubjectFooter`. */
export interface PhotoSubjectFooterProps {
  sessionId: string;
  photoSubject: SourceView;
  /** What “Nächstes Motiv” leads to; `null` at the last one. */
  nextPhotoSubject: SourceView | null;
}

/**
 * Below the sheet: “Danach:” with the next photo subject as a link (“F-004, aufgenommen 10:52”), and at the right end
 * “Stimmt die Uhrzeit nicht?” with the link to the photo on the time axis.
 */
export function PhotoSubjectFooter({ sessionId, photoSubject, nextPhotoSubject }: PhotoSubjectFooterProps) {
  return (
    <div className={styles.photoSubjectFooter}>
      {nextPhotoSubject && (
        <p className={styles.upcoming}>
          <span className={styles.muted}>
            <Trans comment="Label below the photo subject sheet, before the next photo subject">Danach:</Trans>
          </span>{" "}
          <SubjectLink
            to="/session/$sessionId/$room"
            params={{ sessionId, room: "transcription" }}
            search={{ source: nextPhotoSubject.id }}
          >
            <b className={styles.label}>{nextPhotoSubject.label}</b>
            {", "}
            <TakenAt photoSubject={nextPhotoSubject} />
          </SubjectLink>
        </p>
      )}
      <p className={styles.timeline}>
        <span className={styles.muted}>
          <Trans comment="Question below the photo subject sheet, before the link “Auf der Zeitachse ändern”">
            Stimmt die Uhrzeit nicht?
          </Trans>
        </span>{" "}
        <Link to="/session/$sessionId/timeline/clocks" params={{ sessionId }} search={{ source: photoSubject.id }}>
          <Trans comment="Link below the photo subject sheet: opens the photo in the room “Zeitachse”, where its time can be changed">
            Auf der Zeitachse ändern
          </Trans>
        </Link>
      </p>
    </div>
  );
}

/** When a photo was taken: “aufgenommen 10:52”, or “ohne Uhrzeit”. */
function TakenAt({ photoSubject }: { photoSubject: SourceView }) {
  if (photoSubject.startPlainDateTimeMs === null)
    return (
      <Trans comment="After “Danach:” below the photo subject sheet, behind the short label of a photo without a time">
        ohne Uhrzeit
      </Trans>
    );
  const takenAtPlainTimeString = toHourMinutePlainTimeString(photoSubject.startPlainDateTimeMs);
  return (
    <Trans comment="After “Danach:” below the photo subject sheet, behind a photo's short label like F-004; {takenAtPlainTimeString}: a time like 10:52">
      aufgenommen <time dateTime={takenAtPlainTimeString}>{takenAtPlainTimeString}</time>
    </Trans>
  );
}
