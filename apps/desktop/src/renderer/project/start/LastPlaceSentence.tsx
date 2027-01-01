/**
 * Where work stopped in a recent project, as the start page writes it below the project's name (design screen
 * `start`): “zuletzt: 14.09. Wochenmarkt · Transkription von V-02”.
 */
import type { MessageDescriptor } from "@lingui/core";
import { Trans, useLingui } from "@lingui/react/macro";
import type { LastPlace } from "../../../shared/api/index.ts";
import { formatDate } from "../../i18n/index.ts";
import { findProjectPartLabel } from "../ProjectSettings.tsx";

/**
 * The name of a room as a place where work stopped, untranslated: “Zeitachse”, “Zeitachse · Tagebuch” with the task
 * open in it, or “Transkription von V-02” with the short label of the file open in it; `undefined` for a room this
 * version does not know. The rooms belong to the shell, which passes this in.
 */
export type FindRoomPlaceLabel = (
  roomId: string,
  sourceLabel: string | undefined,
  taskId: string | undefined,
) => MessageDescriptor | undefined;

/**
 * The sentence “zuletzt: …” for the place where work stopped: the overview, a part of “Projekt und Datensatz”, or a
 * session with its day and name and the room, with the file open there if the room works on one (“zuletzt: 14.09.
 * Wochenmarkt · Transkription von V-02”). The place comes as values from the main process
 * (`RecentProject.lastPlace`); a room or part this version does not know is left out.
 *
 * @param props.findRoomPlaceLabel The name of a room as a place, by its id and the label of its file.
 */
export function LastPlaceSentence(props: { lastPlace: LastPlace; findRoomPlaceLabel: FindRoomPlaceLabel }) {
  const { i18n, t } = useLingui();
  const { lastPlace } = props;
  if (lastPlace.kind === "overview")
    return t({ comment: "Recent projects: work last stopped on the overview", message: "zuletzt: Übersicht" });
  if (lastPlace.kind === "project") {
    const projectPartLabel = findProjectPartLabel(lastPlace.projectPart);
    const projectPartName = projectPartLabel ? i18n._(projectPartLabel) : "";
    return projectPartName
      ? t({
          comment:
            "Recent projects: work last stopped in a part of “Projekt und Datensatz”; {projectPartName}: such as “Sicherungen”",
          message: `zuletzt: Projekt und Datensatz · ${projectPartName}`,
        })
      : t({
          comment: "Recent projects: work last stopped in “Projekt und Datensatz”",
          message: "zuletzt: Projekt und Datensatz",
        });
  }
  const { sessionPlainDateString, sessionTitle } = lastPlace;
  const roomLabel = props.findRoomPlaceLabel(lastPlace.room, lastPlace.sourceLabel, lastPlace.task);
  const roomName = roomLabel ? i18n._(roomLabel) : "";
  if (sessionPlainDateString === null) {
    return roomName
      ? t({
          comment:
            "Recent projects: work last stopped in a session whose date is not known yet; {roomName}: the room, such as “Zeitachse”",
          message: `zuletzt: ${sessionTitle} · ${roomName}`,
        })
      : t({
          comment: "Recent projects: work last stopped in a session whose date is not known yet",
          message: `zuletzt: ${sessionTitle}`,
        });
  }
  const sessionDateText = formatDate(sessionPlainDateString, i18n.locale, { isShort: true });
  return roomName ? (
    <Trans comment="Recent projects: work last stopped in a session; {sessionDateText}: its day like 14.09.; {roomName}: the room, such as “Zeitachse”, “Zeitachse · Tagebuch” or “Transkription von V-02”">
      zuletzt: <time dateTime={sessionPlainDateString}>{sessionDateText}</time> {sessionTitle} · {roomName}
    </Trans>
  ) : (
    <Trans comment="Recent projects: work last stopped in a session; {sessionDateText}: its day like 14.09.">
      zuletzt: <time dateTime={sessionPlainDateString}>{sessionDateText}</time> {sessionTitle}
    </Trans>
  );
}
