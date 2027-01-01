import { Plural, Trans } from "@lingui/react/macro";
import { useSessionOpenWork } from "../../../../platform/index.ts";
import { LinkButton } from "../../../../ui/index.ts";
import { StatusCardNote } from "../StatusCard.tsx";

/**
 * The sentence on a card of the room “Ausgabe” while points of the time axis are still open: how many, that the
 * session transcript shows them as they are placed now, and the link “Offene Punkte zeigen”, which opens the list
 * “Offen” in the header. Reads both from `SessionOpenWorkProvider` and draws nothing while none are open.
 */
export function TimelineOpenWorkNote() {
  const { openCountByRoomId, showOpenWork } = useSessionOpenWork();
  const timelineOpenWorkCount = openCountByRoomId.timeline ?? 0;
  if (timelineOpenWorkCount <= 0) return null;
  return (
    <StatusCardNote>
      <Plural
        comment="Room “Ausgabe”: open work items of the time axis before exporting; #: their number"
        value={timelineOpenWorkCount}
        one="Ein Punkt auf der Zeitachse ist noch offen. Das Einsatztranskript zeigt ihn so, wie er gerade liegt."
        other="# Punkte auf der Zeitachse sind noch offen. Das Einsatztranskript zeigt sie so, wie sie gerade liegen."
      />{" "}
      <LinkButton onClick={showOpenWork}>
        <Trans comment="Room “Ausgabe”: link that opens the list “Offen” in the header">Offene Punkte zeigen</Trans>
      </LinkButton>
    </StatusCardNote>
  );
}
