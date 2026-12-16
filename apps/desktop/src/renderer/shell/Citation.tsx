/**
 * Dialog “Feldspur zitieren” (cite Feldspur, issue #163), opened from the help menu: the finished citation for exactly
 * the running version. At first with the DOI for all versions; the DOI of this version is looked up on Zenodo only on a
 * button press, and the main process remembers it (`apps/desktop/src/main/citation.ts`). The text of the citation comes
 * from `apps/desktop/src/shared/citation.ts`.
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient, type UseMutationResult } from "@tanstack/react-query";
import { useRef, useState } from "react";
import type { CitationInfo, CitationLookup } from "../../shared/api.ts";
import {
  ALL_VERSIONS_DOI,
  getCitationParts,
  formatCitation,
  SOFTWARE_LICENSE,
  type CitationFormat,
  type CitationInput,
} from "../../shared/citation.ts";
import { HELP_COMMANDS } from "../commands/index.ts";
import { ErrorNote, useErrorToast } from "../errors/index.ts";
import { formatDate } from "../i18n/index.ts";
import { getCitationQuery, usePlatform } from "../platform/index.ts";
import { Button, Caption, Dialog, Note, Segmented } from "../ui/index.ts";
import styles from "./Citation.module.css";

/** How copying the citation can end, each with the words that say it beside the button. */
const COPY_OUTCOME_TEXTS = {
  /** The citation is in the clipboard. */
  copied: msg({ comment: "Said after the citation went to the clipboard", message: "Kopiert" }),
  /** The clipboard refused it. */
  failed: msg`Kopieren hat nicht geklappt. Markiere den Text und kopiere ihn von Hand.`,
} as const satisfies Record<string, MessageDescriptor>;

/** How copying the citation ended. */
type CopyOutcome = keyof typeof COPY_OUTCOME_TEXTS;

type LookupMutation = UseMutationResult<CitationLookup, Error, void>;

/** The citation dialog; the caller holds whether it is open. */
// long-function: format, copy feedback and the lookup all change the one citation shown
export function Citation(props: { open: boolean; onClose: () => void }) {
  const { t } = useLingui();
  const platform = usePlatform();
  const showErrorToast = useErrorToast();
  const client = useQueryClient();
  const { data: info } = useQuery(getCitationQuery(platform));
  const [format, setFormat] = useState<CitationFormat>("apa");
  const [copyOutcome, setCopyOutcome] = useState<CopyOutcome | null>(null);
  const copyButton = useRef<HTMLButtonElement>(null);
  const lookupMutation = useMutation({
    mutationFn: () => platform.lookupCitationDoi(),
    onSuccess: (result) => {
      if (result.state !== "found") return;
      client.setQueryData(
        getCitationQuery(platform).queryKey,
        (old) => old && { ...old, versionDoi: result.versionDoi },
      );
      // What was copied before still carries the DOI for all versions.
      setCopyOutcome(null);
      // The button that started the lookup is gone; the next step is to copy.
      copyButton.current?.focus();
    },
  });
  const leave = () => {
    // Leaving cancels a lookup that is still running.
    if (lookupMutation.isPending) platform.cancelCitationLookup().catch(showErrorToast);
    lookupMutation.reset();
    setCopyOutcome(null);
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
    platform.copyText(formatCitation(format, input)).then(
      () => setCopyOutcome("copied"),
      () => setCopyOutcome("failed"),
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
          <span role="status" data-failed={copyOutcome === "failed" || undefined} className={styles.copied}>
            {copyOutcome && t(COPY_OUTCOME_TEXTS[copyOutcome])}
          </span>
          <Button ref={copyButton} data-autofocus variant="primary" icon="copy" disabled={!input} onClick={copy}>
            {t({ comment: "Button: copies the citation shown above to the clipboard", message: "Zitat kopieren" })}
          </Button>
        </>
      }
    >
      {info && input && (
        <div className={styles.citation}>
          <Facts info={info} />
          <Segmented
            size="sm"
            className={styles.format}
            label={t({ comment: "Name of the choice between citation formats", message: "Format des Zitats" })}
            value={format}
            onChange={(next) => {
              setFormat(next);
              setCopyOutcome(null);
            }}
            options={[
              { value: "apa", label: t({ comment: "Citation format; a proper name", message: "APA" }) },
              { value: "bibtex", label: t({ comment: "Citation format; a proper name", message: "BibTeX" }) },
              { value: "doi", label: t({ comment: "Citation format: nothing but the DOI link", message: "Nur DOI" }) },
            ]}
          />
          <CitationText format={format} input={input} exact={info.versionDoi !== null} />
          <LookupNote info={info} lookupMutation={lookupMutation} />
          <p className={styles.aside}>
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
    <dl className={styles.facts}>
      {facts.map(([label, value]) => (
        <div key={label}>
          <Caption as="dt">{label}</Caption>
          <dd>{value}</dd>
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
    <p data-citation data-format={props.format} data-exact={props.exact || undefined} className={styles.text}>
      {getCitationParts(props.format, props.input).map((part) =>
        part.doi ? (
          <mark key={part.text}>{part.text}</mark>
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
function LookupNote(props: { info: CitationInfo; lookupMutation: LookupMutation }) {
  const { i18n, t } = useLingui();
  const platform = usePlatform();
  const showErrorToast = useErrorToast();
  const { info, lookupMutation } = props;
  const versionNumber = info.version;
  const again = (
    <Button size="sm" onClick={() => lookupMutation.mutate()}>
      {t({ comment: "Button: asks Zenodo once more for the DOI of this version", message: "Erneut nachschlagen" })}
    </Button>
  );
  const stillRight = t`Das Zitat oben stimmt trotzdem: Es nennt die Version und die DOI für alle Versionen.`;
  if (lookupMutation.isPending)
    return (
      <Note
        role="status"
        title={t`Feldspur schlägt bei Zenodo nach …`}
        actions={
          <Button size="sm" onClick={() => platform.cancelCitationLookup().catch(showErrorToast)}>
            {t({ comment: "Button: stops the running lookup on Zenodo", message: "Abbrechen" })}
          </Button>
        }
      />
    );
  if (info.versionDoi) {
    const { url, checkedAt } = info.versionDoi;
    // Stored as a moment in UTC; the day is the one on this computer's calendar at that moment.
    const checkedPlainDate = Temporal.Instant.from(checkedAt)
      .toZonedDateTimeISO(Temporal.Now.timeZoneId())
      .toPlainDate();
    const checkedDayText = formatDate(checkedPlainDate.toString(), i18n.locale);
    return (
      <Note
        tone="good"
        role={lookupMutation.isSuccess ? "status" : undefined}
        title={t({
          comment: "Citation: the DOI of this version was filled in; {versionNumber}: such as 0.6.0",
          message: `DOI von Version ${versionNumber} eingesetzt.`,
        })}
        actions={
          <Button size="sm" onClick={() => platform.openCitationLink(url).catch(showErrorToast)}>
            {t({
              comment: "Button: opens the page of this version on zenodo.org in the system's browser",
              message: "Auf Zenodo ansehen",
            })}
          </Button>
        }
      >
        {t({
          comment: "{checkedDayText}: a calendar day, already formatted",
          message: `Nachgeschlagen am ${checkedDayText}. Feldspur merkt sie sich und fragt Zenodo nicht noch einmal.`,
        })}
      </Note>
    );
  }
  if (lookupMutation.isError) return <ErrorNote error={lookupMutation.error} />;
  if (lookupMutation.data?.state === "offline")
    return (
      <Note tone="warn" role="status" title={t`Zenodo ist nicht erreichbar.`} actions={again}>
        {t`Prüfe die Internetverbindung oder versuche es später noch einmal.`} {stillRight}
      </Note>
    );
  if (lookupMutation.data?.state === "missing")
    return (
      <Note
        role="status"
        title={t({
          comment: "Citation: Zenodo has no record of this version yet; {versionNumber}: such as 0.6.0",
          message: `Version ${versionNumber} steht noch nicht auf Zenodo.`,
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
        <Button size="sm" data-action="lookup" onClick={() => lookupMutation.mutate()}>
          {t({
            comment: "Button: asks zenodo.org for the DOI of exactly this version of the app",
            message: "DOI dieser Version nachschlagen",
          })}
        </Button>
      }
    >
      {t({
        comment: "Citation: offer to look up the DOI of this version; {versionNumber}: such as 0.6.0",
        message: `Genauer ist die DOI von Version ${versionNumber}. Feldspur ruft dafür die Versionsliste von zenodo.org ab. Aus deinem Projekt wird nichts übertragen.`,
      })}
    </Note>
  );
}
