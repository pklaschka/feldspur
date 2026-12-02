/**
 * Meldung zu einem Fehler an der Stelle, an der er auftrat: was los ist, was sich tun lässt und, wo es hilft, die
 * Einzelheiten zum Weitergeben. Nimmt, was ein `catch`, eine Abfrage oder der Router liefert.
 *
 * Noch das nackte Gerüst wie `ui/Placeholder`; Gestalt und Töne je Art bekommt die Meldung mit den Bausteinen in
 * Stufe 1 (#251).
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { usePlatform } from "../platform/index.ts";
import { describeError } from "./describe.ts";

/** Zeigt zu einem gefangenen Fehler Satz, Hinweis und, wo es hilft, Einzelheiten zum Kopieren. */
export function ErrorNote(props: { error: unknown }) {
  const { i18n } = useLingui();
  const shown = describeError(props.error, i18n);
  return (
    <div role="alert" data-error-code={shown.code} data-error-kind={shown.kind} className="flex flex-col gap-1">
      <p className="font-medium text-ink">{shown.title}</p>
      {shown.hint && <p className="text-ink-2">{shown.hint}</p>}
      {shown.details && <Details text={shown.details} />}
    </div>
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
        <Trans comment="Aufklappbare Zeile unter einer Fehlermeldung: technische Angaben zum Fehler">
          Einzelheiten
        </Trans>
      </summary>
      <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-words font-mono text-xs" tabIndex={0}>
        {props.text}
      </pre>
      <button type="button" className="mt-2 underline" onClick={copy}>
        <Trans comment="Knopf: kopiert die technischen Angaben zum Fehler in die Zwischenablage">
          Einzelheiten kopieren
        </Trans>
      </button>{" "}
      <span role="status">
        {copied === "yes" && <Trans comment="Bestätigung neben dem Knopf „Einzelheiten kopieren“">Kopiert</Trans>}
        {copied === "failed" && <Trans>Kopieren hat nicht geklappt</Trans>}
      </span>
    </details>
  );
}
