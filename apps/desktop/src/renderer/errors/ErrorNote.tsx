/**
 * Message about an error at the place where it occurred: what is wrong, what can be done and, where it helps, the
 * details to pass on. Takes whatever a `catch`, a query or the router delivers. For an aggregate error, the individual
 * errors are listed below the sentence.
 *
 * Still the bare scaffold like `ui/Placeholder`; the message gets its shape and tones per kind with the building blocks
 * in stage 1 (#251).
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { usePlatform } from "../platform/index.ts";
import { describeError } from "./describe.ts";

/** Shows the sentence, hint and, where it helps, details to copy for a caught error. */
export function ErrorNote(props: { error: unknown }) {
  const { i18n } = useLingui();
  const shown = describeError(props.error, i18n);
  return (
    <div role="alert" data-error-code={shown.code} data-error-kind={shown.kind} className="flex flex-col gap-1">
      <p className="font-medium text-ink">{shown.title}</p>
      {shown.hint && <p className="text-ink-2">{shown.hint}</p>}
      {shown.parts.length > 0 && <Parts parts={shown.parts} />}
      {shown.details && <Details text={shown.details} />}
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
  const platform = usePlatform();
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
  const copy = () =>
    platform.copyText(props.text).then(
      () => setCopied("yes"),
      () => setCopied("failed"),
    );
  return (
    <details className="mt-2 text-sm text-ink-2">
      <summary className="cursor-default">
        <Trans comment="Expandable row below an error message: technical details of the error">Einzelheiten</Trans>
      </summary>
      <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-words font-mono text-xs" tabIndex={0}>
        {props.text}
      </pre>
      <button type="button" className="mt-2 underline" onClick={copy}>
        <Trans comment="Button: copies the technical details of the error to the clipboard">
          Einzelheiten kopieren
        </Trans>
      </button>{" "}
      <span role="status">
        {copied === "yes" && (
          <Trans comment="Confirmation next to the “Einzelheiten kopieren” (copy details) button">Kopiert</Trans>
        )}
        {copied === "failed" && <Trans>Kopieren hat nicht geklappt</Trans>}
      </span>
    </details>
  );
}
