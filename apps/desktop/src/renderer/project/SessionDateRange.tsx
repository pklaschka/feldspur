/**
 * The one line that places a project: how many sessions it has and which days they span. The overview shows it next
 * to the project's name in the header.
 */
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import type { ProjectInfo } from "../../shared/api.ts";
import { formatDate } from "../i18n/index.ts";

/**
 * “3 Einsätze · 14.09.2026 bis 21.09.2026”; a single day is named once.
 *
 * @param props.sessions The project's sessions, in any order.
 * @returns The line, or `null` for a project without sessions.
 */
export function SessionDateRange(props: { sessions: ProjectInfo["sessions"] }) {
  const { i18n } = useLingui();
  const days = props.sessions.map((session) => session.date).toSorted();
  const sessionCount = days.length;
  if (sessionCount === 0) return null;
  const firstDayText = formatDate(days[0]!, i18n.locale);
  const lastDayText = formatDate(days.at(-1)!, i18n.locale);
  return (
    <>
      <Plural
        comment="Header of the overview, before the span of days: how many sessions the project has"
        value={sessionCount}
        one="# Einsatz"
        other="# Einsätze"
      />
      {" · "}
      {firstDayText === lastDayText ? (
        firstDayText
      ) : (
        <Trans comment="Span of the project's sessions, first to last day: 07.09.2026 bis 19.09.2026">
          {firstDayText} bis {lastDayText}
        </Trans>
      )}
    </>
  );
}
