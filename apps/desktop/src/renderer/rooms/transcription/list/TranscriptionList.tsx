import { useLingui } from "@lingui/react/macro";
import { useDeferredValue, useId, type KeyboardEvent } from "react";
import type { SessionView } from "../../../../shared/api.ts";
import { useUnopenedContextTextRemoval } from "../context/unopenedContextTexts.ts";
import { transcription } from "../store.ts";
import type { TranscriptionSubject } from "../subject/subject.ts";
import { ContextSection } from "./ContextSection.tsx";
import { DiarySection } from "./DiarySection.tsx";
import { LIST_ROW_ATTRIBUTE } from "./ListRowLink.tsx";
import { TranscriptSearchField } from "./TranscriptSearchField.tsx";
import { PhotoSection } from "./PhotoSection.tsx";
import { RecordingSection } from "./RecordingSection.tsx";
import { isSearching } from "./transcriptionSearch.ts";
import { SearchHitList } from "./SearchHitList.tsx";
import styles from "./TranscriptionList.module.css";

/** The keys that step through the rows of the list, each with the step in rows. */
const ROW_STEP_BY_KEY = { ArrowUp: -1, ArrowDown: 1 } as const satisfies Record<string, 1 | -1>;

/**
 * The list on the left of the room “Transkription” (262 px, scrolling by itself): the search field, then the sections
 * “Aufnahmen”, “Tagebuch”, “Kontext” and “Fotos”. Every row is a link to a subject of the room; the one that is open
 * is marked. ↑ and ↓ step through the rows, Enter opens one. From two characters in the search field on, the hits
 * take the place of the sections until the field is emptied.
 *
 * @param props.subject What the room shows on the right.
 */
export function TranscriptionList(props: { sessionView: SessionView; subject: TranscriptionSubject }) {
  const { t } = useLingui();
  const { sessionView, subject } = props;
  const transcriptSearchQuery = transcription.useValue((state) => state.transcriptSearchQuery);
  // The search walks every line of the session; deferred, a key press in the field never waits for it.
  const deferredSearchQuery = useDeferredValue(transcriptSearchQuery);
  const headingId = useId();
  // Here, because the list is there as long as the room is.
  useUnopenedContextTextRemoval(sessionView.session.id);
  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- listens to ↑ and ↓ that bubble up from its rows (links); the navigation itself is no control
    <nav className={styles.transcriptionList} aria-labelledby={headingId} onKeyDown={moveFocusWithArrowKeys}>
      {/* The sections' headings are third-level; this one, only for screen readers, is the level above them. */}
      <h2 id={headingId} data-visually-hidden>
        {t({
          comment: "Name of the list on the left of the room “Transkription”, for screen readers",
          message: "Aufnahmen, Tagebuch und Kontext",
        })}
      </h2>
      <TranscriptSearchField />
      {isSearching(deferredSearchQuery) ? (
        <SearchHitList sessionView={sessionView} searchQuery={deferredSearchQuery} />
      ) : (
        <>
          <RecordingSection
            sessionView={sessionView}
            openSourceId={subject.kind === "recording" ? subject.source.id : null}
          />
          <DiarySection
            sessionView={sessionView}
            openDiaryEntryId={subject.kind === "diaryEntry" ? subject.diaryEntry.id : null}
          />
          <ContextSection sessionView={sessionView} subject={subject} />
          <PhotoSection
            sessionView={sessionView}
            openPhotoSubjectId={subject.kind === "photoSubject" ? subject.source.id : null}
          />
        </>
      )}
    </nav>
  );
}

/**
 * ↑ and ↓ on a row move the keyboard focus to the row before or after it, across the sections; with Alt the keys
 * belong to commands (moving a context item).
 */
function moveFocusWithArrowKeys(event: KeyboardEvent<HTMLElement>): void {
  if (event.altKey || event.ctrlKey || event.metaKey || !Object.hasOwn(ROW_STEP_BY_KEY, event.key)) return;
  if (!(event.target instanceof HTMLElement) || !event.target.hasAttribute(LIST_ROW_ATTRIBUTE)) return;
  const rows = [...event.currentTarget.querySelectorAll<HTMLElement>(`[${LIST_ROW_ATTRIBUTE}]`)];
  const nextRow = rows[rows.indexOf(event.target) + ROW_STEP_BY_KEY[event.key as keyof typeof ROW_STEP_BY_KEY]];
  if (!nextRow) return;
  event.preventDefault();
  nextRow.focus();
}
