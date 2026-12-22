/**
 * What the room “Vorschau” says in place of the embedded viewer when the session's preview could not be built: the
 * error, and the button that asks for the preview again.
 */
import { Trans } from "@lingui/react/macro";
import { ErrorNote } from "../../errors/index.ts";
import { Button, MessagePage } from "../../ui/index.ts";

/**
 * The message “Die Vorschau lässt sich nicht aufbauen.” with the error as the main process reported it and the button
 * “Erneut versuchen”. The lead of the room stays above it.
 *
 * @param props.onRetry Asks for the preview again.
 * @param props.isRetrying While the new answer is on its way: the button is locked.
 */
export function PreviewError(props: { error: unknown; onRetry: () => void; isRetrying: boolean }) {
  return (
    <MessagePage
      heading="h2"
      title={
        <Trans comment="Heading in the room “Vorschau” when the preview of the session could not be built; the error itself follows below">
          Die Vorschau lässt sich nicht aufbauen.
        </Trans>
      }
    >
      <ErrorNote error={props.error} />
      <p>
        <Button onClick={props.onRetry} disabled={props.isRetrying}>
          <Trans comment="Button in the room “Vorschau” below an error: asks for the preview again">
            Erneut versuchen
          </Trans>
        </Button>
      </p>
    </MessagePage>
  );
}
