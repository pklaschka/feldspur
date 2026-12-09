/** The message for an address that names a session or room that does not exist. */
import { Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";

const WAY_BACK = "text-accent underline underline-offset-2 hover:no-underline";

/**
 * Message in the main area when the address names a session or room that does not exist. It speaks in the image the
 * product is named after (PRODUCT.md, “Ton”: calm, exact), says that nothing is lost, and offers the way back.
 *
 * @param props.inFrame Whether the message stands inside the frame of an open project: there the header already
 *   carries the `h1`, so the message's heading is an `h2`, and the way back leads to the overview instead of the start.
 */
export function NotFound(props: { inFrame?: boolean }) {
  const Heading = props.inFrame ? "h2" : "h1";
  return (
    <section className="mx-auto flex max-w-xl flex-col gap-2 px-6 py-16">
      <Heading className="font-serif text-2xl text-ink">
        <Trans comment="Heading when the address (session or room) does not exist; plays on the name “Feldspur” (field trail)">
          Hier endet die Spur
        </Trans>
      </Heading>
      <p className="text-ink-2">
        <Trans comment="Below the heading “Hier endet die Spur”: the address names no session and no room">
          Unter dieser Adresse liegt kein Einsatz und kein Raum. Im Projekt fehlt deshalb nichts.
        </Trans>
      </p>
      <p>
        {props.inFrame ? (
          <Link to="/overview" className={WAY_BACK}>
            <Trans comment="Link on the “not found” message inside an open project">Zur Übersicht</Trans>
          </Link>
        ) : (
          <Link to="/" className={WAY_BACK}>
            <Trans comment="Link on the “not found” message when no page of the app is around it">Zum Start</Trans>
          </Link>
        )}
      </p>
    </section>
  );
}
