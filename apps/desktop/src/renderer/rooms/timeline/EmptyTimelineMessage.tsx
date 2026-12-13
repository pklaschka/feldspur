import { Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { MessagePage } from "../../ui/index.ts";

/**
 * The room “Zeitachse” of a session in which nothing has a position yet: says why the axis is empty (no files at all,
 * or none with a plain time) and leads to the room “Material”, where files are collected and times entered.
 *
 * @param props.hasFiles Whether the session holds files at all; then they only lack a plain time.
 */
export function EmptyTimelineMessage(props: { sessionId: string; hasFiles: boolean }) {
  return (
    <MessagePage
      as="section"
      heading="h2"
      title={
        <Trans comment="Heading of the room “Zeitachse” while nothing can be shown on the time axis">
          Noch liegt nichts auf der Zeitachse.
        </Trans>
      }
    >
      <p>
        {props.hasFiles ? (
          <Trans>
            Keine Datei dieses Einsatzes hat bisher eine Uhrzeit. Im Material trägst du Uhrzeiten von Hand ein.
          </Trans>
        ) : (
          <Trans>
            Sobald der Einsatz Dateien hat, liegen sie hier nach ihrer Uhrzeit nebeneinander, eine Spur je Gerät.
          </Trans>
        )}
      </p>
      <p>
        <Link to="/session/$sessionId/$room" params={{ sessionId: props.sessionId, room: "material" }}>
          <Trans comment="Link in the empty room “Zeitachse”: leads to the room “Material”">Zum Material</Trans>
        </Link>
      </p>
    </MessagePage>
  );
}
