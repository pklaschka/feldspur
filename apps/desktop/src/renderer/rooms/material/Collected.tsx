import { restoreFromWire } from "@feldspur/core/errors";
import type { ReactNode } from "react";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { ErrorNote, useErrorToast } from "../../errors/index.ts";
import type { OtherDay } from "../../../shared/api.ts";
import type { Collected as CollectOutcome } from "../../platform/index.ts";
import { getHandbookSectionUrl } from "../../../shared/handbook.ts";
import { usePlatform } from "../../platform/index.ts";
import { LinkButton, Note } from "../../ui/index.ts";
import { FORMATS_HANDBOOK_ANCHOR, WARNING_TEXT } from "./collectText.ts";
import { OtherDays } from "./OtherDays.tsx";
import styles from "./Collected.module.css";

/**
 * What still needs a look after collecting, in the room “Material” above the devices: files that could not be read
 * and were skipped (each with its reason), files that were taken over although something about them stayed unknown
 * (no time of day, no length) or that the app window cannot show, files of another day than the session's (with the
 * question whether they belong into a session of their own), that collecting was cancelled, or that it failed as a
 * whole. A collecting run that went through without remarks shows nothing here; its message appears at the upper
 * edge. Stays until closed or until the next collecting run starts.
 *
 * @param props.sessionPlainDateString The session's calendar day, “2026-09-14”.
 * @param props.presentSourceIds Ids of the files in the session now: files of another day that are gone are not asked about.
 * @param props.onClose Takes the note away.
 * @param props.onMoveDay Called with the other day whose files are to go into a session of their own.
 * @param props.onKeepDay Called with the other day whose files stay.
 * @param props.onRetry Collects the given skipped paths again.
 */
export function Collected(props: {
  collected: CollectOutcome;
  sessionPlainDateString: string;
  presentSourceIds: ReadonlySet<string>;
  onClose: () => void;
  onMoveDay: (otherDay: OtherDay) => void;
  onKeepDay: (otherDay: OtherDay) => void;
  onRetry: (skippedPaths: string[]) => void;
}) {
  const { collected } = props;
  const closeLink = (
    <LinkButton onClick={props.onClose}>
      <Trans comment="Link in a note: takes the note away, nothing else changes">Ausblenden</Trans>
    </LinkButton>
  );
  if (collected.kind === "failed") {
    return (
      <div className={styles.collected}>
        <ErrorNote error={collected.error} />
        <p className={styles.closeLine}>{closeLink}</p>
      </div>
    );
  }
  if (collected.kind === "cancelled") {
    return <CancelledNote readCount={collected.read} totalCount={collected.total} closeLink={closeLink} />;
  }
  const otherDays = getOtherDaysWithPresentFiles(collected.otherDays, props.presentSourceIds);
  const hasRemarks = collected.skipped !== null || collected.warnings.length > 0;
  if (!hasRemarks && otherDays.length === 0) return null;
  return (
    <div className={styles.collected}>
      {collected.skipped && (
        <SkippedFiles error={collected.skipped} skippedPaths={collected.skippedPaths} onRetry={props.onRetry} />
      )}
      {collected.warnings.length > 0 && <CollectWarnings warnings={collected.warnings} />}
      <OtherDays
        otherDays={otherDays}
        sessionPlainDateString={props.sessionPlainDateString}
        onMoveDay={props.onMoveDay}
        onKeepDay={props.onKeepDay}
      />
      {/* The question about a day is answered with its own buttons; only remarks are simply put away. */}
      {hasRemarks && <p className={styles.closeLine}>{closeLink}</p>}
    </div>
  );
}

/** The note after a cancelled collecting run: nothing was taken over, and how far reading had come. */
function CancelledNote(props: { readCount: number; totalCount: number; closeLink: ReactNode }) {
  const { readCount, totalCount } = props;
  return (
    <Note
      role="status"
      actions={props.closeLink}
      title={<Trans comment="Note after a cancelled collecting run">Einsammeln abgebrochen, nichts übernommen.</Trans>}
    >
      {totalCount > 0 && (
        <p>
          <Plural
            comment="Note after a cancelled collecting run; #, {totalCount}: counts of files, how many were read of how many"
            value={readCount}
            one={`# von ${totalCount} Dateien war gelesen. Beim nächsten Versuch liest Feldspur sie nicht noch einmal.`}
            other={`# von ${totalCount} Dateien waren gelesen. Beim nächsten Versuch liest Feldspur sie nicht noch einmal.`}
          />
        </p>
      )}
    </Note>
  );
}

/**
 * The files that were taken over although reading could not find out everything, each with what is missing; below
 * them “Welche Formate gehen?” once a file is in a format the app window cannot show.
 */
function CollectWarnings(props: { warnings: Extract<CollectOutcome, { kind: "done" }>["warnings"] }) {
  const { i18n } = useLingui();
  const platform = usePlatform();
  const showErrorToast = useErrorToast();
  const warnedFileCount = new Set(props.warnings.map((warning) => warning.fileName)).size;
  const hasFormatWarning = props.warnings.some((warning) => warning.kind === "notShownInApp");
  return (
    <Note
      tone="warn"
      role="status"
      actions={
        hasFormatWarning && (
          <LinkButton
            onClick={() =>
              platform.openCitationLink(getHandbookSectionUrl(FORMATS_HANDBOOK_ANCHOR)).catch(showErrorToast)
            }
          >
            <Trans comment="Link: opens the handbook's list of file formats in the browser">
              Welche Formate gehen?
            </Trans>
          </LinkButton>
        )
      }
      title={
        <Plural
          comment="Note after collecting, above a list of files with what could not be read about each"
          value={warnedFileCount}
          one="Bei einer Datei fehlt noch etwas."
          other="Bei # Dateien fehlt noch etwas."
        />
      }
    >
      <ul className={styles.warnedFiles}>
        {props.warnings.map((warning) => (
          <li key={`${warning.fileName} ${warning.kind}`}>
            <strong>{warning.fileName}</strong> {i18n._(WARNING_TEXT[warning.kind])}
          </li>
        ))}
      </ul>
    </Note>
  );
}

/** The other days with only the files that are still in the session; days without any drop out. */
function getOtherDaysWithPresentFiles(
  otherDays: readonly OtherDay[],
  presentSourceIds: ReadonlySet<string>,
): OtherDay[] {
  return otherDays
    .map((otherDay) => ({
      ...otherDay,
      sourceIds: otherDay.sourceIds.filter((sourceId) => presentSourceIds.has(sourceId)),
    }))
    .filter((otherDay) => otherDay.sourceIds.length > 0);
}

/** The files that were skipped because they could not be read, each with its reason and “Erneut versuchen” (try again). */
function SkippedFiles(props: {
  error: Extract<CollectOutcome, { kind: "done" }>["skipped"] & object;
  skippedPaths: readonly string[];
  onRetry: (skippedPaths: string[]) => void;
}) {
  const error = restoreFromWire(props.error);
  return (
    <ErrorNote
      error={error}
      renderIndividualErrorAction={(_code, partIndex) => {
        const skippedPath = props.skippedPaths[partIndex];
        return skippedPath === undefined ? null : (
          <LinkButton onClick={() => props.onRetry([skippedPath])}>
            <Trans comment="Link behind a skipped file: collects this file again">Erneut versuchen</Trans>
          </LinkButton>
        );
      }}
    />
  );
}
