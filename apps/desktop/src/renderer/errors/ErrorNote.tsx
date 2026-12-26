/**
 * Message about an error at the place where it occurred: what is wrong, what can be done and, where it helps, the
 * details to pass on. Takes whatever a `catch`, a query or the router delivers. For an aggregate error, the individual
 * errors are listed below the sentence, each with its hint and, where the caller offers one, a way on.
 *
 * Drawn as a `Note` from `ui`, so an error looks and reads the same in every view. What the person can settle
 * themselves (an input, something still running, a state that changed) is a warning; what failed is an error.
 */
import type { ErrorKind } from "@feldspur/core/errors";
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { type ReactNode, useState } from "react";
import { usePlatform } from "../platform/index.ts";
import { announce, Button, Note, type AnnouncePriority, type NoteProps } from "../ui/index.ts";
import { getShownError } from "./describe.ts";
import styles from "./ErrorNote.module.css";

/** The tone of the note per kind of error: what the person can settle themselves warns, what failed is an error. */
const TONE = {
  input: "warn",
  busy: "warn",
  state: "warn",
  missing: "bad",
  outside: "bad",
  bug: "bad",
} as const satisfies Record<ErrorKind, NoteProps["tone"]>;

/**
 * How copying the details can end, each with the words shown beside the button and said to screen readers, and how
 * urgently they are said.
 */
const COPY_OUTCOMES = {
  /** The details are in the clipboard. */
  copied: {
    text: msg({
      comment: "Confirmation next to the “Einzelheiten kopieren” (copy details) button",
      message: "Kopiert",
    }),
    priority: "normal",
  },
  /** The clipboard refused them. */
  failed: { text: msg`Kopieren hat nicht geklappt`, priority: "high" },
} as const satisfies Record<string, { text: MessageDescriptor; priority: AnnouncePriority }>;

/** How copying the details ended. */
type CopyOutcome = keyof typeof COPY_OUTCOMES;

/**
 * Shows the sentence, hint and, where it helps, details to copy for a caught error.
 *
 * @param props.renderIndividualErrorAction For an aggregate error: a way on behind one individual error (a link),
 *   by its code and its place in the list; nothing for none.
 * @param props.isInsideAlert The note stands in something that is an alert itself; a second one inside it would be read
 *   twice.
 */
export function ErrorNote(props: {
  error: unknown;
  renderIndividualErrorAction?: (code: string, index: number) => ReactNode;
  isInsideAlert?: boolean;
}) {
  const { i18n } = useLingui();
  const shown = getShownError(props.error, i18n);
  return (
    <div data-error-code={shown.code} data-error-kind={shown.kind} className={styles.errorNote}>
      <Note tone={TONE[shown.kind]} role={props.isInsideAlert ? undefined : "alert"} title={shown.title}>
        {shown.hint && <p>{shown.hint}</p>}
        {shown.individualErrors.length > 0 && (
          <IndividualErrors
            individualErrors={shown.individualErrors}
            renderAction={props.renderIndividualErrorAction}
          />
        )}
        {shown.details && <Details text={shown.details} />}
      </Note>
    </div>
  );
}

/** The individual errors of an aggregate error, each with its hint and the way on the caller offers. */
function IndividualErrors(props: {
  individualErrors: ReturnType<typeof getShownError>["individualErrors"];
  renderAction: ((code: string, index: number) => ReactNode) | undefined;
}) {
  const { t } = useLingui();
  return (
    <ul
      className={styles.parts}
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a long list scrolls and must be reachable by keyboard (axe: scrollable-region-focusable)
      tabIndex={0}
      aria-label={t({
        comment: "List below an error message: what exactly did not work",
        message: "Im Einzelnen",
      })}
    >
      {props.individualErrors.map((individualError, individualErrorIndex) => (
        <li key={individualErrorIndex} data-error-code={individualError.code}>
          {individualError.title} {individualError.hint}{" "}
          {props.renderAction?.(individualError.code, individualErrorIndex)}
        </li>
      ))}
    </ul>
  );
}

/** The details for development, folded, with a button that copies them and says how that went. */
function Details(props: { text: string }) {
  const { i18n } = useLingui();
  const platform = usePlatform();
  const [copyOutcome, setCopyOutcome] = useState<CopyOutcome | null>(null);
  const showCopyOutcome = (outcome: CopyOutcome) => {
    setCopyOutcome(outcome);
    announce(i18n._(COPY_OUTCOMES[outcome].text), COPY_OUTCOMES[outcome].priority);
  };
  const copy = () =>
    platform.copyText(props.text).then(
      () => showCopyOutcome("copied"),
      () => showCopyOutcome("failed"),
    );
  return (
    <details className={styles.details}>
      <summary>
        <Trans comment="Expandable row below an error message: technical details of the error">Einzelheiten</Trans>
      </summary>
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- long details scroll and must be reachable by keyboard (axe: scrollable-region-focusable) */}
      <pre tabIndex={0}>{props.text}</pre>
      <div className={styles.copy}>
        <Button size="sm" icon="copy" onClick={copy}>
          <Trans comment="Button: copies the technical details of the error to the clipboard">
            Einzelheiten kopieren
          </Trans>
        </Button>
        {copyOutcome && <p>{i18n._(COPY_OUTCOMES[copyOutcome].text)}</p>}
      </div>
    </details>
  );
}
