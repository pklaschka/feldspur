/**
 * Where work stopped in a recent project, as the start page writes it below the project's name (design screen
 * `start`): “zuletzt: 14.09. Wochenmarkt · Zeitachse”.
 */
import type { MessageDescriptor } from "@lingui/core";
import { useLingui } from "@lingui/react/macro";
import type { LastPlace } from "../../shared/api.ts";
import { formatDay } from "../i18n/index.ts";
import { findProjectPartLabel } from "./ProjectSettings.tsx";

/**
 * The sentence “zuletzt: …” for the place where work stopped: the overview, a part of “Projekt und Datensatz”, or a
 * session with its day and name and the room. The place comes as values from the main process
 * (`RecentProject.lastPlace`); a room or part this version does not know is left out.
 *
 * @param props.findRoomLabel The name of a room by its id (the rooms belong to the shell).
 */
export function LastPlaceSentence(props: {
  lastPlace: LastPlace;
  findRoomLabel: (roomId: string) => MessageDescriptor | undefined;
}) {
  const { i18n, t } = useLingui();
  const { lastPlace } = props;
  if (lastPlace.kind === "overview")
    return t({ comment: "Recent projects: work last stopped on the overview", message: "zuletzt: Übersicht" });
  if (lastPlace.kind === "project") {
    const partLabel = findProjectPartLabel(lastPlace.part);
    const partName = partLabel ? i18n._(partLabel) : "";
    return partName
      ? t({
          comment:
            "Recent projects: work last stopped in a part of “Projekt und Datensatz”; {partName}: such as “Sicherungen”",
          message: `zuletzt: Projekt und Datensatz · ${partName}`,
        })
      : t({
          comment: "Recent projects: work last stopped in “Projekt und Datensatz”",
          message: "zuletzt: Projekt und Datensatz",
        });
  }
  const day = formatDay(lastPlace.sessionPlainDateString, i18n.locale);
  const { sessionTitle } = lastPlace;
  const roomLabel = props.findRoomLabel(lastPlace.room);
  const roomName = roomLabel ? i18n._(roomLabel) : "";
  return roomName
    ? t({
        comment:
          "Recent projects: work last stopped in a session; {day}: its day like 14.09.; {roomName}: such as “Zeitachse”",
        message: `zuletzt: ${day} ${sessionTitle} · ${roomName}`,
      })
    : t({
        comment: "Recent projects: work last stopped in a session; {day}: its day like 14.09.",
        message: `zuletzt: ${day} ${sessionTitle}`,
      });
}
