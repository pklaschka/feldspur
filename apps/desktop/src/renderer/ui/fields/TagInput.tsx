/**
 * Field for tags (= „Feld für Marken“), such as the keywords of a dataset: every entry becomes a small mark inside
 * the field. Enter or a comma finishes an entry, Backspace in the empty field takes the last one away, the cross on a
 * mark that one. What is being typed already counts, so “Speichern” (save) loses nothing.
 */
import { useLingui } from "@lingui/react/macro";
import { useRef, useState } from "react";
import { announce } from "../messages/announce.ts";
import { useFieldAttributes } from "./Field.tsx";
import { Icon } from "../Icon.tsx";
import styles from "./TagInput.module.css";
import { cx } from "../cx.ts";
import { FIELD_FRAME } from "./Input.tsx";

/** Properties of `TagInput`. */
export interface TagInputProps {
  /** The entries, including what is still being typed. */
  value: readonly string[];
  onChange: (tags: string[]) => void;
  /** What applies as long as nothing is entered (in the session's details the keywords of the project). */
  placeholder?: string;
  /** Name for screen readers when the field does not sit in a `Field`. */
  "aria-label"?: string;
}

/** A field in which every entry becomes a mark. */
export function TagInput(props: TagInputProps) {
  const fieldAttributes = useFieldAttributes();
  const inputRef = useRef<HTMLInputElement>(null);
  const { tags, typedText, typedTag, typeText, finishTag, removeTag } = useTagEntries(props.value, props.onChange);
  const removeTagAndFocusField = (removedTag: string) => {
    removeTag(removedTag);
    inputRef.current?.focus();
  };
  return (
    // The frame looks like an input; a click into its empty part puts the caret into the field inside.
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- a click into the empty frame moves the caret into the field, which is reachable by keyboard itself
    <div
      className={cx(FIELD_FRAME, styles.tagInput)}
      onMouseDown={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        inputRef.current?.focus();
      }}
    >
      {tags.map((tag) => (
        <Tag key={tag} tagText={tag} onRemove={() => removeTagAndFocusField(tag)} />
      ))}
      <input
        {...fieldAttributes}
        ref={inputRef}
        type="text"
        aria-label={props["aria-label"]}
        value={typedText}
        placeholder={tags.length ? undefined : props.placeholder}
        onChange={(event) => typeText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && typedTag && !event.nativeEvent.isComposing) {
            // Otherwise Enter would save the whole form.
            event.preventDefault();
            finishTag();
          } else if (event.key === "Backspace" && !typedText && tags.length) {
            removeTagAndFocusField(tags.at(-1)!);
          }
        }}
        onBlur={finishTag}
      />
    </div>
  );
}

/** One entry as a mark with its cross. */
function Tag({ tagText, onRemove }: { tagText: string; onRemove: () => void }) {
  const { t } = useLingui();
  return (
    <span className={styles.tag}>
      {/* plain: only cuts a long tag off; the tag around it is the thing itself */}
      <span className={styles.text}>{tagText}</span>
      <button
        type="button"
        aria-label={t({ comment: "Button on a tag; {tagText} is its text", message: `${tagText} entfernen` })}
        onClick={onRemove}
      >
        <Icon name="close" />
      </button>
    </span>
  );
}

/**
 * The marks and what is being typed, and the changes to them: typing, finishing an entry, removing one. Every change
 * reports all entries, what is being typed included, and announces itself to screen readers.
 *
 * @param value The entries as the caller has them, including what is being typed.
 */
function useTagEntries(value: readonly string[], onChange: (tags: string[]) => void) {
  const { t } = useLingui();
  // What is being typed and is no mark yet. It is part of `value` from the first letter on.
  const [typedText, setTypedText] = useState("");
  // Whether what is being typed stands at the end of `value`. Not when it repeats an entry: then `value` holds only
  // the marks, and its last one must not be taken for the typing.
  const [isTypedTextCounted, setIsTypedTextCounted] = useState(false);
  const typedTag = typedText.trim().replace(/\s+/g, " ");
  const tags = isTypedTextCounted && typedTag && value.at(-1) === typedTag ? value.slice(0, -1) : [...value];
  const updateTags = (changedTags: readonly string[], changedTypedText: string) => {
    const reportedTags = splitTags(changedTypedText, changedTags);
    setTypedText(changedTypedText);
    setIsTypedTextCounted(reportedTags.length > changedTags.length);
    onChange(reportedTags);
  };
  const finishTag = () => {
    if (!typedTag) return typedText ? setTypedText("") : undefined;
    const isAdded = splitTags(typedText, tags).length > tags.length;
    announce(
      isAdded
        ? t({ comment: "Screen reader: {typedTag} is the tag just entered", message: `${typedTag} hinzugefügt` })
        : t({ comment: "Screen reader: the tag just typed is already in the list", message: "Schon eingetragen" }),
    );
    updateTags(splitTags(typedText, tags), "");
  };
  const removeTag = (removedTag: string) => {
    announce(t({ comment: "Screen reader: {removedTag} is the tag just removed", message: `${removedTag} entfernt` }));
    updateTags(
      tags.filter((tag) => tag !== removedTag),
      typedText,
    );
  };
  const typeText = (changedTypedText: string) => {
    // A typed or pasted comma: everything before it becomes marks, the rest stays for typing on.
    if (!/[,;\n]/.test(changedTypedText)) return updateTags(tags, changedTypedText);
    const typedParts = changedTypedText.split(/[,;\n]/);
    const restOfTypedText = typedParts.pop() ?? "";
    updateTags(splitTags(typedParts.join(","), tags), restOfTypedText.trimStart());
  };
  return { tags, typedText, typedTag, typeText, finishTag, removeTag };
}

/** Splits typed or pasted text at commas, semicolons and line breaks into clean entries without doubles. */
function splitTags(text: string, existingTags: readonly string[] = []): string[] {
  const cleanTags = [...existingTags];
  for (const tagPart of text.split(/[,;\n]/)) {
    const tag = tagPart.trim().replace(/\s+/g, " ");
    const isDouble = cleanTags.some((cleanTag) => cleanTag.toLocaleLowerCase() === tag.toLocaleLowerCase());
    if (tag && !isDouble) cleanTags.push(tag);
  }
  return cleanTags;
}
