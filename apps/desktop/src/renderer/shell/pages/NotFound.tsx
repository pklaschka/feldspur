/** The message for an address that names a session or room that does not exist. */
import { Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { MessagePage } from "../../ui/index.ts";

/**
 * Message in the main area when the address names a session or room that does not exist. It speaks in the image the
 * product is named after (PRODUCT.md, “Ton”: calm, exact), says that nothing is lost, and offers the way back.
 *
 * @param props.inFrame Whether the message is shown inside the frame of an open project: there the header already
 *   carries the `h1`, so the message's heading is an `h2`, and the way back leads to the overview instead of the start.
 */
export function NotFound(props: { inFrame?: boolean }) {
  return (
    <MessagePage
      as="section"
      heading={props.inFrame ? "h2" : "h1"}
      title={
        <Trans comment="Heading when the address (session or room) does not exist; plays on the name “Feldspur” (field trail)">
          Hier endet die Spur
        </Trans>
      }
    >
      <p>
        <Trans comment="Below the heading “Hier endet die Spur”: the address names no session and no room">
          Unter dieser Adresse liegt kein Einsatz und kein Raum. Im Projekt fehlt deshalb nichts.
        </Trans>
      </p>
      <p>
        {props.inFrame ? (
          <Link to="/overview">
            <Trans comment="Link on the “not found” message inside an open project">Zur Übersicht</Trans>
          </Link>
        ) : (
          <Link to="/">
            <Trans comment="Link on the “not found” message when no page of the app is around it">Zum Start</Trans>
          </Link>
        )}
      </p>
    </MessagePage>
  );
}
