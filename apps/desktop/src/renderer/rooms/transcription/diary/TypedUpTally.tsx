/**
 * “Das Tagebuch ist abgetippt.” with its tally, shown below the typing-up sheet after “Fertig” and announced.
 */
import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import type { SessionView } from "../../../../shared/api.ts";
import { getTypedUpTally } from "./typingUpOrder.ts";
import styles from "./TypedUpTally.module.css";

/** The tally as one sentence: “9 Einträge stehen im Einsatztranskript, 7 mit Text, 2 als Scan.” */
function useTallySentence(sessionView: Pick<SessionView, "diaryEntries" | "context">): string {
  const { t } = useLingui();
  const { diaryEntryCount, withTextCount, scanOnlyCount, contextCount } = getTypedUpTally(sessionView);
  const diaryEntriesText = t({
    comment:
      "First part of the tally below the typing-up sheet once the diary is typed up; followed by “, 7 mit Text, 2 als Scan”",
    message: plural(diaryEntryCount, {
      one: "# Eintrag steht im Einsatztranskript",
      other: "# Einträge stehen im Einsatztranskript",
    }),
  });
  const formsText = t({
    comment:
      "Second part of the tally below the typing-up sheet: how many diary entries stand in the session transcript with a typed text and how many as their scan alone",
    message: `${withTextCount} mit Text, ${scanOnlyCount} als Scan`,
  });
  const contextText =
    contextCount > 0
      ? t({
          comment: "Last part of the tally below the typing-up sheet, only with context items: how many there are",
          message: plural(contextCount, { one: ", dazu # Kontextstück", other: ", dazu # Kontextstücke" }),
        })
      : "";
  return `${diaryEntriesText}, ${formsText}${contextText}.`;
}

/** The headline of the tally. */
function useDoneHeadline(): string {
  const { t } = useLingui();
  return t({
    comment: "Headline below the typing-up sheet after “Fertig”: every diary entry is typed up",
    message: "Das Tagebuch ist abgetippt.",
  });
}

/** Headline and tally as one text, for the announcement after “Fertig”. */
export function useTypedUpTallyText(sessionView: Pick<SessionView, "diaryEntries" | "context">): string {
  return `${useDoneHeadline()} ${useTallySentence(sessionView)}`;
}

/**
 * The line that takes the place of “Danach:” once “Fertig” was pressed: “Das Tagebuch ist abgetippt.” and how many
 * entries stand in the session transcript, with text and as scan; context items are counted apart.
 */
export function TypedUpTally(props: { sessionView: Pick<SessionView, "diaryEntries" | "context"> }) {
  const tallySentence = useTallySentence(props.sessionView);
  const doneHeadline = useDoneHeadline();
  return (
    <p className={styles.typedUpTally}>
      <b className={styles.headline}>{doneHeadline}</b>
      <span className={styles.tally}>{tallySentence}</span>
    </p>
  );
}
