/**
 * The line below the typing-up sheet: what comes after the open entry, or the tally once everything is typed up, and
 * the way to the time axis.
 */
import { Trans } from "@lingui/react/macro";
import type { DiaryEntryView, SessionView } from "../../../../shared/api.ts";
import { LinkButton } from "../../../ui/index.ts";
import { SubjectLink } from "./SubjectLink.tsx";
import { TypedUpTally } from "./TypedUpTally.tsx";
import { isContextDiaryEntry, type TypingUpStop } from "./typingUpOrder.ts";
import styles from "./TypingUpFooter.module.css";

/** Properties of `TypingUpFooter`. */
export interface TypingUpFooterProps {
  sessionView: SessionView;
  /** The two stops after the open entry. */
  upcomingStops: readonly TypingUpStop[];
  /** “Fertig” was pressed: the tally stands in the place of “Danach:”. */
  isDoneShown: boolean;
  /** “Auf der Zeitachse ändern”; left out for an entry without a scan, which has no frame to change there. */
  onEditOnTimeline?: () => void;
}

/**
 * Below the sheet: “Danach:” with the next two entries or context items as links (“T-02 · 3 auf S. 5, notiert 11:52”,
 * “K 2 Lageplan, ohne Uhrzeit”), after “Fertig” instead “Das Tagebuch ist abgetippt.” with the tally; at the right
 * end “Stimmt eine Uhrzeit oder ein Rahmen nicht?” and the link “Auf der Zeitachse ändern”.
 */
export function TypingUpFooter(props: TypingUpFooterProps) {
  const sessionId = props.sessionView.session.id;
  return (
    <div className={styles.typingUpFooter}>
      {props.isDoneShown ? (
        <TypedUpTally sessionView={props.sessionView} />
      ) : (
        props.upcomingStops.length > 0 && (
          <p className={styles.upcoming}>
            <span className={styles.muted}>
              <Trans comment="Label below the typing-up sheet, before the next two diary entries or context items in the order of typing up">
                Danach:
              </Trans>
            </span>
            {props.upcomingStops.map(({ diaryEntry }) => (
              <SubjectLink
                key={diaryEntry.id}
                to="/session/$sessionId/$room"
                params={{ sessionId, room: "transcription" }}
                search={{ diaryEntry: diaryEntry.id }}
                className={styles.upcomingStop}
              >
                <b className={styles.label} data-context={isContextDiaryEntry(diaryEntry) || undefined}>
                  {diaryEntry.label}
                </b>{" "}
                <UpcomingStopDetail diaryEntry={diaryEntry} />
              </SubjectLink>
            ))}
          </p>
        )
      )}
      {props.onEditOnTimeline && (
        <p className={styles.timeline}>
          <span className={styles.muted}>
            <Trans comment="Question below the typing-up sheet, before the link “Auf der Zeitachse ändern”">
              Stimmt eine Uhrzeit oder ein Rahmen nicht?
            </Trans>
          </span>
          <LinkButton onClick={props.onEditOnTimeline}>
            <Trans comment="Link below the typing-up sheet: saves the text and opens this diary entry in the room “Zeitachse”, where its time and frame can be changed; from there a link leads back">
              Auf der Zeitachse ändern
            </Trans>
          </LinkButton>
        </p>
      )}
    </div>
  );
}

/** What stands behind the short label of an upcoming stop: “auf S. 5, notiert 11:52”, “Lageplan, ohne Uhrzeit”. */
function UpcomingStopDetail({ diaryEntry }: { diaryEntry: DiaryEntryView }) {
  const notedAtPlainTimeString = diaryEntry.notedAtPlainTimeString;
  const diaryPageLabel = diaryEntry.frames[0]?.diaryPageLabel ?? null;
  const title = diaryEntry.title;
  if (isContextDiaryEntry(diaryEntry))
    return title ? (
      <Trans comment="After “Danach:” below the typing-up sheet, behind a context item's short label like K 2; {title}: its title">
        {title}, ohne Uhrzeit
      </Trans>
    ) : (
      <Trans comment="After “Danach:” below the typing-up sheet, behind the short label of a context item without a title">
        ohne Uhrzeit
      </Trans>
    );
  if (diaryPageLabel !== null && notedAtPlainTimeString !== null)
    return (
      <Trans comment="After “Danach:” below the typing-up sheet, behind a diary entry's short label like T-02 · 3; {diaryPageLabel}: page of the notebook, {notedAtPlainTimeString}: a time like 11:52">
        auf S. {diaryPageLabel}, notiert {notedAtPlainTimeString}
      </Trans>
    );
  if (notedAtPlainTimeString !== null)
    return (
      <Trans comment="After “Danach:” below the typing-up sheet, behind the short label of a diary entry without a page number; {notedAtPlainTimeString}: a time like 11:52">
        notiert {notedAtPlainTimeString}
      </Trans>
    );
  if (diaryPageLabel !== null)
    return (
      <Trans comment="After “Danach:” below the typing-up sheet, behind the short label of a diary entry without a time; {diaryPageLabel}: page of the notebook">
        auf S. {diaryPageLabel}, ohne Uhrzeit
      </Trans>
    );
  return (
    <Trans comment="After “Danach:” below the typing-up sheet, behind the short label of a diary entry without a time and page">
      ohne Uhrzeit
    </Trans>
  );
}
