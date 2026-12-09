/** The message for an address that names a session or room that does not exist. */
import { Trans, useLingui } from "@lingui/react/macro";
import { Placeholder } from "../../ui/index.ts";

/**
 * Message in the main area when the address names a session or room that does not exist.
 *
 * @param props.heading Level of the message's heading; inside the frame the header already carries the `h1`.
 */
export function NotFound(props: { heading?: "h1" | "h2" }) {
  const { t } = useLingui();
  return (
    <Placeholder
      heading={props.heading}
      title={t({
        comment: "Heading when the address (session or room) does not exist",
        message: "Nicht gefunden",
      })}
    >
      <Trans>Diese Stelle gibt es nicht.</Trans>
    </Placeholder>
  );
}
