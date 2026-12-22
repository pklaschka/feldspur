/**
 * What the room “Vorschau” says above the embedded viewer when the preview could not be built anew after a change: the
 * viewer keeps showing the state before, and nothing else in the room would tell.
 */
import { Trans } from "@lingui/react/macro";
import { ErrorNote } from "../../errors/index.ts";
import { Button } from "../../ui/index.ts";
import styles from "./OutdatedPreviewNote.module.css";

/**
 * The sentence that the preview still shows the previous state, the error as the main process reported it, and
 * “Erneut versuchen”. It stays until the preview could be built.
 *
 * @param props.onRetry Asks for the preview again.
 * @param props.isRetrying While the new answer is on its way: the button is locked.
 */
export function OutdatedPreviewNote(props: { error: unknown; onRetry: () => void; isRetrying: boolean }) {
  return (
    <div className={styles.outdatedPreviewNote}>
      <div className={styles.sentenceAndRetry}>
        <p>
          <Trans comment="Room “Vorschau”, above the viewer: after a change the preview could not be built again, so the viewer below still shows what it showed before the change; the error itself follows">
            Die Vorschau zeigt noch den vorigen Stand, sie lässt sich gerade nicht neu aufbauen.
          </Trans>
        </p>
        <Button onClick={props.onRetry} disabled={props.isRetrying}>
          <Trans comment="Button in the room “Vorschau” beside the sentence that the preview still shows the previous state: asks for the preview again">
            Erneut versuchen
          </Trans>
        </Button>
      </div>
      <ErrorNote error={props.error} />
    </div>
  );
}
