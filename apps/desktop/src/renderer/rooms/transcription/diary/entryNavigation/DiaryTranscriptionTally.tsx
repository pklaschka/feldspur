/**
 * “Das Tagebuch ist abgetippt.” with its tally, shown below the diary transcription sheet after “Fertig” and announced.
 */
import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import type { SessionView } from "../../../../../shared/api/index.ts";
import { getDiaryTranscriptionTally } from "./diaryTranscriptionTally.ts";
import styles from "./DiaryTranscriptionTally.module.css";

/** What the tally is counted from. */
type TalliedSessionView = Pick<SessionView, "diaryEntries" | "context">;

/**
 * The line that takes the place of “Danach:” once “Fertig” was pressed: “Das Tagebuch ist abgetippt.” and how many
 * entries stand in the session transcript, with text and as scan; context items are counted apart.
 */
export function DiaryTranscriptionTally(props: { sessionView: TalliedSessionView }) {
  const tallySentence = useFormatTallySentence()(props.sessionView);
  const doneHeadline = useDoneHeadline();
  return (
    <p className={styles.diaryTranscriptionTally}>
      <b className={styles.headline}>{doneHeadline}</b>
      <small className={styles.tally}>{tallySentence}</small>
    </p>
  );
}

/** Gives headline and tally of a session's view as one text, for the announcement after “Fertig”. */
export function useFormatDiaryTranscriptionTallyFunction(): (sessionView: TalliedSessionView) => string {
  const doneHeadline = useDoneHeadline();
  const formatTallySentence = useFormatTallySentence();
  return (sessionView) => `${doneHeadline} ${formatTallySentence(sessionView)}`;
}

/** Gives the tally as one sentence: “9 Einträge stehen im Einsatztranskript, 7 mit Text, 2 als Scan.” */
function useFormatTallySentence(): (sessionView: TalliedSessionView) => string {
  const { t } = useLingui();
  return (sessionView) => {
    const { diaryEntryCount, withTextCount, scanOnlyCount, untimedCount, contextCount } =
      getDiaryTranscriptionTally(sessionView);
    const diaryEntriesText = t({
      comment:
        "First part of the tally below the diary transcription sheet once the diary is typed up; followed by “, 7 mit Text, 2 als Scan”",
      message: plural(diaryEntryCount, {
        one: "Ein Eintrag steht im Einsatztranskript",
        other: "# Einträge stehen im Einsatztranskript",
      }),
    });
    const formsText = t({
      comment:
        "Second part of the tally below the diary transcription sheet: how many diary entries stand in the session transcript with a typed text and how many as their scan alone",
      message: `${withTextCount} mit Text, ${scanOnlyCount} als Scan`,
    });
    const contextText =
      contextCount > 0
        ? t({
            comment:
              "Last part of the tally below the diary transcription sheet, only with context items: how many there are",
            message: plural(contextCount, { one: ", dazu ein Kontextstück", other: ", dazu # Kontextstücke" }),
          })
        : "";
    const untimedText =
      untimedCount > 0
        ? t({
            comment:
              "Sentence after the tally below the diary transcription sheet, only if there are entries without a time of day: these do not appear in the session transcript; begins with a space",
            message: plural(untimedCount, {
              one: " Ein Eintrag ohne Uhrzeit fehlt dort.",
              other: " # Einträge ohne Uhrzeit fehlen dort.",
            }),
          })
        : "";
    return `${diaryEntriesText}, ${formsText}${contextText}.${untimedText}`;
  };
}

/** The headline of the tally. */
function useDoneHeadline(): string {
  const { t } = useLingui();
  return t({
    comment: "Headline below the diary transcription sheet after “Fertig”: every diary entry is typed up",
    message: "Das Tagebuch ist abgetippt.",
  });
}
