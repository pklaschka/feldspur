/**
 * Dialog “Feldspur zitieren” (cite Feldspur, issue #163), opened from the help menu: the finished citation for exactly
 * the running version. At first with the DOI for all versions; the DOI of this version is looked up on Zenodo only on a
 * button press, and the main process remembers it (`apps/desktop/src/main/citation.ts`). The text of the citation comes
 * from `apps/desktop/src/shared/citation.ts`.
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type RefObject } from "react";
import type { CitationInfo } from "../../shared/api.ts";
import {
  ALL_VERSIONS_DOI,
  getCitationParts,
  formatCitation,
  SOFTWARE_LICENSE,
  type CitationFormat,
  type CitationInput,
} from "../../shared/citation.ts";
import { HELP_COMMANDS } from "../commands/index.ts";
import { useErrorToast } from "../errors/index.ts";
import { formatDate } from "../i18n/index.ts";
import { getCitationQuery, usePlatform } from "../platform/index.ts";
import { Button, Caption, Dialog, Segmented } from "../ui/index.ts";
import { CitationLookupNote, type LookupMutation } from "./CitationLookupNote.tsx";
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

/**
 * The dialog “Feldspur zitieren”: version, release date and licence, the choice of format, the citation itself, the
 * note on its DOI with the lookup on Zenodo, and “Zitat kopieren”. The caller holds whether it is open.
 */
export function Citation(props: { open: boolean; onClose: () => void }) {
  const { t } = useLingui();
  const platform = usePlatform();
  const showErrorToast = useErrorToast();
  const { data: citationInfo } = useQuery(getCitationQuery(platform));
  const [citationFormat, setCitationFormat] = useState<CitationFormat>("apa");
  const { copyOutcome, setCopyOutcome, copyText } = useCopyOutcome();
  const copyButtonRef = useRef<HTMLButtonElement>(null);
  const lookupMutation = useCitationLookupMutation(() => {
    // What was copied before still carries the DOI for all versions.
    setCopyOutcome(null);
    // The button that started the lookup is gone; the next step is to copy.
    copyButtonRef.current?.focus();
  });
  const leave = () => {
    // Leaving cancels a lookup that is still running.
    if (lookupMutation.isPending) platform.cancelCitationLookup().catch(showErrorToast);
    lookupMutation.reset();
    setCopyOutcome(null);
    props.onClose();
  };
  const citationInput = citationInfo && getCitationInput(citationInfo);
  return (
    <Dialog
      open={props.open}
      onClose={leave}
      size="lg"
      title={t(HELP_COMMANDS.cite.label)}
      description={t`Hast du Material mit Feldspur aufbereitet, nenne das Programm mit der Version, die du verwendet hast.`}
      actions={
        <CopyCitationActions
          ref={copyButtonRef}
          copyOutcome={copyOutcome}
          canCopy={Boolean(citationInput)}
          onCopy={() => citationInput && copyText(formatCitation(citationFormat, citationInput))}
        />
      }
    >
      {citationInfo && citationInput && (
        <CitationContent
          citationInfo={citationInfo}
          citationInput={citationInput}
          citationFormat={citationFormat}
          onCitationFormatChange={(chosenFormat) => {
            setCitationFormat(chosenFormat);
            setCopyOutcome(null);
          }}
          lookupMutation={lookupMutation}
        />
      )}
    </Dialog>
  );
}

/** The body of the dialog: the facts, the choice of format, the citation, the note on its DOI and a hint. */
function CitationContent(props: {
  citationInfo: CitationInfo;
  citationInput: CitationInput;
  citationFormat: CitationFormat;
  onCitationFormatChange: (citationFormat: CitationFormat) => void;
  lookupMutation: LookupMutation;
}) {
  const { t } = useLingui();
  return (
    <div className={styles.citation}>
      <Facts citationInfo={props.citationInfo} />
      <CitationFormatChoice citationFormat={props.citationFormat} onChange={props.onCitationFormatChange} />
      <CitationText
        citationFormat={props.citationFormat}
        citationInput={props.citationInput}
        isExact={props.citationInfo.versionDoi !== null}
      />
      <CitationLookupNote citationInfo={props.citationInfo} lookupMutation={props.lookupMutation} />
      <p
        className={styles.aside}
      >{t`Eine Stelle aus deinem Einsatz zitierst du in der Ausgabe, mit der Montage-ID.`}</p>
    </div>
  );
}

/**
 * Copying to the clipboard and how it ended, said beside the button until something changes the citation.
 *
 * @returns The outcome (`null` before copying), its setter to clear it, and `copyText(text)`.
 */
function useCopyOutcome() {
  const platform = usePlatform();
  const [copyOutcome, setCopyOutcome] = useState<CopyOutcome | null>(null);
  const copyText = (text: string) =>
    void platform.copyText(text).then(
      () => setCopyOutcome("copied"),
      () => setCopyOutcome("failed"),
    );
  return { copyOutcome, setCopyOutcome, copyText };
}

/** What the citation names: version, release date, and the DOI of this version or, until it is known, of all. */
function getCitationInput(citationInfo: CitationInfo): CitationInput {
  return {
    version: citationInfo.version,
    releasePlainDateString: citationInfo.releasePlainDateString,
    doi: citationInfo.versionDoi?.doi ?? ALL_VERSIONS_DOI,
  };
}

/**
 * The foot of the dialog: “Zitat kopieren” and beside it how copying ended.
 *
 * @param props.ref The button “Zitat kopieren”, which takes the focus after a lookup.
 * @param props.copyOutcome How the last copying ended; `null` before it or after the citation changed.
 */
function CopyCitationActions({
  ref,
  copyOutcome,
  canCopy,
  onCopy,
}: {
  ref: RefObject<HTMLButtonElement | null>;
  copyOutcome: CopyOutcome | null;
  canCopy: boolean;
  onCopy: () => void;
}) {
  const { t } = useLingui();
  return (
    <>
      {/* Always there, so screen readers announce the message; only the text changes. */}
      <span role="status" data-failed={copyOutcome === "failed" || undefined} className={styles.copied}>
        {copyOutcome && t(COPY_OUTCOME_TEXTS[copyOutcome])}
      </span>
      <Button ref={ref} data-autofocus variant="primary" icon="copy" disabled={!canCopy} onClick={onCopy}>
        {t({ comment: "Button: copies the citation shown above to the clipboard", message: "Zitat kopieren" })}
      </Button>
    </>
  );
}

/**
 * The lookup of this version's DOI on Zenodo. A found DOI goes into the cached citation info at once.
 *
 * @param onFound Called after a DOI was found and put into the citation.
 */
function useCitationLookupMutation(onFound: () => void): LookupMutation {
  const platform = usePlatform();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => platform.lookupCitationDoi(),
    onSuccess: (citationLookup) => {
      if (citationLookup.state !== "found") return;
      queryClient.setQueryData(
        getCitationQuery(platform).queryKey,
        (cachedCitationInfo) => cachedCitationInfo && { ...cachedCitationInfo, versionDoi: citationLookup.versionDoi },
      );
      onFound();
    },
  });
}

/** The choice between the citation formats APA, BibTeX and the bare DOI link. */
function CitationFormatChoice(props: {
  citationFormat: CitationFormat;
  onChange: (citationFormat: CitationFormat) => void;
}) {
  const { t } = useLingui();
  return (
    <Segmented
      size="sm"
      className={styles.format}
      label={t({ comment: "Name of the choice between citation formats", message: "Format des Zitats" })}
      value={props.citationFormat}
      onChange={props.onChange}
      options={[
        { value: "apa", label: t({ comment: "Citation format; a proper name", message: "APA" }) },
        { value: "bibtex", label: t({ comment: "Citation format; a proper name", message: "BibTeX" }) },
        { value: "doi", label: t({ comment: "Citation format: nothing but the DOI link", message: "Nur DOI" }) },
      ]}
    />
  );
}

/** Version, release date and licence in one row. */
function Facts(props: { citationInfo: CitationInfo }) {
  const { i18n, t } = useLingui();
  const facts = [
    [
      t({ comment: "Citation dialog: label of the app's version number", message: "Version" }),
      props.citationInfo.version,
    ],
    [
      t({
        comment: "Citation dialog: label of the date this version was released",
        message: "Erschienen",
      }),
      formatDate(props.citationInfo.releasePlainDateString, i18n.locale),
    ],
    [t({ comment: "Citation dialog: label of the software licence", message: "Lizenz" }), SOFTWARE_LICENSE],
  ] as const;
  return (
    <dl className={styles.facts}>
      {facts.map(([factLabel, factText]) => (
        <div key={factLabel}>
          <Caption as="dt">{factLabel}</Caption>
          <dd>{factText}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * The citation itself, selectable, with the DOI marked.
 *
 * @param props.isExact Whether the DOI is the one of this version; it is then marked in the accent colour.
 */
function CitationText(props: { citationFormat: CitationFormat; citationInput: CitationInput; isExact: boolean }) {
  return (
    <p data-citation data-format={props.citationFormat} data-exact={props.isExact || undefined} className={styles.text}>
      {getCitationParts(props.citationFormat, props.citationInput).map((citationPart) =>
        citationPart.doi ? (
          <mark key={citationPart.text}>{citationPart.text}</mark>
        ) : citationPart.italic ? (
          <i key={citationPart.text}>{citationPart.text}</i>
        ) : (
          <span key={citationPart.text}>{citationPart.text}</span>
        ),
      )}
    </p>
  );
}
