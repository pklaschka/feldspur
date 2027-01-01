/** UnfoldableText: a text a person wrote, cut after a few lines, with a button that shows all of it. */
import { Trans } from "@lingui/react/macro";
import { useState } from "react";
import { LinkButton } from "../buttons/index.ts";
import { LineClampedText } from "../textParts/index.ts";
import { useOverflows } from "./overflow.ts";
import styles from "./UnfoldableText.module.css";

/** Properties of `UnfoldableText`. */
export interface UnfoldableTextProps {
  /** How many lines are shown at most while the text is folded, from 1. */
  maxLineCount: number;
  /** The text; its own line breaks are kept. */
  text: string;
}

/**
 * A text of unknown length in a place that has room for a few lines. While the place cuts it, “Ganz zeigen” is below
 * it and unfolds it to its full length; “Weniger zeigen” folds it again. A text that fits has no button.
 */
export function UnfoldableText({ maxLineCount, text }: UnfoldableTextProps) {
  const [isUnfolded, setIsUnfolded] = useState(false);
  const [textRef, isCut] = useOverflows<HTMLParagraphElement>();
  const isButtonShown = isCut || isUnfolded;
  return (
    <div className={styles.unfoldableText}>
      {isUnfolded ? (
        <p className={styles.text}>{text}</p>
      ) : (
        <LineClampedText ref={textRef} isParagraph maxLineCount={maxLineCount} className={styles.text}>
          {text}
        </LineClampedText>
      )}
      {isButtonShown && (
        <LinkButton aria-expanded={isUnfolded} onClick={() => setIsUnfolded(!isUnfolded)}>
          {isUnfolded ? (
            <Trans comment="Button below a long text that is shown in full: cuts it after a few lines again">
              Weniger zeigen
            </Trans>
          ) : (
            <Trans comment="Button below a long text that is cut after a few lines: shows all of it">Ganz zeigen</Trans>
          )}
        </LinkButton>
      )}
    </div>
  );
}
