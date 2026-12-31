/**
 * The overview of a project without sessions (#196): the form for the first session, and beside it a preview of how
 * the session will stand in the header and the rooms that follow.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import type { NewSessionInput } from "../../../shared/api/index.ts";
import { formatDate } from "../../i18n/index.ts";
import { Sheet } from "../../ui/index.ts";
import { CreateSessionButton, NewSessionForm, useNewSessionForm } from "./NewSessionForm.tsx";
import styles from "./FirstSession.module.css";

/** What a room is for, as the outlook of an empty project lists it. */
export interface RoomOutlook {
  name: string;
  /** Half a sentence on what happens there. */
  workSummary: string;
}

/**
 * The empty state of a project: the form on the left, on the right how the session will stand in the header and the
 * rooms that follow. In a narrow window the preview moves below the form.
 *
 * @param props.rooms The rooms of a session in their order, as an outlook on the work ahead.
 */
export function FirstSession(props: { rooms: readonly RoomOutlook[] }) {
  const form = useNewSessionForm();
  return (
    <div className={styles.firstSession}>
      <div className={styles.start}>
        <h2>
          <Trans comment="Heading on the overview of a project without sessions">Noch kein Einsatz</Trans>
        </h2>
        <p>
          <Trans>Ein Einsatz ist ein Tag im Feld. Leg den ersten an, dann sammelst du sein Material ein.</Trans>
        </p>
        <NewSessionForm form={form}>
          <div>
            <CreateSessionButton disabled={form.isPending} />
          </div>
        </NewSessionForm>
      </div>
      <HeadPreview draft={form.draft} rooms={props.rooms} />
    </div>
  );
}

/**
 * How the session will stand in the header, in the header's own type, and below it the rooms. The header line is
 * hidden from screen readers: it only repeats what the fields say.
 */
function HeadPreview(props: { draft: NewSessionInput; rooms: readonly RoomOutlook[] }) {
  const { i18n, t } = useLingui();
  const title = props.draft.title.trim();
  const place = props.draft.place.trim();
  return (
    <Sheet
      className={styles.preview}
      heading={
        /* plain: the heading around it says what it is; this only draws it quieter than other headings */
        <span className={styles.previewHeading}>
          <Trans comment="Heading of the preview next to the form for the first session">
            So steht der Einsatz dann oben
          </Trans>
        </span>
      }
    >
      <div aria-hidden="true" className={styles.line}>
        <span className={styles.date}>
          {props.draft.plainDateString ? (
            <time dateTime={props.draft.plainDateString}>{formatDate(props.draft.plainDateString, i18n.locale)}</time>
          ) : (
            t({ comment: "Preview: stands where the date will be", message: "Datum" })
          )}
        </span>
        <strong className={styles.name} data-pending={!title || undefined}>
          {title || t({ comment: "Preview: stands where the session's name will be", message: "Name" })}
        </strong>
        <p className={styles.place}>
          {place || t({ comment: "Preview: stands where the place will be", message: "Ort" })}
        </p>
      </div>
      <p className={styles.ahead}>
        <Trans>Danach führen fünf Räume durch den Einsatz</Trans>
      </p>
      <ol className={styles.rooms}>
        {props.rooms.map((room, index) => (
          <li key={room.name}>
            {/* plain: the number of the entry, drawn in a column of its own; the `<ol>` counts, but shows no markers */}
            <span className={styles.number}>{index + 1}</span>
            <p className={styles.roomOutlook}>
              <strong className={styles.room}>{room.name}</strong> · {room.workSummary}
            </p>
          </li>
        ))}
      </ol>
    </Sheet>
  );
}
