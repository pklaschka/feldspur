/**
 * The note under the citation in “Feldspur zitieren” (`Citation.tsx`): which DOI the citation carries, and the lookup
 * of the DOI of this version on Zenodo with each of its outcomes.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import type { UseMutationResult } from "@tanstack/react-query";
import type { CitationInfo, CitationLookup } from "../../../shared/api/index.ts";
import { ErrorNote, useErrorToast } from "../../errors/index.ts";
import { formatDate } from "../../i18n/index.ts";
import { usePlatform } from "../../platform/index.ts";
import { Button, Note } from "../../ui/index.ts";
import styles from "./CitationLookupNote.module.css";

/** The lookup of this version's DOI on Zenodo. */
export type LookupMutation = UseMutationResult<CitationLookup, Error, void>;

/**
 * The note under the citation: says which DOI the citation carries and offers the lookup on Zenodo; while it runs, a
 * way to cancel it, and after it, what came of it.
 */
export function CitationLookupNote(props: { citationInfo: CitationInfo; lookupMutation: LookupMutation }) {
  const { citationInfo, lookupMutation } = props;
  if (lookupMutation.isPending) return <LookupRunningNote />;
  if (citationInfo.versionDoi) {
    return (
      <VersionDoiNote
        versionDoi={citationInfo.versionDoi}
        versionNumber={citationInfo.version}
        isJustFound={lookupMutation.isSuccess}
      />
    );
  }
  if (lookupMutation.isError) return <ErrorNote error={lookupMutation.error} />;
  const lookUpAgain = () => lookupMutation.mutate();
  if (lookupMutation.data?.state === "offline") return <ZenodoOfflineNote onLookUpAgain={lookUpAgain} />;
  if (lookupMutation.data?.state === "missing") {
    return <VersionMissingNote versionNumber={citationInfo.version} onLookUpAgain={lookUpAgain} />;
  }
  return <LookupOffer versionNumber={citationInfo.version} onLookUp={lookUpAgain} />;
}

/** While Zenodo is asked: says so, with a button that cancels it. */
function LookupRunningNote() {
  const { t } = useLingui();
  const platform = usePlatform();
  const showErrorToast = useErrorToast();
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
}

/**
 * The DOI of this version is in the citation: since when it is known, and the way to its page on Zenodo.
 *
 * @param props.isJustFound Whether the lookup just found it; the note is then announced.
 */
function VersionDoiNote(props: {
  versionDoi: NonNullable<CitationInfo["versionDoi"]>;
  versionNumber: string;
  isJustFound: boolean;
}) {
  const { i18n, t } = useLingui();
  const platform = usePlatform();
  const showErrorToast = useErrorToast();
  const { versionNumber } = props;
  const { url, checkedAt } = props.versionDoi;
  // Stored as a moment in UTC; the day is the one on this computer's calendar at that moment.
  const checkedPlainDateString = Temporal.Instant.from(checkedAt)
    .toZonedDateTimeISO(Temporal.Now.timeZoneId())
    .toPlainDate()
    .toString();
  const checkedDateText = formatDate(checkedPlainDateString, i18n.locale);
  return (
    <Note
      tone="good"
      role={props.isJustFound ? "status" : undefined}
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
      <Trans comment="{checkedDateText}: a calendar day, already formatted">
        Nachgeschlagen am <time dateTime={checkedPlainDateString}>{checkedDateText}</time>. Feldspur merkt sie sich und
        fragt Zenodo nicht noch einmal.
      </Trans>
    </Note>
  );
}

/** Zenodo did not answer: what to check, and the way to ask again. */
function ZenodoOfflineNote(props: { onLookUpAgain: () => void }) {
  const { t } = useLingui();
  return (
    <Note
      tone="warn"
      role="status"
      title={t`Zenodo ist nicht erreichbar.`}
      actions={<LookUpAgainButton onLookUpAgain={props.onLookUpAgain} />}
    >
      {t`Prüfe die Internetverbindung oder versuche es später noch einmal.`} <StillRightSentence />
    </Note>
  );
}

/** The button that asks Zenodo once more. */
function LookUpAgainButton(props: { onLookUpAgain: () => void }) {
  const { t } = useLingui();
  return (
    <Button size="sm" onClick={props.onLookUpAgain}>
      {t({ comment: "Button: asks Zenodo once more for the DOI of this version", message: "Erneut nachschlagen" })}
    </Button>
  );
}

/** The sentence after a lookup without a result: the citation shown is right all the same. */
function StillRightSentence() {
  const { t } = useLingui();
  return t`Das Zitat oben stimmt trotzdem: Es nennt die Version und die DOI für alle Versionen.`;
}

/** Zenodo has no record of this version yet: it takes some minutes after a release, and the way to ask again. */
function VersionMissingNote(props: { versionNumber: string; onLookUpAgain: () => void }) {
  const { t } = useLingui();
  const { versionNumber } = props;
  return (
    <Note
      role="status"
      title={t({
        comment: "Citation: Zenodo has no record of this version yet; {versionNumber}: such as 0.6.0",
        message: `Version ${versionNumber} steht noch nicht auf Zenodo.`,
      })}
      actions={<LookUpAgainButton onLookUpAgain={props.onLookUpAgain} />}
    >
      {t`Nach dem Erscheinen einer Version dauert das einige Minuten.`} <StillRightSentence />
    </Note>
  );
}

/**
 * Before any lookup: the citation carries the DOI for all versions, and the offer to look up the one of this version.
 */
function LookupOffer(props: { versionNumber: string; onLookUp: () => void }) {
  const { t } = useLingui();
  const { versionNumber } = props;
  return (
    <div className={styles.citationLookupNote}>
      <p>
        {t({
          comment: "Citation: offer to look up the DOI of this version; {versionNumber}: such as 0.6.0",
          message: `Diese DOI gilt für alle Versionen. Die DOI genau der Version ${versionNumber} holt Feldspur auf Wunsch von Zenodo.`,
        })}
      </p>
      <Button
        size="sm"
        data-action="lookup"
        tooltip={t`Fragt einmal bei zenodo.org an. Sonst verbindet sich Feldspur mit nichts.`}
        onClick={props.onLookUp}
      >
        {t({
          comment: "Button: asks zenodo.org for the DOI of exactly this version of the app",
          message: "Versions-DOI abrufen",
        })}
      </Button>
    </div>
  );
}
