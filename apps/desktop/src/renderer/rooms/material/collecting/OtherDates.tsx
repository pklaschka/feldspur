/**
 * The question after a collecting run that brought files of another day than the session's: a card that was not emptied
 * holds two days, and they were probably two sessions.
 */
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import type { OtherDate } from "../../../../shared/api/index.ts";
import { formatDate } from "../../../i18n/index.ts";
import { Button, Note } from "../../../ui/index.ts";

/**
 * One note per other day: how many of the new files are from that day, the session's own day, and the two answers.
 * “In neuen Einsatz legen” opens the dialog that moves them (with a new session chosen); “Hier lassen” takes the
 * question away for good.
 *
 * @param props.otherDates The days to ask about, each with the files that are still in the session.
 * @param props.sessionPlainDateString The session's calendar day, “2026-09-14”.
 * @param props.onMoveOtherDateFiles Called with the day whose files are to go into a session of their own.
 * @param props.onKeepOtherDateFiles Called with the day whose files stay.
 */
export function OtherDates(props: {
  otherDates: readonly OtherDate[];
  sessionPlainDateString: string;
  onMoveOtherDateFiles: (otherDate: OtherDate) => void;
  onKeepOtherDateFiles: (otherDate: OtherDate) => void;
}) {
  const { i18n } = useLingui();
  const sessionDateText = formatDate(props.sessionPlainDateString, i18n.locale);
  return props.otherDates.map((otherDate) => {
    const fileCount = otherDate.sourceIds.length;
    const dateText = formatDate(otherDate.plainDateString, i18n.locale);
    return (
      <Note
        key={otherDate.plainDateString}
        role="status"
        title={
          <Plural
            comment="Note after collecting; #: how many files; {dateText}: a calendar day other than the session's"
            value={fileCount}
            one={
              <Trans>
                Eine der neuen Dateien stammt vom <time dateTime={otherDate.plainDateString}>{dateText}</time>.
              </Trans>
            }
            other={
              <Trans>
                # der neuen Dateien stammen vom <time dateTime={otherDate.plainDateString}>{dateText}</time>.
              </Trans>
            }
          />
        }
        actions={
          <>
            <Button size="sm" onClick={() => props.onMoveOtherDateFiles(otherDate)}>
              <Trans comment="Button in the note about files of another day: opens the dialog that moves them">
                In neuen Einsatz legen…
              </Trans>
            </Button>
            <Button size="sm" onClick={() => props.onKeepOtherDateFiles(otherDate)}>
              <Trans comment="Button in the note about files of another day: they stay, the note goes">
                Hier lassen
              </Trans>
            </Button>
          </>
        }
      >
        <p>
          <Trans comment="Note about files of another day; {sessionDateText}: the session's calendar day">
            Dieser Einsatz ist vom <time dateTime={props.sessionPlainDateString}>{sessionDateText}</time>. Gehören sie
            in einen eigenen Einsatz?
          </Trans>
        </p>
      </Note>
    );
  });
}
