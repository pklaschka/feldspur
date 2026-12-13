import { restoreFromWire } from "@feldspur/core/errors";
import type { ReactNode } from "react";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { ErrorNote } from "../../errors/index.ts";
import type { OtherDay } from "../../../shared/api.ts";
import type { Collected as Outcome } from "../../platform/index.ts";
import { getHandbookSectionUrl } from "../../../shared/handbook.ts";
import { usePlatform } from "../../platform/index.ts";
import { LinkButton, Note } from "../../ui/index.ts";
import { WARNING_TEXT } from "./collectText.ts";
import { OtherDays } from "./OtherDays.tsx";
import styles from "./Collected.module.css";

/**
 * What still needs a look after collecting, in the room “Material” above the devices: files that could not be read
 * and were skipped (each with its reason), files that were taken over although something about them stayed unknown
 * (no time of day, no length), files of another day than the session's (with the question whether they belong into a
 * session of their own), that collecting was cancelled, or that it failed as a whole. A collecting run that went
 * through without remarks shows nothing here; its message appears at the lower edge. Stays until closed or until
 * the next collecting run starts.
 *
 * @param props.sessionDate The session's calendar day, “2026-09-14”.
 * @param props.presentIds Ids of the files in the session now: files of another day that are gone are not asked about.
 * @param props.onClose Takes the note away.
 * @param props.onMoveDay Called with the other day whose files are to go into a session of their own.
 * @param props.onKeepDay Called with the other day whose files stay.
 * @param props.onRetry Collects the given skipped paths again.
 */
export function Collected(props: {
  collected: Outcome;
  sessionDate: string;
  presentIds: ReadonlySet<string>;
  onClose: () => void;
  onMoveDay: (day: OtherDay) => void;
  onKeepDay: (day: OtherDay) => void;
  onRetry: (paths: string[]) => void;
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
        <p className={styles.close}>{closeLink}</p>
      </div>
    );
  }
  if (collected.kind === "cancelled") {
    return <CancelledNote readCount={collected.read} totalCount={collected.total} closeLink={closeLink} />;
  }
  const otherDays = keepPresent(collected.otherDays, props.presentIds);
  const hasRemarks = collected.skipped !== null || collected.warnings.length > 0;
  if (!hasRemarks && otherDays.length === 0) return null;
  return (
    <div className={styles.collected}>
      {collected.skipped && (
        <SkippedFiles error={collected.skipped} paths={collected.skippedPaths} onRetry={props.onRetry} />
      )}
      {collected.warnings.length > 0 && <Warnings warnings={collected.warnings} />}
      <OtherDays
        days={otherDays}
        sessionDate={props.sessionDate}
        onMoveDay={props.onMoveDay}
        onKeepDay={props.onKeepDay}
      />
      {/* The question about a day is answered with its own buttons; only remarks are simply put away. */}
      {hasRemarks && <p className={styles.close}>{closeLink}</p>}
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
          <Trans comment="Note after a cancelled collecting run; {readCount}, {totalCount}: counts of files">
            {readCount} von {totalCount} Dateien waren gelesen. Beim nächsten Versuch liest Feldspur sie nicht noch
            einmal.
          </Trans>
        </p>
      )}
    </Note>
  );
}

/** The files that were taken over although reading could not find out everything, each with what is missing. */
function Warnings(props: { warnings: Extract<Outcome, { kind: "done" }>["warnings"] }) {
  const { i18n } = useLingui();
  const count = new Set(props.warnings.map((warning) => warning.fileName)).size;
  return (
    <Note
      tone="warn"
      role="status"
      title={
        <Plural
          comment="Note after collecting, above a list of files with what could not be read about each"
          value={count}
          one="Bei # Datei fehlt noch etwas."
          other="Bei # Dateien fehlt noch etwas."
        />
      }
    >
      <ul className={styles.files}>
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
function keepPresent(otherDays: readonly OtherDay[], presentIds: ReadonlySet<string>): OtherDay[] {
  return otherDays
    .map((day) => ({ ...day, sourceIds: day.sourceIds.filter((id) => presentIds.has(id)) }))
    .filter((day) => day.sourceIds.length > 0);
}

/** Handbook section with the formats the app window shows, and how to convert the others. */
const FORMATS_SECTION = "sec-formate";
const FORMAT_NOT_SHOWN = "media/import.formatNotShown";

/**
 * The files that were skipped, each with its reason and a way on: “So geht es” (how to convert) for a format Feldspur
 * cannot show, “Erneut versuchen” (try again) for a file that could not be read; below all of them “Welche Formate
 * gehen?” once a format was the reason.
 *
 * @param props.paths The skipped paths, in the order of the individual errors.
 */
function SkippedFiles(props: {
  error: Extract<Outcome, { kind: "done" }>["skipped"] & object;
  paths: readonly string[];
  onRetry: (paths: string[]) => void;
}) {
  const platform = usePlatform();
  const error = restoreFromWire(props.error);
  const openFormatsSection = () => void platform.openCitationLink(getHandbookSectionUrl(FORMATS_SECTION));
  const hasFormatReason = error.errors.some((part) => part.code === FORMAT_NOT_SHOWN);
  return (
    <ErrorNote
      error={error}
      renderPartAction={(code, index) => {
        if (code === FORMAT_NOT_SHOWN) {
          return (
            <LinkButton onClick={openFormatsSection}>
              <Trans comment="Link behind a skipped file in a format Feldspur cannot show: opens the handbook on converting">
                So geht es
              </Trans>
            </LinkButton>
          );
        }
        const path = props.paths[index];
        return path === undefined ? null : (
          <LinkButton onClick={() => props.onRetry([path])}>
            <Trans comment="Link behind a skipped file: collects this file again">Erneut versuchen</Trans>
          </LinkButton>
        );
      }}
      actions={
        hasFormatReason && (
          <LinkButton onClick={openFormatsSection}>
            <Trans comment="Link: opens the handbook's list of file formats in the browser">
              Welche Formate gehen?
            </Trans>
          </LinkButton>
        )
      }
    />
  );
}
