import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import type { Ref } from "react";
import type { SessionExportability } from "../../../../shared/api/index.ts";
import { SESSION_DETAILS_COMMANDS } from "../../../commands/index.ts";
import { CommandButton } from "../../../ui/index.ts";
import { StatusCard } from "./StatusCard.tsx";

/** Every state of a session in which it has nothing to export. */
type SessionNotExportable = Exclude<SessionExportability, "exportable">;

/** The sentence of the card for each reason. */
const NOTHING_TO_EXPORT_REASON_TEXT = {
  nothingTimed: msg({
    comment: "Room “Ausgabe”, card of a session with nothing to export: no file has a time of day",
    message: "Kein Stück dieses Einsatzes hat eine Uhrzeit.",
  }),
  onlyContext: msg({
    comment: "Room “Ausgabe”, card of a session with nothing to export: there is only context",
    message: "Dieser Einsatz hat nur Kontext, nichts auf der Zeitachse.",
  }),
  onlyPauses: msg({
    comment:
      "Room “Ausgabe”, card of a session with nothing to export: every episode was taken out by hand; “Anpassungen zurücksetzen” is the item of the menu “Mehr zu den Episoden” in the room “Zeitachse”",
    message:
      "Nach deinen Anpassungen auf der Zeitachse gehört in diesem Einsatz nichts mehr zu einer Episode. „Anpassungen zurücksetzen“ im Menü der Episoden holt sie zurück.",
  }),
  dateMissing: msg({
    comment:
      "Room “Ausgabe”, card of a session with nothing to export: nobody typed its date, and no file says what day it was, only typed times of day; the button “Einsatzdaten…” follows",
    message:
      "Feldspur weiß noch nicht, von welchem Tag dieser Einsatz ist: Keine Datei nennt ein Datum, und eine eingetippte Uhrzeit sagt nur, wie spät es war. Trag das Datum in den Einsatzdaten ein.",
  }),
} as const satisfies Record<SessionNotExportable, MessageDescriptor>;

/**
 * The card of a session with nothing to export: “Hier gibt es noch nichts auszugeben.”, why (no piece has a time of
 * day, there is only context, every episode was taken out by hand, or nothing says what day it was), and the way on: to
 * the session's details where only its date is missing, otherwise to the time axis.
 */
export function NothingToExportCard(props: {
  sessionId: string;
  exportability: SessionNotExportable;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  const { t } = useLingui();
  return (
    <StatusCard
      headingRef={props.headingRef}
      heading={
        <Trans comment="Room “Ausgabe”: heading of the card of a session with nothing to export">
          Hier gibt es noch nichts auszugeben.
        </Trans>
      }
    >
      <p>{t(NOTHING_TO_EXPORT_REASON_TEXT[props.exportability])}</p>
      <p>
        {props.exportability === "dateMissing" ? (
          <CommandButton command={SESSION_DETAILS_COMMANDS.sessionDetails} variant="primary" icon="pen" />
        ) : (
          <Link to="/session/$sessionId/timeline" params={{ sessionId: props.sessionId }}>
            <Trans comment="Room “Ausgabe”, card of a session with nothing to export: link to the room “Zeitachse”">
              Zur Zeitachse
            </Trans>
          </Link>
        )}
      </p>
    </StatusCard>
  );
}
