/**
 * The question after a collecting run that brought files of another day than the session's: a card that was not emptied
 * holds two days, and they were probably two sessions.
 */
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import type { OtherDay } from "../../../shared/api.ts";
import { formatDate } from "../../i18n/index.ts";
import { Button, Note } from "../../ui/index.ts";

/**
 * One note per other day: how many of the new files are from that day, the session's own day, and the two answers.
 * “In neuen Einsatz legen” opens the dialog that moves them (with a new session chosen); “Hier lassen” takes the
 * question away for good.
 *
 * @param props.days The days to ask about, each with the files that are still in the session.
 * @param props.sessionDate The session's calendar day, “2026-09-14”.
 * @param props.onMoveDay Called with the day whose files are to go into a session of their own.
 * @param props.onKeepDay Called with the day whose files stay.
 */
export function OtherDays(props: {
  days: readonly OtherDay[];
  sessionDate: string;
  onMoveDay: (day: OtherDay) => void;
  onKeepDay: (day: OtherDay) => void;
}) {
  const { i18n } = useLingui();
  const sessionDateText = formatDate(props.sessionDate, i18n.locale);
  return props.days.map((day) => {
    const fileCount = day.sourceIds.length;
    const dayText = formatDate(day.plainDateString, i18n.locale);
    return (
      <Note
        key={day.plainDateString}
        role="status"
        title={
          <Plural
            comment="Note after collecting; #: how many files; {dayText}: a calendar day other than the session's"
            value={fileCount}
            one={`# der neuen Dateien stammt vom ${dayText}.`}
            other={`# der neuen Dateien stammen vom ${dayText}.`}
          />
        }
        actions={
          <>
            <Button size="sm" onClick={() => props.onMoveDay(day)}>
              <Trans comment="Button in the note about files of another day: opens the dialog that moves them">
                In neuen Einsatz legen…
              </Trans>
            </Button>
            <Button size="sm" onClick={() => props.onKeepDay(day)}>
              <Trans comment="Button in the note about files of another day: they stay, the note goes">
                Hier lassen
              </Trans>
            </Button>
          </>
        }
      >
        <p>
          <Trans comment="Note about files of another day; {sessionDateText}: the session's calendar day">
            Dieser Einsatz ist vom {sessionDateText}. Gehören sie in einen eigenen Einsatz?
          </Trans>
        </p>
      </Note>
    );
  });
}
