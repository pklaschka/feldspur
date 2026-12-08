/**
 * Message about an error at the place where it occurred: what is wrong, what can be done and, where it helps, the
 * details to pass on. Takes whatever a `catch`, a query or the router delivers. For an aggregate error, the individual
 * errors are listed below the sentence.
 *
 * Drawn as a `Note` from `ui`, so an error looks and reads the same in every view. What the person can settle
 * themselves (an input, something still running, a state that changed) is a warning; what failed is an error.
 */
import type { ErrorKind } from "@feldspur/core/errors";
import { Trans, useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { usePlatform } from "../platform/index.ts";
import { announce, Button, Note } from "../ui/index.ts";
import { describeError } from "./describe.ts";

const TONE: Record<ErrorKind, "warn" | "bad"> = {
  input: "warn",
  busy: "warn",
  state: "warn",
  missing: "bad",
  outside: "bad",
  bug: "bad",
};

/** Shows the sentence, hint and, where it helps, details to copy for a caught error. */
export function ErrorNote(props: { error: unknown }) {
  const { i18n } = useLingui();
  const shown = describeError(props.error, i18n);
  return (
    <div data-error-code={shown.code} data-error-kind={shown.kind}>
      <Note tone={TONE[shown.kind]} role="alert" title={shown.title}>
        {shown.hint && <p className="text-ink-2">{shown.hint}</p>}
        {shown.parts.length > 0 && <Parts parts={shown.parts} />}
        {shown.details && <Details text={shown.details} />}
      </Note>
    </div>
  );
}

function Parts(props: { parts: ReturnType<typeof describeError>["parts"] }) {
  const { t } = useLingui();
  return (
    <ul
      className="mt-1 flex max-h-40 list-disc flex-col gap-0.5 overflow-auto pl-5 text-sm text-ink-2"
      tabIndex={0}
      aria-label={t({
        comment: "List below an error message: what exactly did not work",
        message: "Im Einzelnen",
      })}
    >
      {props.parts.map((part, i) => (
        <li key={i} data-error-code={part.code}>
          {part.title}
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
    <details className="mt-2 text-sm text-ink-2">
      <summary className="cursor-default">
        <Trans comment="Expandable row below an error message: technical details of the error">Einzelheiten</Trans>
      </summary>
      <pre
        className="mt-2 max-h-48 overflow-auto rounded-md bg-panel/60 p-2 font-mono text-xs break-words whitespace-pre-wrap"
        tabIndex={0}
      >
        {props.text}
      </pre>
      <div className="mt-2 flex items-center gap-2.5">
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
