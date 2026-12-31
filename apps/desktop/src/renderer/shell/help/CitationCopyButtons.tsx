/**
 * What can be done with the citation of Feldspur (`Citation.tsx`): copy it as running text or as a BibTeX entry, and
 * look at the file CITATION.cff, which reference managers and GitHub read.
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useId, useState, type RefObject } from "react";
import citationFileText from "../../../../../../CITATION.cff?raw";
import { formatCitation, type CitationFormat, type CitationInput } from "../../../shared/citation.ts";
import { usePlatform } from "../../platform/index.ts";
import { Button } from "../../ui/index.ts";
import styles from "./CitationCopyButtons.module.css";

/** Copying to the clipboard and how it ended, as `useCopyOutcome` returns it. */
interface CopyOutcomeHandle {
  /** `null` before copying and after `clearCopyOutcome`. */
  copyOutcome: CopyOutcome | null;
  copyText: (text: string) => void;
  clearCopyOutcome: () => void;
}

/** Name of the file at the top of the repository; the same in every language. */
const CITATION_FILE_NAME = "CITATION.cff";

/** How copying the citation can end, each with the words that say it beside the buttons. */
const COPY_OUTCOME_TEXTS = {
  /** The citation is in the clipboard. */
  copied: msg({ comment: "Said after the citation went to the clipboard", message: "Kopiert" }),
  /** The clipboard refused it. */
  failed: msg`Kopieren hat nicht geklappt. Markiere den Text und kopiere ihn von Hand.`,
} as const satisfies Record<string, MessageDescriptor>;

/** How copying the citation ended. */
type CopyOutcome = keyof typeof COPY_OUTCOME_TEXTS;

/**
 * “Zitat kopieren”, “BibTeX kopieren” and “CITATION.cff zeigen”, beside them how copying ended and below them, once
 * asked for, the file.
 *
 * @param props.ref The button “Zitat kopieren”, which takes the focus after a lookup.
 */
export function CitationCopyButtons({
  ref,
  citationInput,
  copyOutcomeHandle,
}: {
  ref: RefObject<HTMLButtonElement | null>;
  citationInput: CitationInput;
  copyOutcomeHandle: CopyOutcomeHandle;
}) {
  const { t } = useLingui();
  const { copyOutcome, copyText } = copyOutcomeHandle;
  const [isFileShown, setIsFileShown] = useState(false);
  const fileId = useId();
  const copyCitation = (citationFormat: CitationFormat) => copyText(formatCitation(citationFormat, citationInput));
  return (
    <div className={styles.citationCopyButtons}>
      <div className={styles.buttons}>
        <Button ref={ref} data-autofocus size="sm" variant="primary" icon="copy" onClick={() => copyCitation("apa")}>
          {t({ comment: "Button: copies the citation shown above to the clipboard", message: "Zitat kopieren" })}
        </Button>
        <Button size="sm" onClick={() => copyCitation("bibtex")}>
          {t({
            comment: "Button: copies the citation as a BibTeX entry; “BibTeX” is a proper name",
            message: "BibTeX kopieren",
          })}
        </Button>
        <Button
          size="sm"
          aria-expanded={isFileShown}
          aria-controls={isFileShown ? fileId : undefined}
          onClick={() => setIsFileShown(!isFileShown)}
        >
          {t({
            comment: "Button: shows the file with the citation details below; “CITATION.cff” is its name",
            message: "CITATION.cff zeigen",
          })}
        </Button>
        {/* Always there, so screen readers announce the message; only the text changes. */}
        <output data-failed={copyOutcome === "failed" || undefined} className={styles.copyOutcome}>
          {copyOutcome && t(COPY_OUTCOME_TEXTS[copyOutcome])}
        </output>
      </div>
      {isFileShown && (
        <pre
          id={fileId}
          role="region"
          aria-label={CITATION_FILE_NAME}
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a scrolling region without controls takes the focus, or the keyboard could not scroll it
          tabIndex={0}
          className={styles.file}
        >
          {citationFileText}
        </pre>
      )}
    </div>
  );
}

/** Copying to the clipboard and how it ended, said beside the buttons until something changes the citation. */
export function useCopyOutcome(): CopyOutcomeHandle {
  const platform = usePlatform();
  const [copyOutcome, setCopyOutcome] = useState<CopyOutcome | null>(null);
  return {
    copyOutcome,
    copyText: (text) =>
      void platform.copyText(text).then(
        () => setCopyOutcome("copied"),
        () => setCopyOutcome("failed"),
      ),
    clearCopyOutcome: () => setCopyOutcome(null),
  };
}
