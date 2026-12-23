import { Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import type { Ref } from "react";
import type { SessionExportability } from "../../../../shared/api.ts";
import { StatusCard } from "./StatusCard.tsx";

/**
 * The card of a session with nothing to export: “Hier gibt es noch nichts auszugeben.”, why (no piece has a time of
 * day, there is only context, or only pauses), and the link “Zur Zeitachse”.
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
          <Trans comment="Room “Ausgabe”, card of a session with nothing to export: there are recordings, but every stretch of them counts as a pause">
            Feldspur hört in den Aufnahmen dieses Einsatzes nur Pausen. Auf der Zeitachse kannst du festlegen, was
            dazugehört.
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
