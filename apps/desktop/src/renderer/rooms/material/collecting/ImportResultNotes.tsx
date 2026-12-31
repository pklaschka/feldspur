import { restoreFromWire } from "@feldspur/core/errors";
import type { ReactNode } from "react";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { ErrorNote } from "../../../errors/index.ts";
import type { ImportedFileWarning, OtherDate, SourceView } from "../../../../shared/api/index.ts";
import type { Collected as CollectOutcome } from "../../../platform/index.ts";
import { LinkButton, Note } from "../../../ui/index.ts";
import { getOpenWarnings, WARNING_TEXT } from "./collectText.ts";
import { MaterialFormatsHelp } from "./MaterialFormatsHelp.tsx";
import { OtherDates } from "./OtherDates.tsx";
import styles from "./ImportResultNotes.module.css";

/**
 * What still needs a look after collecting, in the room “Material” above the devices: files that could not be read
 * and were skipped (each with its reason), files that were taken over although something about them stayed unknown
 * (no time of day, no length) or that the app window cannot show, files of another day than the session's (with the
 * question whether they belong into a session of their own), that collecting was cancelled, or that it failed as a
 * whole. A collecting run that went through without remarks shows nothing here; its message appears at the upper
 * edge. A remark goes once it is settled (a time was entered, the file is kept as context); the rest stays until closed
 * or until the next collecting run starts.
 *
 * @param props.sessionPlainDateString The session's calendar day, “2026-09-14”.
 * @param props.sources The files in the session now: what was settled since is not named any more, and files of another
 *   day that are gone are not asked about.
 * @param props.onClose Takes the note away.
 * @param props.onMoveOtherDateFiles Called with the other day whose files are to go into a session of their own.
 * @param props.onKeepOtherDateFiles Called with the other day whose files stay.
 * @param props.onRetry Collects the given skipped paths again.
 */
export function ImportResultNotes(props: {
  collected: CollectOutcome;
  sessionPlainDateString: string;
  sources: readonly SourceView[];
  onClose: () => void;
  onMoveOtherDateFiles: (otherDate: OtherDate) => void;
  onKeepOtherDateFiles: (otherDate: OtherDate) => void;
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
      <div className={styles.importResultNotes}>
        <ErrorNote error={collected.error} />
        <p className={styles.closeLine}>{closeLink}</p>
      </div>
    );
  }
  if (collected.kind === "cancelled") {
    return <CancelledNote readCount={collected.read} totalCount={collected.total} closeLink={closeLink} />;
  }
  const otherDates = getOtherDatesWithPresentFiles(
    collected.otherDates,
    new Set(props.sources.map((source) => source.id)),
  );
  const openWarnings = getOpenWarnings(collected.warnings, props.sources);
  const hasRemarks = collected.skipped !== null || openWarnings.length > 0;
  if (!hasRemarks && otherDates.length === 0) return null;
  return (
    <div className={styles.importResultNotes}>
      {collected.skipped && (
        <SkippedFiles error={collected.skipped} skippedPaths={collected.skippedPaths} onRetry={props.onRetry} />
      )}
      {openWarnings.length > 0 && <ImportedFileWarnings warnings={openWarnings} />}
      <OtherDates
        otherDates={otherDates}
        sessionPlainDateString={props.sessionPlainDateString}
        onMoveOtherDateFiles={props.onMoveOtherDateFiles}
        onKeepOtherDateFiles={props.onKeepOtherDateFiles}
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
            one={`Eine von ${totalCount} Dateien war gelesen. Beim nächsten Versuch liest Feldspur sie nicht noch einmal.`}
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
function ImportedFileWarnings(props: { warnings: readonly ImportedFileWarning[] }) {
  const { i18n } = useLingui();
  const warnedFileCount = new Set(props.warnings.map((warning) => warning.sourceId)).size;
  // A format the window cannot show is worth a remark, but nothing the file lacks.
  const isSomethingMissing = props.warnings.some((warning) => warning.warningKind !== "notShownInApp");
  const hasFormatWarning = props.warnings.some((warning) => warning.warningKind === "notShownInApp");
  return (
    <Note
      tone="warn"
      role="status"
      actions={hasFormatWarning && <MaterialFormatsHelp />}
      title={
        isSomethingMissing ? (
          <Plural
            comment="Note after collecting, above a list of files with what could not be read about each"
            value={warnedFileCount}
            one="Bei einer Datei fehlt noch etwas."
            other="Bei # Dateien fehlt noch etwas."
          />
        ) : (
          <Plural
            comment="Note after collecting, above a list of files that are complete but in a format the app cannot show"
            value={warnedFileCount}
            one="Hinweis zu einer Datei."
            other="Hinweis zu # Dateien."
          />
        )
      }
    >
      <ul className={styles.warnedFiles}>
        {props.warnings.map((warning) => (
          <li key={`${warning.sourceId} ${warning.warningKind}`}>
            <strong>{warning.fileName}</strong> {i18n._(WARNING_TEXT[warning.warningKind])}
          </li>
        ))}
      </ul>
    </Note>
  );
}

/**
 * The files that were skipped because they could not be read, each with its reason and “Erneut versuchen” (try again).
 */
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

/** The other days with only the files that are still in the session; days without any drop out. */
function getOtherDatesWithPresentFiles(
  otherDates: readonly OtherDate[],
  presentSourceIds: ReadonlySet<string>,
): OtherDate[] {
  return otherDates
    .map((otherDate) => ({
      ...otherDate,
      sourceIds: otherDate.sourceIds.filter((sourceId) => presentSourceIds.has(sourceId)),
    }))
    .filter((otherDate) => otherDate.sourceIds.length > 0);
}
