import { Trans } from "@lingui/react/macro";
import { ErrorNote } from "../../../../errors/index.ts";
import { LinkButton } from "../../../../ui/index.ts";
import styles from "./AnalysisErrorNote.module.css";

/**
 * What went wrong in the last search for suggestions from the sound tracks, above the table of clocks, with
 * “Ausblenden” below it, which takes the note away until the next search.
 *
 * @param props.error The error of the last search, as the search keeps it (`useAnalysisError`).
 * @param props.onDismiss Takes the note away.
 */
export function AnalysisErrorNote(props: { error: unknown; onDismiss: () => void }) {
  return (
    <div className={styles.analysisErrorNote}>
      <ErrorNote error={props.error} />
      <LinkButton onClick={props.onDismiss}>
        <Trans comment="Link in a note: takes the note away, nothing else changes">Ausblenden</Trans>
      </LinkButton>
    </div>
  );
}
