/**
 * The field “Bildbeschreibung” of an image, on the photo subject sheet and on the sheet of an image kept as context.
 */
import { useLingui } from "@lingui/react/macro";
import { useEffect, useRef, type ReactNode } from "react";
import { Field, TextArea } from "../../../../ui/index.ts";
import { useIsPlaceHighlighted, useSearchedPlaceSelection, useSearchQueryAt } from "../../textFields/index.ts";
import { DiaryTranscriptionSaveStatus } from "../../diary/index.ts";
import { PreviousPhotoSubjectOffers, type PreviousPhotoSubjectOffersProps } from "./PreviousPhotoSubjectOffers.tsx";
import type { ImageDescriptionDraftHandle } from "./useImageDescriptionDraft.ts";
import styles from "./ImageDescriptionField.module.css";

/** Properties of `ImageDescriptionField`. */
export interface ImageDescriptionFieldProps {
  draftHandle: ImageDescriptionDraftHandle;
  /** What belongs into the field and where the text shows up. */
  hint: ReactNode;
  /** Opening the field puts the cursor at the end of the text; left out, the focus stays where it is. */
  isFocusedOnOpening?: boolean;
  /**
   * The image this description belongs to (for a stack the photo on top): when a search hit leads to it, the field is
   * pointed out for a moment and the word found is selected.
   */
  imageSourceId: string;
  /** The project already holds a description: “Gespeichert” shows before the first own save. */
  hasSavedDescription: boolean;
  /** What the photo before offers, below the field: left out where there is none, `null` for the first photo. */
  previousPhotoSubjectOffers?: Omit<PreviousPhotoSubjectOffersProps, "onTakeOverDescription"> | null;
}

/**
 * What an image shows, in words: a text field of several lines that grows with its text, and below it the save status.
 * Whatever is typed saves itself after a pause and when the field is left; emptied, the image has no description any
 * more.
 */
export function ImageDescriptionField(props: ImageDescriptionFieldProps) {
  const { t } = useLingui();
  const { draftHandle, imageSourceId, previousPhotoSubjectOffers } = props;
  const textRef = useRef<HTMLTextAreaElement>(null);
  const isFocusedOnOpening = props.isFocusedOnOpening ?? false;
  const place = { kind: "imageDescription", imageSourceId } as const;
  const isHighlighted = useIsPlaceHighlighted(place);
  // Syncs the keyboard focus (the page, outside React) with the sheet that just opened: into the text, cursor at its
  // end, so one looks at the picture and types.
  useEffect(() => {
    const text = textRef.current;
    if (!isFocusedOnOpening || !text) return;
    text.focus();
    text.setSelectionRange(text.value.length, text.value.length);
  }, [isFocusedOnOpening]);
  useSearchedPlaceSelection(textRef, useSearchQueryAt(place));
  const takeOverDescription = () => {
    if (previousPhotoSubjectOffers)
      draftHandle.changeText(previousPhotoSubjectOffers.previousPhotoSubject.imageDescription);
    // Into the text, so one can go on typing or straight to the next photo; the cursor lands at its end.
    textRef.current?.focus();
  };
  return (
    <div className={styles.imageDescriptionField}>
      <Field
        label={t({
          comment: "Label of the field for what an image shows, in words, in the room “Transkription”",
          message: "Bildbeschreibung",
        })}
        hint={props.hint}
      >
        <TextArea
          ref={textRef}
          className={styles.text}
          data-highlighted={isHighlighted || undefined}
          value={draftHandle.draft}
          onChange={(event) => draftHandle.changeText(event.target.value)}
          onBlur={() => void draftHandle.saveNow()}
        />
      </Field>
      <div className={styles.status}>
        <DiaryTranscriptionSaveStatus
          saveQueue={draftHandle.saveQueue}
          hasUnsavedChange={draftHandle.hasUnsavedChange}
          hasSavedContent={props.hasSavedDescription}
          onRetry={() => void draftHandle.saveNow()}
        />
      </div>
      {previousPhotoSubjectOffers && (
        <PreviousPhotoSubjectOffers
          {...previousPhotoSubjectOffers}
          onTakeOverDescription={draftHandle.draft.trim() === "" ? takeOverDescription : null}
        />
      )}
    </div>
  );
}
