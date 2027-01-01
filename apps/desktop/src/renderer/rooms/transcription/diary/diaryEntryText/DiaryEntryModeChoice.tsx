/**
 * “Wie viel tippst du ab?” in the diary transcription sheet: the three entry modes of a diary entry in the session
 * transcript.
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import type { DiaryEntryMode } from "../../../../../shared/api/index.ts";
import { Segmented } from "../../../../ui/index.ts";
import { getTableKeys } from "../../../../model/index.ts";
import styles from "./DiaryEntryModeChoice.module.css";

/** What the choice shows for one entry mode. */
interface DiaryEntryModeTexts {
  /** The choice in the switch. */
  label: MessageDescriptor;
  /** The sentence behind the switch: what the session transcript contains with this entry mode. */
  consequence: MessageDescriptor;
}

/** The entry modes in the order of the switch, each with its words. */
const DIARY_ENTRY_MODE_TEXTS = {
  scan: {
    label: msg({
      comment:
        "Choice under “Wie viel tippst du ab?” in the diary transcription sheet: the diary entry stays a scan, no text",
      message: "Nur Scan",
    }),
    consequence: msg({
      comment: "Sentence behind the choice “Nur Scan” in the diary transcription sheet",
      message: "Im Einsatztranskript steht nur der Scan.",
    }),
  },
  short: {
    label: msg({
      comment:
        "Choice under “Wie viel tippst du ab?” in the diary transcription sheet: a summary of the diary entry is typed",
      message: "Kurzform",
    }),
    consequence: msg({
      comment: "Sentence behind the choice “Kurzform” in the diary transcription sheet",
      message: "Die Kurzform steht im Einsatztranskript, der Scan dazu.",
    }),
  },
  full: {
    label: msg({
      comment:
        "Choice under “Wie viel tippst du ab?” in the diary transcription sheet: the whole diary entry is typed up",
      message: "Volltext",
    }),
    consequence: msg({
      comment: "Sentence behind the choice “Volltext” in the diary transcription sheet",
      message: "Der ganze Text steht im Einsatztranskript, dazu der Scan-Ausschnitt.",
    }),
  },
} as const satisfies Record<DiaryEntryMode, DiaryEntryModeTexts>;

/** The sentence behind “Volltext” for an entry without a frame on a scan: there is no scan crop to go with the text. */
const FULL_TEXT_WITHOUT_SCAN_CONSEQUENCE = msg({
  comment:
    "Sentence behind the choice “Volltext” in the diary transcription sheet, for a diary entry that is not framed on a scan",
  message: "Der ganze Text steht im Einsatztranskript.",
});

/** The sentence for an entry without a time, whatever its entry mode. */
const UNTIMED_CONSEQUENCE = msg({
  comment:
    "Sentence behind the choice “Nur Scan”, “Kurzform”, “Volltext” in the diary transcription sheet, for a diary entry that has no time of day",
  message: "Ohne Uhrzeit fehlt der Eintrag im Einsatztranskript.",
});

/**
 * The question “Wie viel tippst du ab?” with the switch [Nur Scan | Kurzform | Volltext] and, behind it, the sentence
 * on what the chosen entry mode puts into the session transcript.
 *
 * @param props.diaryEntryMode The entry mode shown as chosen.
 * @param props.isInSessionTranscript Whether the entry is in the session transcript at all (`isInSessionTranscript`);
 *   if not, the sentence says why.
 * @param props.hasScanFrame Whether the entry is framed on a scan, so that a scan crop goes with its text.
 * @param props.onChoose Called with the entry mode clicked; the sheet saves it at once.
 */
export function DiaryEntryModeChoice(props: {
  diaryEntryMode: DiaryEntryMode;
  isInSessionTranscript: boolean;
  hasScanFrame: boolean;
  onChoose: (diaryEntryMode: DiaryEntryMode) => void;
}) {
  const { t } = useLingui();
  const question = t({
    comment:
      "Question above the text field of the diary transcription sheet, before the choice “Nur Scan”, “Kurzform”, “Volltext”",
    message: "Wie viel tippst du ab?",
  });
  const formConsequence =
    props.diaryEntryMode === "full" && !props.hasScanFrame
      ? FULL_TEXT_WITHOUT_SCAN_CONSEQUENCE
      : DIARY_ENTRY_MODE_TEXTS[props.diaryEntryMode].consequence;
  return (
    <div className={styles.diaryEntryModeChoice}>
      <span className={styles.question} aria-hidden="true">
        {question}
      </span>
      <Segmented
        label={question}
        size="sm"
        value={props.diaryEntryMode}
        onChange={props.onChoose}
        choices={getTableKeys(DIARY_ENTRY_MODE_TEXTS).map((diaryEntryMode) => ({
          value: diaryEntryMode,
          label: t(DIARY_ENTRY_MODE_TEXTS[diaryEntryMode].label),
        }))}
      />
      <small className={styles.consequence}>
        {t(props.isInSessionTranscript ? formConsequence : UNTIMED_CONSEQUENCE)}
      </small>
    </div>
  );
}
