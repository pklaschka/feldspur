/**
 * Message about an error at the place where it occurred: what is wrong, what can be done and, where it helps, the
 * details to pass on. Takes whatever a `catch`, a query or the router delivers. For an aggregate error, the individual
 * errors are listed below the sentence, each with its hint and, where the caller offers one, a way on.
 *
 * Drawn as a `Note` from `ui`, so an error looks and reads the same in every view. What the person can settle
 * themselves (an input, something still running, a state that changed) is a warning; what failed is an error.
 */
import type { ErrorKind } from "@feldspur/core/errors";
import { Trans, useLingui } from "@lingui/react/macro";
import { type ReactNode, useState } from "react";
import { usePlatform } from "../platform/index.ts";
import { announce, Button, Note } from "../ui/index.ts";
import { getShownError } from "./describe.ts";
import styles from "./ErrorNote.module.css";

const TONE: Record<ErrorKind, "warn" | "bad"> = {
  input: "warn",
  busy: "warn",
  state: "warn",
  missing: "bad",
  outside: "bad",
  bug: "bad",
};

/**
 * Shows the sentence, hint and, where it helps, details to copy for a caught error.
 *
 * @param props.renderPartAction For an aggregate error: a way on behind one individual error (a link), by its code and its
 *   place in the list; nothing for none.
 */
export function ErrorNote(props: { error: unknown; renderPartAction?: (code: string, index: number) => ReactNode }) {
  const { i18n } = useLingui();
  const shown = getShownError(props.error, i18n);
  return (
    <div data-error-code={shown.code} data-error-kind={shown.kind} className={styles.errorNote}>
      <Note tone={TONE[shown.kind]} role="alert" title={shown.title}>
        {shown.hint && <p>{shown.hint}</p>}
        {shown.parts.length > 0 && <Parts parts={shown.parts} renderAction={props.renderPartAction} />}
        {shown.details && <Details text={shown.details} />}
      </Note>
    </div>
  );
}

/** The individual errors of an aggregate error, each with its hint and the way on the caller offers. */
function Parts(props: {
  parts: ReturnType<typeof getShownError>["parts"];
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
      {props.parts.map((part, i) => (
        <li key={i} data-error-code={part.code}>
          {part.title} {part.hint} {props.renderAction?.(part.code, i)}
        </li>
      ))}
    </ul>
  );
}

function Details(props: { text: string }) {
  const { t } = useLingui();
  const platform = usePlatform();
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
  const copy = () =>
    platform.copyText(props.text).then(
      () => {
        setCopied("yes");
        announce(t({ comment: "Screen reader: the details of an error are now in the clipboard", message: "Kopiert" }));
      },
      () => {
        setCopied("failed");
        announce(t`Kopieren hat nicht geklappt`, "high");
      },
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
        {copied === "yes" && (
          <Trans comment="Confirmation next to the “Einzelheiten kopieren” (copy details) button">Kopiert</Trans>
        )}
        {copied === "failed" && <Trans>Kopieren hat nicht geklappt</Trans>}
      </div>
    </details>
  );
}
