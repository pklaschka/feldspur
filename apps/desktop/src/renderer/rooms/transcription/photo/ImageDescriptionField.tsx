/**
 * The field “Bildbeschreibung” of an image, on the photo sheet and on the sheet of an image kept as context.
 */
import { useLingui } from "@lingui/react/macro";
import { useEffect, useRef, type ReactNode } from "react";
import type { SourceView } from "../../../../shared/api.ts";
import { Field, TextArea } from "../../../ui/index.ts";
import { DiaryTranscriptionSaveStatus } from "../diary/DiaryTranscriptionSaveStatus.tsx";
import { PreviousDescriptionOffer } from "./PreviousDescriptionOffer.tsx";
import { hasImageDescription } from "./photoDescriptionOrder.ts";
import type { ImageDescriptionDraftHandle } from "./useImageDescriptionDraft.ts";
import styles from "./ImageDescriptionField.module.css";

/** Properties of `ImageDescriptionField`. */
export interface ImageDescriptionFieldProps {
  draftHandle: ImageDescriptionDraftHandle;
  /** What belongs into the field and where the text shows up. */
  hint: ReactNode;
  /** Opening the sheet puts the cursor at the end of the text. */
  isFocusedOnOpening?: boolean;
  /** The project already holds a description: “Gespeichert” shows before the first own save. */
  hasSavedDescription: boolean;
  /** The image before this one, whose description is offered while the field is empty. */
  previousImage?: SourceView | null;
}

/**
 * What an image shows, in words: a text field of several lines that grows with its text, and below it how saving
 * stands. Whatever is typed saves itself after a pause and when the field is left; emptied, the image has no
 * description any more. While the field is empty, the description of the image before can be taken over: of several
 * photos of the same thing only the first has to be described.
 */
export function ImageDescriptionField(props: ImageDescriptionFieldProps) {
  const { t } = useLingui();
  const { draftHandle, previousImage } = props;
  const textRef = useRef<HTMLTextAreaElement>(null);
  const isFocusedOnOpening = props.isFocusedOnOpening ?? false;
  // Syncs the keyboard focus (the page, outside React) with the sheet that just opened: into the text, cursor at its
  // end, so one looks at the picture and types.
  useEffect(() => {
    const text = textRef.current;
    if (!isFocusedOnOpening || !text) return;
    text.focus();
    text.setSelectionRange(text.value.length, text.value.length);
  }, [isFocusedOnOpening]);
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
          value={draftHandle.draft}
          onChange={(event) => draftHandle.changeText(event.target.value)}
          onBlur={() => void draftHandle.saveNow()}
        />
      </Field>
      <div className={styles.belowText}>
        {previousImage && hasImageDescription(previousImage) && draftHandle.draft.trim() === "" && (
          <PreviousDescriptionOffer
            previousImage={previousImage}
            onTakeOver={() => {
              draftHandle.changeText(previousImage.imageDescription);
              // Into the text, so one can go on typing or straight to the next photo; the cursor lands at its end.
              textRef.current?.focus();
            }}
          />
        )}
        <div className={styles.status}>
          <DiaryTranscriptionSaveStatus
            saving={draftHandle.saving}
            hasUnsavedChange={draftHandle.hasUnsavedChange}
            hasSavedContent={props.hasSavedDescription}
            onRetry={() => void draftHandle.saveNow()}
          />
        </div>
      </div>
    </div>
  );
}
