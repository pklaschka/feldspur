import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import type { Ref } from "react";
import type { SessionExportability } from "../../../../shared/api.ts";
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
} as const satisfies Record<SessionNotExportable, MessageDescriptor>;

/**
 * The card of a session with nothing to export: “Hier gibt es noch nichts auszugeben.”, why (no piece has a time of
 * day, there is only context, or every episode was taken out by hand), and the link “Zur Zeitachse”.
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
        <Link to="/session/$sessionId/timeline" params={{ sessionId: props.sessionId }}>
          <Trans comment="Room “Ausgabe”, card of a session with nothing to export: link to the room “Zeitachse”">
            Zur Zeitachse
          </Trans>
        </Link>
      </p>
    </StatusCard>
  );
}
