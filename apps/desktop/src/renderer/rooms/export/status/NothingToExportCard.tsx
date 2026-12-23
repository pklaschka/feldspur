import { Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import type { Ref } from "react";
import type { SessionExportability } from "../../../../shared/api.ts";
import { StatusCard } from "./StatusCard.tsx";

/**
 * The card of a session with nothing to export: “Hier gibt es noch nichts auszugeben.”, why (no piece has a time of
 * day, there is only context, or every episode was taken out by hand), and the link “Zur Zeitachse”.
 */
export function NothingToExportCard(props: {
  sessionId: string;
  exportability: Exclude<SessionExportability, "exportable">;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  return (
    <StatusCard
      headingRef={props.headingRef}
      heading={
        <Trans comment="Room “Ausgabe”: heading of the card of a session with nothing to export">
          Hier gibt es noch nichts auszugeben.
        </Trans>
      }
    >
      <p>
        {props.exportability === "nothingTimed" ? (
          <Trans comment="Room “Ausgabe”, card of a session with nothing to export: no file has a time of day">
            Kein Stück dieses Einsatzes hat eine Uhrzeit.
          </Trans>
        ) : props.exportability === "onlyPauses" ? (
          <Trans comment="Room “Ausgabe”, card of a session with nothing to export: every episode was taken out by hand; “Anpassungen zurücksetzen” is the item of the menu “Mehr zu den Episoden” in the room “Zeitachse”">
            Nach deinen Anpassungen auf der Zeitachse gehört in diesem Einsatz nichts mehr zu einer Episode.
            „Anpassungen zurücksetzen“ im Menü der Episoden holt sie zurück.
          </Trans>
        ) : (
          <Trans comment="Room “Ausgabe”, card of a session with nothing to export: there is only context">
            Dieser Einsatz hat nur Kontext, nichts auf der Zeitachse.
          </Trans>
        )}
      </p>
      <p>
        <Link to="/session/$sessionId/timeline" params={{ sessionId: props.sessionId }}>
          <Trans comment="Room “Ausgabe”, card of a session with nothing to export: link to the room “Zeitachse”">
            Zur Zeitachse
          </Trans>
        </Link>
      </p>
    </StatusCard>
  );
}
