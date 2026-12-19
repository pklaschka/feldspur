/**
 * Field for tags (= „Feld für Marken“), such as the keywords of a dataset: every entry becomes a small mark inside
 * the field. Enter or a comma finishes an entry, Backspace in the empty field takes the last one away, the cross on a
 * mark that one. What is being typed already counts, so “Speichern” (save) loses nothing.
 */
import { useLingui } from "@lingui/react/macro";
import { useRef, useState } from "react";
import { announce } from "./announce.ts";
import { useFieldAttributes } from "./Field.tsx";
import { Icon } from "./Icon.tsx";
import styles from "./TagInput.module.css";
import { cx } from "./cx.ts";
import { FIELD_FRAME } from "./Input.tsx";

/** Splits typed or pasted text at commas, semicolons and line breaks into clean entries without doubles. */
function splitTags(text: string, existing: readonly string[] = []): string[] {
  const out = [...existing];
  for (const part of text.split(/[,;\n]/)) {
    const tag = part.trim().replace(/\s+/g, " ");
    if (tag && !out.some((have) => have.toLocaleLowerCase() === tag.toLocaleLowerCase())) out.push(tag);
  }
  return out;
}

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

/** One entry as a mark with its cross. */
function Tag({ tag, onRemove }: { tag: string; onRemove: () => void }) {
  const { t } = useLingui();
  return (
    <span className={styles.tag}>
      <span className={styles.text}>{tag}</span>
      <button
        type="button"
        aria-label={t({ comment: "Button on a tag; {tag} is its text", message: `${tag} entfernen` })}
        onClick={onRemove}
      >
        <Icon name="close" />
      </button>
    </span>
  );
}

/** A field in which every entry becomes a mark. */
// long-function: typing, finishing and removing share one small state; apart they would pass it back and forth
export function TagInput(props: TagInputProps) {
  const { t } = useLingui();
  const field = useFieldAttributes();
  const input = useRef<HTMLInputElement>(null);
  // What is being typed and is no mark yet. It is part of `value` from the first letter on.
  const [typing, setTyping] = useState("");
  // Whether what is being typed stands at the end of `value`. Not when it repeats an entry: then `value` holds only
  // the marks, and its last one must not be taken for the typing.
  const [counted, setCounted] = useState(false);
  const typed = typing.trim().replace(/\s+/g, " ");
  const tags = counted && typed && props.value.at(-1) === typed ? props.value.slice(0, -1) : [...props.value];

  const update = (nextTags: readonly string[], nextTyping: string) => {
    const next = splitTags(nextTyping, nextTags);
    setTyping(nextTyping);
    setCounted(next.length > nextTags.length);
    props.onChange(next);
  };
  const finish = () => {
    if (!typed) return typing ? setTyping("") : undefined;
    const added = splitTags(typing, tags).length > tags.length;
    announce(
      added
        ? t({ comment: "Screen reader: {typed} is the tag just entered", message: `${typed} hinzugefügt` })
        : t({ comment: "Screen reader: the tag just typed is already in the list", message: "Schon eingetragen" }),
    );
    update(splitTags(typing, tags), "");
  };
  const remove = (tag: string) => {
    announce(t({ comment: "Screen reader: {tag} is the tag just removed", message: `${tag} entfernt` }));
    update(
      tags.filter((have) => have !== tag),
      typing,
    );
    input.current?.focus();
  };

  return (
    // The frame looks like an input; a click into its empty part puts the caret into the field inside.
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- a click into the empty frame moves the caret into the field, which is reachable by keyboard itself
    <div
      className={cx(FIELD_FRAME, styles.tagInput)}
      onMouseDown={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        input.current?.focus();
      }}
    >
      {tags.map((tag) => (
        <Tag key={tag} tag={tag} onRemove={() => remove(tag)} />
      ))}
      <input
        {...field}
        ref={input}
        type="text"
        aria-label={props["aria-label"]}
        value={typing}
        placeholder={tags.length ? undefined : props.placeholder}
        onChange={(event) => {
          const text = event.target.value;
          // A typed or pasted comma: everything before it becomes marks, the rest stays for typing on.
          if (!/[,;\n]/.test(text)) return update(tags, text);
          const parts = text.split(/[,;\n]/);
          const rest = parts.pop() ?? "";
          update(splitTags(parts.join(","), tags), rest.trimStart());
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && typed && !event.nativeEvent.isComposing) {
            // Otherwise Enter would save the whole form.
            event.preventDefault();
            finish();
          } else if (event.key === "Backspace" && !typing && tags.length) {
            remove(tags.at(-1)!);
          }
        }}
        onBlur={finish}
      />
    </div>
  );
}
