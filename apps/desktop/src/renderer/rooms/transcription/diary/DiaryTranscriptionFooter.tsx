/**
 * The line below the diary transcription sheet: what comes after the open entry, or the tally once everything is typed up, and
 * the way to the time axis.
 */
import { Trans } from "@lingui/react/macro";
import type { DiaryEntryView, SessionView } from "../../../../shared/api.ts";
import { LinkButton } from "../../../ui/index.ts";
import { SubjectLink } from "./SubjectLink.tsx";
import { DiaryTranscriptionTally } from "./DiaryTranscriptionTally.tsx";
import { isContextDiaryEntry, type DiaryTranscriptionItem } from "./diaryTranscriptionOrder.ts";
import styles from "./DiaryTranscriptionFooter.module.css";

/** Properties of `DiaryTranscriptionFooter`. */
export interface DiaryTranscriptionFooterProps {
  sessionView: SessionView;
  /** The two items after the open entry. */
  upcomingDiaryTranscriptionItems: readonly DiaryTranscriptionItem[];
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
export function DiaryTranscriptionFooter(props: DiaryTranscriptionFooterProps) {
  const sessionId = props.sessionView.session.id;
  return (
    <div className={styles.diaryTranscriptionFooter}>
      {props.isDoneShown ? (
        <DiaryTranscriptionTally sessionView={props.sessionView} />
      ) : (
        props.upcomingDiaryTranscriptionItems.length > 0 && (
          <p className={styles.upcoming}>
            <span className={styles.muted}>
              <Trans comment="Label below the diary transcription sheet, before the next two diary entries or context items in the order of typing up">
                Danach:
              </Trans>
            </span>
            {props.upcomingDiaryTranscriptionItems.map(({ diaryEntry }) => (
              <SubjectLink
                key={diaryEntry.id}
                to="/session/$sessionId/$room"
                params={{ sessionId, room: "transcription" }}
                search={{ diaryEntry: diaryEntry.id }}
                className={styles.upcomingDiaryTranscriptionItem}
              >
                <b className={styles.label} data-context={isContextDiaryEntry(diaryEntry) || undefined}>
                  {diaryEntry.label}
                </b>{" "}
                <UpcomingDiaryTranscriptionItemDetail diaryEntry={diaryEntry} />
              </SubjectLink>
            ))}
          </p>
        )
      )}
      {props.onEditOnTimeline && (
        <p className={styles.timeline}>
          <span className={styles.muted}>
            <Trans comment="Question below the diary transcription sheet, before the link “Auf der Zeitachse ändern”">
              Stimmt eine Uhrzeit oder ein Rahmen nicht?
            </Trans>
          </span>
          <LinkButton onClick={props.onEditOnTimeline}>
            <Trans comment="Link below the diary transcription sheet: saves the text and opens this diary entry in the room “Zeitachse”, where its time and frame can be changed; from there a link leads back">
              Auf der Zeitachse ändern
            </Trans>
          </LinkButton>
        </p>
      )}
    </div>
  );
}

/** What stands behind the short label of an upcoming item: “auf S. 5, notiert 11:52”, “Lageplan, ohne Uhrzeit”. */
function UpcomingDiaryTranscriptionItemDetail({ diaryEntry }: { diaryEntry: DiaryEntryView }) {
  const notedAtPlainTimeString = diaryEntry.notedAtPlainTimeString;
  const diaryPageLabel = diaryEntry.frames[0]?.diaryPageLabel ?? null;
  const title = diaryEntry.title;
  if (isContextDiaryEntry(diaryEntry))
    return title ? (
      <Trans comment="After “Danach:” below the diary transcription sheet, behind a context item's short label like K 2; {title}: its title">
        {title}, ohne Uhrzeit
      </Trans>
    ) : (
      <Trans comment="After “Danach:” below the diary transcription sheet, behind the short label of a context item without a title">
        ohne Uhrzeit
      </Trans>
    );
  if (diaryPageLabel !== null && notedAtPlainTimeString !== null)
    return (
      <Trans comment="After “Danach:” below the diary transcription sheet, behind a diary entry's short label like T-02 · 3; {diaryPageLabel}: page of the notebook, {notedAtPlainTimeString}: a time like 11:52">
        auf S. {diaryPageLabel}, notiert {notedAtPlainTimeString}
      </Trans>
    );
  if (notedAtPlainTimeString !== null)
    return (
      <Trans comment="After “Danach:” below the diary transcription sheet, behind the short label of a diary entry without a page number; {notedAtPlainTimeString}: a time like 11:52">
        notiert {notedAtPlainTimeString}
      </Trans>
    );
  if (diaryPageLabel !== null)
    return (
      <Trans comment="After “Danach:” below the diary transcription sheet, behind the short label of a diary entry without a time; {diaryPageLabel}: page of the notebook">
        auf S. {diaryPageLabel}, ohne Uhrzeit
      </Trans>
    );
  return (
    <Trans comment="After “Danach:” below the diary transcription sheet, behind the short label of a diary entry without a time and page">
      ohne Uhrzeit
    </Trans>
  );
}
