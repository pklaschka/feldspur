/**
 * Dialog “Feldspur zitieren” (cite Feldspur, issue #163), opened from the help menu and from “Zitieren” in the bar: the
 * finished citation for exactly the running version (design screen `zitieren`). At first with the DOI for all versions;
 * the DOI of this version is looked up on Zenodo only on a button press, and the main process remembers it
 * (`apps/desktop/src/main/project/citation.ts`). The text of the citation comes from `apps/desktop/src/shared/citation.ts`.
 */
import { useLingui } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment, useRef } from "react";
import type { CitationInfo } from "../../../shared/api/index.ts";
import { ALL_VERSIONS_DOI, getCitationParts, type CitationInput } from "../../../shared/citation.ts";
import { HELP_COMMANDS } from "../../commands/index.ts";
import { useErrorToast } from "../../errors/index.ts";
import { getCitationQuery, usePlatform } from "../../platform/index.ts";
import { Dialog } from "../../ui/index.ts";
import { CitationCopyButtons, useCopyOutcome } from "./CitationCopyButtons.tsx";
import { CitationLookupNote, type LookupMutation } from "./CitationLookupNote.tsx";
import styles from "./Citation.module.css";

/**
 * The dialog “Feldspur zitieren”: the citation, the buttons that copy it and show the file CITATION.cff, and which DOI
 * it carries with the lookup on Zenodo. The caller holds whether it is open.
 */
export function Citation(props: { open: boolean; onClose: () => void }) {
  const { t } = useLingui();
  const platform = usePlatform();
  const showErrorToast = useErrorToast();
  const { data: citationInfo } = useQuery(getCitationQuery(platform));
  const copyOutcomeHandle = useCopyOutcome();
  const copyButtonRef = useRef<HTMLButtonElement>(null);
  const lookupMutation = useCitationLookupMutation(() => {
    // What was copied before still carries the DOI for all versions.
    copyOutcomeHandle.clearCopyOutcome();
    // The button that started the lookup is gone; the next step is to copy.
    copyButtonRef.current?.focus();
  });
  const leave = () => {
    // Leaving cancels a lookup that is still running.
    if (lookupMutation.isPending) platform.cancelCitationLookup().catch(showErrorToast);
    lookupMutation.reset();
    copyOutcomeHandle.clearCopyOutcome();
    props.onClose();
  };
  const citationInput = citationInfo && getCitationInput(citationInfo);
  return (
    <Dialog
      className={styles.citation}
      open={props.open}
      onClose={leave}
      size="wide"
      title={t(HELP_COMMANDS.cite.label)}
    >
      {citationInfo && citationInput && (
        <>
          <CitationText citationInput={citationInput} isExact={citationInfo.versionDoi !== null} />
          <CitationCopyButtons
            ref={copyButtonRef}
            citationInput={citationInput}
            copyOutcomeHandle={copyOutcomeHandle}
          />
          <div className={styles.lookup}>
            <CitationLookupNote citationInfo={citationInfo} lookupMutation={lookupMutation} />
          </div>
          <p
            className={styles.aside}
          >{t`Eine Stelle aus deinem Einsatz zitierst du in der Ausgabe, mit der Montage-ID.`}</p>
        </>
      )}
    </Dialog>
  );
}

/**
 * The citation itself, selectable, with the DOI marked.
 *
 * @param props.isExact Whether the DOI is the one of this version; it is then marked in the accent color.
 */
function CitationText(props: { citationInput: CitationInput; isExact: boolean }) {
  return (
    <p data-citation data-exact={props.isExact || undefined} className={styles.text}>
      {getCitationParts("apa", props.citationInput).map((citationPart) =>
        citationPart.doi ? (
          <mark key={citationPart.text}>{citationPart.text}</mark>
        ) : citationPart.italic ? (
          <i key={citationPart.text}>{citationPart.text}</i>
        ) : (
          <Fragment key={citationPart.text}>{citationPart.text}</Fragment>
        ),
      )}
    </p>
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

/** What the citation names: version, release date, and the DOI of this version or, until it is known, of all. */
function getCitationInput(citationInfo: CitationInfo): CitationInput {
  return {
    version: citationInfo.version,
    releasePlainDateString: citationInfo.releasePlainDateString,
    doi: citationInfo.versionDoi?.doi ?? ALL_VERSIONS_DOI,
  };
}
