/**
 * What the room “Vorschau” says in place of the embedded viewer while there is nothing to show: the session holds no
 * files, or none of them has a time yet. Each with the way to the room where that changes.
 */
import { Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { MessagePage } from "../../ui/index.ts";
import { getMaterialRoomAddress, getTimelineRoomAddress } from "./editAddress.ts";

/**
 * The message of a session without any file: there is nothing to see yet, with the link “Zum Material”, where the
 * files of the day are collected.
 */
export function NoMaterialMessage(props: { sessionId: string }) {
  return (
    <MessagePage
      heading="h2"
      title={
        <Trans comment="Heading in the room “Vorschau” of a session that holds no files yet">
          Noch nichts zu sehen.
        </Trans>
      }
    >
      <p>
        <Trans comment="Room “Vorschau” of a session without files, below the heading “Noch nichts zu sehen.”">
          Sammle zuerst die Dateien des Tages ein.
        </Trans>
      </p>
      <p>
        <Link {...getMaterialRoomAddress(props.sessionId)}>
          <Trans comment="Link in the empty room “Vorschau”: leads to the room “Material”">Zum Material</Trans>
        </Link>
      </p>
    </MessagePage>
  );
}

/**
 * The message of a session whose files have no time yet, so the montage is empty: nothing lies on the time axis, with
 * the link “Zur Zeitachse”, where recordings get their time.
 */
export function NothingTimedMessage(props: { sessionId: string }) {
  return (
    <MessagePage
      heading="h2"
      title={
        <Trans comment="Heading in the room “Vorschau” of a session whose files have no time of day yet">
          Noch liegt nichts auf der Zeitachse.
        </Trans>
      }
    >
      <p>
        <Trans comment="Room “Vorschau” of a session whose files have no time yet, below the heading “Noch liegt nichts auf der Zeitachse.”">
          Sobald Aufnahmen eine Uhrzeit haben, siehst du sie hier.
        </Trans>
      </p>
      <p>
        <Link {...getTimelineRoomAddress(props.sessionId)}>
          <Trans comment="Link in the room “Vorschau” of a session without timed files: leads to the room “Zeitachse”">
            Zur Zeitachse
          </Trans>
        </Link>
      </p>
    </MessagePage>
  );
}
