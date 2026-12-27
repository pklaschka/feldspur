/**
 * The note above the text of the diary transcription sheet for a search hit that lies in the form not chosen.
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useEffect, useEffectEvent } from "react";
import { announce, Button, Note } from "../../../ui/index.ts";
import { SearchedText } from "../SearchedText.tsx";
import type { DiaryEntryTextMode, SearchHitInOtherForm } from "./searchHitInOtherForm.ts";
import styles from "./SearchHitInOtherFormNote.module.css";

/** Per form that has a text, the words of the note when the hit lies in it. */
const NOTE_TEXTS = {
  short: {
    sentence: msg({
      comment:
        "Diary transcription sheet, after a search hit was opened: the word found stands in the summary (choice “Kurzform”) of the entry, but another form is chosen, so the field does not show it; the words around it follow below",
      message: "Der Treffer steht in der Kurzform:",
    }),
    chooseLabel: msg({
      comment:
        "Button in the note about a search hit in the diary transcription sheet: chooses the form “Kurzform”, like the switch above it",
      message: "Kurzform wählen",
    }),
  },
  full: {
    sentence: msg({
      comment:
        "Diary transcription sheet, after a search hit was opened: the word found stands in the full text (choice “Volltext”) of the entry, but another form is chosen, so the field does not show it; the words around it follow below",
      message: "Der Treffer steht im Volltext:",
    }),
    chooseLabel: msg({
      comment:
        "Button in the note about a search hit in the diary transcription sheet: chooses the form “Volltext”, like the switch above it",
      message: "Volltext wählen",
    }),
  },
} as const satisfies Record<DiaryEntryTextMode, { sentence: MessageDescriptor; chooseLabel: MessageDescriptor }>;

/**
 * Says in which form the word found stands, shows it marked in its sentence, and offers to choose that form. The sheet
 * does not change the form by itself: what is chosen stands in the session transcript. Announced as it appears, since
 * the focus is elsewhere.
 *
 * @param props.onChoose Chooses the form that holds the hit.
 */
export function SearchHitInOtherFormNote(props: { searchHit: SearchHitInOtherForm; onChoose: () => void }) {
  const { t } = useLingui();
  const { searchHit } = props;
  const noteTexts = NOTE_TEXTS[searchHit.diaryEntryTextMode];
  // Reads the sentence and the excerpt out.
  const announceSearchHit = useEffectEvent(() => announce(`${t(noteTexts.sentence)} ${searchHit.excerpt}`));
  // Syncs the live region of the page with the hit the note shows.
  useEffect(() => announceSearchHit(), [searchHit.excerpt]);
  return (
    <Note className={styles.searchHitInOtherFormNote} title={t(noteTexts.sentence)}>
      <p className={styles.excerpt}>
        <SearchedText text={searchHit.excerpt} searchedText={searchHit.searchedText} />
      </p>
      <Button size="sm" onClick={props.onChoose}>
        {t(noteTexts.chooseLabel)}
      </Button>
    </Note>
  );
}
