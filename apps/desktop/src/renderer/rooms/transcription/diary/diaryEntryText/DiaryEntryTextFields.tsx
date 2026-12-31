/**
 * The fields of the right half of the diary transcription sheet: for a context item its title, the choice “Wie viel
 * tippst du ab?”, and the text of the chosen entry mode.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useEffectEvent, useRef, type RefObject } from "react";
import type { DiaryEntryView } from "../../../../../shared/api.ts";
import { Field, TextArea, TextInput } from "../../../../ui/index.ts";
import { useIsPlaceHighlighted, useSearchQueryAt, useSearchedPlaceSelection } from "../../textFields/SearchedText.tsx";
import { countSearchedWordsSideBySide } from "../../../../platform/index.ts";
import { SearchHitInOtherEntryModeNote } from "./SearchHitInOtherEntryModeNote.tsx";
import { useSearchHitInOtherEntryMode } from "./useSearchHitInOtherEntryMode.ts";
import { TEXT_FIELD_BY_DIARY_ENTRY_MODE } from "./diaryEntryDraft.ts";
import { DiaryEntryModeChoice } from "./DiaryEntryModeChoice.tsx";
import { isContextDiaryEntry, isContextTextWithoutScan } from "../progress/diaryTranscriptionOrder.ts";
import type { DiaryEntryDraftHandle } from "./useDiaryEntryDraft.ts";
import styles from "./DiaryEntryTextFields.module.css";

/** Properties of `DiaryEntryTextFields`. */
export interface DiaryEntryTextFieldsProps {
  diaryEntry: DiaryEntryView;
  /** The entry has its place in the session transcript (`isInSessionTranscript`). */
  isInSessionTranscript: boolean;
  draftHandle: DiaryEntryDraftHandle;
}

/**
 * Title (context items only), the choice of the entry mode, and the text field that fills the height. “Kurzform” and
 * “Volltext” are two texts; switching shows the other one and loses nothing. With “Nur Scan” the field gives way to
 * “Kein Text. Der Scan steht für sich.” A context text without a scan has no choice: it is always its full text.
 * Opening puts the focus into the text with the cursor at its end, for a context text that is still empty into its
 * title. A search hit that lies in the entry mode not chosen is shown in a note above the text, whose button chooses
 * that entry mode and selects the words there (`SearchHitInOtherEntryModeNote`). Whatever is typed saves itself after a
 * pause and when the field is left.
 */
export function DiaryEntryTextFields(props: DiaryEntryTextFieldsProps) {
  const { diaryEntry, draftHandle } = props;
  const { draft } = draftHandle;
  const isContext = isContextDiaryEntry(diaryEntry);
  const isTextOnly = isContextTextWithoutScan(diaryEntry);
  const textField = TEXT_FIELD_BY_DIARY_ENTRY_MODE[isTextOnly ? "full" : draft.diaryEntryMode];
  const { titleRef, textRef } = useFocusOnOpening(diaryEntry);
  const place = { kind: "diaryEntry", diaryEntryId: diaryEntry.id } as const;
  const isHighlighted = useIsPlaceHighlighted(place);
  const searchQuery = useSearchQueryAt(place);
  const isSearchedPlaceInTitle =
    isContext && isSearchedPlaceBetterInTitle(draft.title, textField && draft[textField], searchQuery);
  useSearchedPlaceSelection(titleRef, isSearchedPlaceInTitle ? searchQuery : null);
  useSearchedPlaceSelection(textRef, isSearchedPlaceInTitle ? null : searchQuery);
  const { searchHitInOtherEntryMode, changeText, chooseDiaryEntryMode, chooseEntryModeOfSearchHit } =
    useSearchHitInOtherEntryMode(draftHandle, searchQuery, textRef);
  return (
    <div className={styles.diaryEntryTextFields}>
      {isContext && (
        <ContextTitleField
          ref={titleRef}
          title={draft.title}
          onChange={(title) => changeText("title", title)}
          onLeave={() => void draftHandle.saveNow()}
        />
      )}
      {!isTextOnly && (
        <DiaryEntryModeChoice
          diaryEntryMode={draft.diaryEntryMode}
          isInSessionTranscript={props.isInSessionTranscript}
          hasScanFrame={diaryEntry.frames.length > 0}
          onChoose={chooseDiaryEntryMode}
        />
      )}
      {!isTextOnly && searchHitInOtherEntryMode && (
        <SearchHitInOtherEntryModeNote
          searchHit={searchHitInOtherEntryMode}
          onChoose={() => chooseEntryModeOfSearchHit(searchHitInOtherEntryMode)}
        />
      )}
      {textField === null ? (
        <NoTextMessage />
      ) : (
        <DiaryEntryTextArea
          ref={textRef}
          text={draft[textField]}
          isContext={isContext}
          isHighlighted={isHighlighted && searchHitInOtherEntryMode === null}
          onChange={(text) => changeText(textField, text)}
          onLeave={() => void draftHandle.saveNow()}
        />
      )}
    </div>
  );
}

/** The title of a context item, above the choice of the entry mode. */
function ContextTitleField({
  ref,
  title,
  onChange,
  onLeave,
}: {
  ref: RefObject<HTMLInputElement | null>;
  title: string;
  onChange: (title: string) => void;
  onLeave: () => void;
}) {
  const { t } = useLingui();
  return (
    <Field label={t({ comment: "Label of the title field of a context item in its sheet", message: "Titel" })}>
      <TextInput ref={ref} value={title} onChange={(event) => onChange(event.target.value)} onBlur={onLeave} />
    </Field>
  );
}

/** The text of the chosen entry mode; it fills the height, and is tinted for a moment after a jump led to it. */
function DiaryEntryTextArea({
  ref,
  text,
  isContext,
  isHighlighted,
  onChange,
  onLeave,
}: {
  ref: RefObject<HTMLTextAreaElement | null>;
  text: string;
  isContext: boolean;
  isHighlighted: boolean;
  onChange: (text: string) => void;
  onLeave: () => void;
}) {
  const { t } = useLingui();
  const textLabel = isContext
    ? t({ comment: "Name of the text field of a context item in its sheet, read out only", message: "Text" })
    : t({
        comment:
          "Name of the text field of the diary transcription sheet, read out only: the typed-up text of the diary entry",
        message: "Text des Eintrags",
      });
  return (
    <TextArea
      ref={ref}
      className={styles.text}
      aria-label={textLabel}
      data-highlighted={isHighlighted || undefined}
      value={text}
      onChange={(event) => onChange(event.target.value)}
      onBlur={onLeave}
    />
  );
}

/** What stands in the field's place with “Nur Scan”. */
function NoTextMessage() {
  return (
    <p className={styles.noText}>
      <Trans comment="In the place of the text field of the diary transcription sheet while “Nur Scan” is chosen">
        Kein Text. Der Scan steht für sich.
      </Trans>
    </p>
  );
}

/** Puts the focus into the fields as the sheet opens; gives the refs for the title and the text field. */
function useFocusOnOpening(diaryEntry: DiaryEntryView) {
  const titleRef = useRef<HTMLInputElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  // Into the text, cursor at its end, so one types on where the text stops; into the title of a context text nobody has
  // written yet.
  const focusFieldToTypeIn = useEffectEvent(() => {
    const isNewContextText =
      isContextTextWithoutScan(diaryEntry) && diaryEntry.title === "" && diaryEntry.fullText === "";
    if (isNewContextText) return titleRef.current?.focus();
    const text = textRef.current;
    if (!text) return;
    text.focus();
    text.setSelectionRange(text.value.length, text.value.length);
  });
  // Syncs the keyboard focus (the page, outside React) with the sheet that just opened; only then, as it is mounted
  // anew for every entry.
  useEffect(() => focusFieldToTypeIn(), []);
  return { titleRef, textRef };
}

/**
 * Whether the title is the field to select the searched words in: more of them stand side by side there than in the
 * text.
 */
function isSearchedPlaceBetterInTitle(title: string, text: string | null, searchQuery: string | null): boolean {
  if (searchQuery === null) return false;
  return countSearchedWordsSideBySide(title, searchQuery) > countSearchedWordsSideBySide(text ?? "", searchQuery);
}
