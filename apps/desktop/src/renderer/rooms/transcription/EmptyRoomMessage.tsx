import { Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { MessagePage } from "../../ui/index.ts";

/**
 * What the room “Transkription” says on the right in a session that holds no recording, no diary entry and no
 * context: that there is nothing to transcribe or type up yet, with the way to the room “Material”.
 */
export function EmptyRoomMessage(props: { sessionId: string }) {
  return (
    <MessagePage
      heading="h2"
      title={
        <Trans comment="Heading in the room “Transkription” of a session without recordings, diary entries and context">
          Hier gibt es noch nichts zum Mitschreiben oder Abtippen.
        </Trans>
      }
    >
      <p>
        <Trans comment="Room “Transkription” of a session without recordings, diary entries and context, below the heading">
          Hol zuerst Aufnahmen oder Tagebuchseiten ins Material.
        </Trans>
      </p>
      <p>
        <Link to="/session/$sessionId/$room" params={{ sessionId: props.sessionId, room: "material" }}>
          <Trans comment="Link in the empty room “Transkription”: leads to the room “Material”">Zum Material</Trans>
        </Link>
      </p>
    </MessagePage>
  );
}
