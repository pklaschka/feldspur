/**
 * The question whether a diary entry goes on on the next scan page, on the card of the entry.
 */
import { Trans } from "@lingui/react/macro";
import type { DiaryEntryContinuation } from "../../../../../../shared/api/index.ts";
import { Button } from "../../../../../ui/index.ts";
import styles from "./ContinuationPrompt.module.css";

/** Properties of `ContinuationPrompt`. */
export interface ContinuationPromptProps {
  /** Where the entry probably goes on (`DiaryEntryView.continuation`). */
  continuation: DiaryEntryContinuation;
  /** “Ja”: puts a frame at the top of the next scan page and shows it. */
  onContinue: () => void;
  /** “Nein, der Eintrag endet hier”. */
  onEnd: () => void;
}

/**
 * “Der Rahmen reicht bis zum Rand. Geht der Eintrag auf S. 4 weiter?” with its two answers, shown while the session's
 * view asks (`continuation` of the entry). Both answers are steps of the project's history and can be undone.
 */
export function ContinuationPrompt(props: ContinuationPromptProps) {
  const diaryPageLabel = props.continuation.nextDiaryPageLabel;
  return (
    <div className={styles.continuationPrompt}>
      <p>
        {diaryPageLabel === null ? (
          <Trans comment="Question on the card of a diary entry whose frame reaches the bottom edge of the scan; the next scan page has no page number">
            Der Rahmen reicht bis zum Rand. Geht der Eintrag auf der nächsten Scanseite weiter?
          </Trans>
        ) : (
          <Trans comment="Question on the card of a diary entry whose frame reaches the bottom edge of the scan; “S.” = “Seite”, {diaryPageLabel} is the page number of the next page in the notebook">
            Der Rahmen reicht bis zum Rand. Geht der Eintrag auf S. {diaryPageLabel} weiter?
          </Trans>
        )}
      </p>
      <Button variant="primary" iconEnd="arrow" className={styles.answer} onClick={props.onContinue}>
        {diaryPageLabel === null ? (
          <Trans comment="Answer “yes” to the question whether a diary entry goes on on the next scan page, which has no page number: draws a frame there">
            Ja, Rahmen dort fortsetzen
          </Trans>
        ) : (
          <Trans comment="Answer “yes” to the question whether a diary entry goes on on the next scan page: draws a frame there; “S.” = “Seite”, {diaryPageLabel} is that page's number in the notebook">
            Ja, Rahmen auf S. {diaryPageLabel} fortsetzen
          </Trans>
        )}
      </Button>
      <Button className={styles.answer} onClick={props.onEnd}>
        <Trans comment="Answer “no” to the question whether a diary entry goes on on the next scan page">
          Nein, der Eintrag endet hier
        </Trans>
      </Button>
    </div>
  );
}
