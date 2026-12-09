/**
 * Dialog “Feldspur zitieren” (cite Feldspur, issue #163), opened from the help menu: the finished citation for exactly
 * the running version. At first with the DOI for all versions; the DOI of this version is looked up on Zenodo only on a
 * button press, and the main process remembers it (`apps/desktop/src/main/citation.ts`). The text of the citation comes
 * from `apps/desktop/src/shared/citation.ts`.
 */
import { useLingui } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient, type UseMutationResult } from "@tanstack/react-query";
import { useRef, useState } from "react";
import type { CitationInfo, CitationLookup } from "../../shared/api.ts";
import {
  ALL_VERSIONS_DOI,
  citationParts,
  citationText,
  SOFTWARE_LICENSE,
  type CitationFormat,
  type CitationInput,
} from "../../shared/citation.ts";
import { ErrorNote } from "../errors/index.ts";
import { formatDate } from "../i18n/index.ts";
import { citationQuery, usePlatform } from "../platform/index.ts";
import { Button, Dialog, Note, Segmented } from "../ui/index.ts";
import { HELP_COMMANDS } from "./commands.ts";

type Lookup = UseMutationResult<CitationLookup, Error, void>;

/** The citation dialog; the caller holds whether it is open. */
// long-function: format, copy feedback and the lookup all change the one citation shown
export function Citation(props: { open: boolean; onClose: () => void }) {
  const { t } = useLingui();
  const platform = usePlatform();
  const client = useQueryClient();
  const { data: info } = useQuery(citationQuery(platform));
  const [format, setFormat] = useState<CitationFormat>("apa");
  const [copied, setCopied] = useState<"ok" | "failed" | null>(null);
  const copyButton = useRef<HTMLButtonElement>(null);
  const lookup = useMutation({
    mutationFn: () => platform.lookupCitationDoi(),
    onSuccess: (result) => {
      if (result.state !== "found") return;
      client.setQueryData(citationQuery(platform).queryKey, (old) => old && { ...old, versionDoi: result.versionDoi });
      // What was copied before still carries the DOI for all versions.
      setCopied(null);
      // The button that started the lookup is gone; the next step is to copy.
      copyButton.current?.focus();
    },
  });
  const leave = () => {
    // Leaving cancels a lookup that is still running.
    if (lookup.isPending) void platform.cancelCitationLookup();
    lookup.reset();
    setCopied(null);
    props.onClose();
  };
  // Until the DOI of this version is known, the citation carries the one for all versions.
  const input = info && {
    version: info.version,
    released: info.released,
    doi: info.versionDoi?.doi ?? ALL_VERSIONS_DOI,
  };
  const copy = () => {
    if (!input) return;
    platform.copyText(citationText(format, input)).then(
      () => setCopied("ok"),
      () => setCopied("failed"),
    );
  };
  return (
    <Dialog
      open={props.open}
      onClose={leave}
      size="lg"
      title={t(HELP_COMMANDS.cite.label)}
      description={t`Hast du Material mit Feldspur aufbereitet, nenne das Programm mit der Version, die du verwendet hast.`}
      actions={
        <>
          {/* Always there, so screen readers announce the message; only the text changes. */}
          <span role="status" className={`mr-auto self-center text-[13px] ${copied === "failed" ? "text-bad" : ""}`}>
            {copied === "ok" && t({ comment: "Said after the citation went to the clipboard", message: "Kopiert" })}
            {copied === "failed" && t`Kopieren hat nicht geklappt. Markiere den Text und kopiere ihn von Hand.`}
          </span>
          <Button ref={copyButton} data-autofocus variant="primary" icon="copy" disabled={!input} onClick={copy}>
            {t({ comment: "Button: copies the citation shown above to the clipboard", message: "Zitat kopieren" })}
          </Button>
        </>
      }
    >
      {info && input && (
        <div className="flex flex-col gap-3">
          <Facts info={info} />
          <Segmented
            size="sm"
            className="self-start"
            label={t({ comment: "Name of the choice between citation formats", message: "Format des Zitats" })}
            value={format}
            onChange={(next) => {
              setFormat(next);
              setCopied(null);
            }}
            options={[
              { value: "apa", label: t({ comment: "Citation format; a proper name", message: "APA" }) },
              { value: "bibtex", label: t({ comment: "Citation format; a proper name", message: "BibTeX" }) },
              { value: "doi", label: t({ comment: "Citation format: nothing but the DOI link", message: "Nur DOI" }) },
            ]}
          />
          <CitationText format={format} input={input} exact={info.versionDoi !== null} />
          <LookupNote info={info} lookup={lookup} />
          <p className="text-[13px] text-muted">
            {t`Eine Stelle aus deinem Einsatz zitierst du in der Ausgabe, mit der Montage-ID.`}
          </p>
        </div>
      )}
    </Dialog>
  );
}

/** Version, release date and licence in one row. */
function Facts(props: { info: CitationInfo }) {
  const { i18n, t } = useLingui();
  const facts = [
    [t({ comment: "Citation dialog: label of the app's version number", message: "Version" }), props.info.version],
    [
      t({ comment: "Citation dialog: label of the date this version was released", message: "Erschienen" }),
      formatDate(props.info.released, i18n.locale),
    ],
    [t({ comment: "Citation dialog: label of the software licence", message: "Lizenz" }), SOFTWARE_LICENSE],
  ] as const;
  return (
    <dl className="flex flex-wrap gap-x-8 gap-y-2">
      {facts.map(([label, value]) => (
        <div key={label}>
          <dt className="text-xs font-semibold tracking-wider text-muted uppercase">{label}</dt>
          <dd className="font-semibold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * The citation itself, selectable, with the DOI marked.
 *
 * @param props.exact Whether the DOI is the one of this version; it is then marked in the accent colour.
 */
function CitationText(props: { format: CitationFormat; input: CitationInput; exact: boolean }) {
  return (
    <p
      data-citation
      className={`rounded-lg border border-line bg-panel-2 px-4 py-3 leading-relaxed [overflow-wrap:anywhere] select-text ${
        props.format === "apa" ? "font-serif text-[16px]" : "font-mono text-[13px] whitespace-pre-wrap"
      }`}
    >
      {citationParts(props.format, props.input).map((part) =>
        part.doi ? (
          <mark key={part.text} className={`rounded px-0.5 text-ink ${props.exact ? "bg-accent-soft" : "bg-sunken"}`}>
            {part.text}
          </mark>
        ) : part.italic ? (
          <i key={part.text}>{part.text}</i>
        ) : (
          <span key={part.text}>{part.text}</span>
        ),
      )}
    </p>
  );
}

/** The note under the citation: says which DOI the citation carries and offers the lookup on Zenodo. */
// long-function: one note per outcome of the lookup, each with its own sentence and next step
function LookupNote(props: { info: CitationInfo; lookup: Lookup }) {
  const { i18n, t } = useLingui();
  const platform = usePlatform();
  const { info, lookup } = props;
  const version = info.version;
  const again = (
    <Button size="sm" onClick={() => lookup.mutate()}>
      {t({ comment: "Button: asks Zenodo once more for the DOI of this version", message: "Erneut nachschlagen" })}
    </Button>
  );
  const stillRight = t`Das Zitat oben stimmt trotzdem: Es nennt die Version und die DOI für alle Versionen.`;
  if (lookup.isPending)
    return (
      <Note
        role="status"
        title={t`Feldspur schlägt bei Zenodo nach …`}
        actions={
          <Button size="sm" onClick={() => void platform.cancelCitationLookup()}>
            {t({ comment: "Button: stops the running lookup on Zenodo", message: "Abbrechen" })}
          </Button>
        }
      />
    );
  if (info.versionDoi) {
    const { url, checkedAt } = info.versionDoi;
    const day = formatDate(checkedAt.slice(0, 10), i18n.locale);
    return (
      <Note
        tone="good"
        role={lookup.isSuccess ? "status" : undefined}
        title={t({
          comment: "Citation: the DOI of this version was filled in; {version}: such as 0.6.0",
          message: `DOI von Version ${version} eingesetzt.`,
        })}
        actions={
          <Button size="sm" onClick={() => void platform.openCitationLink(url)}>
            {t({
              comment: "Button: opens the page of this version on zenodo.org in the system's browser",
              message: "Auf Zenodo ansehen",
            })}
          </Button>
        }
      >
        {t({
          comment: "{day}: a calendar day, already formatted",
          message: `Nachgeschlagen am ${day}. Feldspur merkt sie sich und fragt Zenodo nicht noch einmal.`,
        })}
      </Note>
    );
  }
  if (lookup.isError) return <ErrorNote error={lookup.error} />;
  if (lookup.data?.state === "offline")
    return (
      <Note tone="warn" role="status" title={t`Zenodo ist nicht erreichbar.`} actions={again}>
        {t`Prüfe die Internetverbindung oder versuche es später noch einmal.`} {stillRight}
      </Note>
    );
  if (lookup.data?.state === "missing")
    return (
      <Note
        role="status"
        title={t({
          comment: "Citation: Zenodo has no record of this version yet; {version}: such as 0.6.0",
          message: `Version ${version} steht noch nicht auf Zenodo.`,
        })}
        actions={again}
      >
        {t`Nach dem Erscheinen einer Version dauert das einige Minuten.`} {stillRight}
      </Note>
    );
  return (
    <Note
      title={t`Im Zitat steht die DOI für alle Versionen.`}
      actions={
        <Button size="sm" data-action="lookup" onClick={() => lookup.mutate()}>
          {t({
            comment: "Button: asks zenodo.org for the DOI of exactly this version of the app",
            message: "DOI dieser Version nachschlagen",
          })}
        </Button>
      }
    >
      {t({
        comment: "Citation: offer to look up the DOI of this version; {version}: such as 0.6.0",
        message: `Genauer ist die DOI von Version ${version}. Feldspur ruft dafür die Versionsliste von zenodo.org ab. Aus deinem Projekt wird nichts übertragen.`,
      })}
    </Note>
  );
}
