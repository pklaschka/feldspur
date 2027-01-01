/**
 * Key figures of the overview: two tables over the chosen sessions, made to be copied into a methods section. The
 * first says what went in, the second what Feldspur exports from it. The tables and their versions for the clipboard
 * (HTML, text, Markdown) are built by `apps/desktop/src/shared/methods-table.ts`; their wording is German until the
 * stage “Englisch”, like the export itself.
 */
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { useState } from "react";
import type { CitationInfo, OverviewSession } from "../../../shared/api/index.ts";
import { ALL_VERSIONS_DOI } from "../../../shared/citation.ts";
import {
  getMaterialTable,
  METHODS_HANDBOOK_URL,
  formatMethodsHtml,
  formatMethodsMarkdown,
  formatMethodsPlainText,
  getOutputTable,
  formatSoftwareLine,
  type MethodsTable,
} from "../../../shared/methods-table.ts";
import { HELP_COMMANDS, useCommandInfo } from "../../commands/index.ts";
import { useErrorToast } from "../../errors/index.ts";
import { usePlatform } from "../../platform/index.ts";
import { Button, cx, LinkButton, Sheet, Table } from "../../ui/index.ts";
import styles from "./Metrics.module.css";

/** What was copied last, for the status line; `failed` when copying did not work, `null` before anything was copied. */
type CopyOutcome = CopyFormat | "failed" | null;

/** The ways to copy the tables. */
const COPY_FORMATS = {
  /** HTML and text, so that a word processor pastes real tables. */
  table: true,
  /** Markdown text. */
  markdown: true,
} as const satisfies Record<string, true>;
type CopyFormat = keyof typeof COPY_FORMATS;

/** A cell with at most this many characters stays on one line; a longer one breaks (`.cell` in the stylesheet). */
const SHORT_CELL_MAX_LENGTH = 24;

/**
 * The sheet “Kennwerte für den Methodenteil” on the overview: two tables over the sessions that have a tick in the
 * field calendar, made to be copied into the methods section of a paper. The first says what went in (sources,
 * durations), the second what Feldspur exports from it. Buttons copy them as tables for a word processor or as
 * Markdown. Without a ticked session the sheet says how to choose one.
 *
 * @param props.sessionCount Number of all sessions of the project.
 * @param props.chosenSessions The sessions with a tick, by date.
 * @param props.citationInfo Version of the app, for the line below the tables that names the software.
 */
export function Metrics(props: {
  sessionCount: number;
  chosenSessions: readonly OverviewSession[];
  citationInfo: CitationInfo;
}) {
  const { t } = useLingui();
  const { chosenSessions, sessionCount, citationInfo } = props;
  const chosenCount = chosenSessions.length;
  const methodsTables = [getMaterialTable([...chosenSessions]), getOutputTable([...chosenSessions])];
  const softwareLine = formatSoftwareLine({
    version: citationInfo.version,
    releasePlainDateString: citationInfo.releasePlainDateString,
    doi: citationInfo.versionDoi?.doi ?? ALL_VERSIONS_DOI,
  });
  const { copyTables, shownCopyOutcome } = useMethodsTablesCopy(chosenSessions, methodsTables, softwareLine);
  return (
    <Sheet
      heading={t({
        comment: "Heading of the key figures on the project overview",
        message: "Kennwerte für den Methodenteil",
      })}
      description={
        chosenCount === sessionCount ? (
          <Plural
            comment="Key figures: below the heading when every session is ticked; #: how many sessions"
            value={sessionCount}
            one="zu einem Einsatz"
            other="zu allen # Einsätzen"
          />
        ) : (
          <Trans comment="Key figures: how many sessions are ticked; {chosenCount} of {sessionCount}">
            zu {chosenCount} von {sessionCount} Einsätzen mit Häkchen
          </Trans>
        )
      }
      actions={<CopyButtons disabled={chosenCount === 0} onCopy={copyTables} />}
    >
      <CopyStatus copyOutcome={shownCopyOutcome} />
      {chosenCount === 0 ? (
        <NoChosenSessionNote />
      ) : (
        <MethodsTables methodsTables={methodsTables} softwareLine={softwareLine} />
      )}
      <MetricsFooter />
    </Sheet>
  );
}

/** The tables of key figures with, below them, the sentence that names the software. */
function MethodsTables(props: { methodsTables: readonly MethodsTable[]; softwareLine: string }) {
  return (
    <div className={styles.metrics}>
      {props.methodsTables.map((methodsTable) => (
        <div key={methodsTable.caption} className={styles.tableWithFootnotes}>
          <MethodsTableView methodsTable={methodsTable} />
          {methodsTable.footnotes.map((footnote) => (
            <p key={footnote} className={styles.footnote}>
              {footnote}
            </p>
          ))}
        </div>
      ))}
      <p className={styles.softwareLine}>{props.softwareLine}</p>
    </div>
  );
}

/** Takes the place of the key figures while no session is ticked, and says what to do. */
function NoChosenSessionNote() {
  return (
    <div className={styles.metrics}>
      <p className={styles.noChosenSessionNote}>
        <Trans>Kein Einsatz hat ein Häkchen. Setz oben im Feldkalender eines, dann stehen hier die Kennwerte.</Trans>
      </p>
    </div>
  );
}

/** The two buttons above the key figures that copy both tables: as Markdown text, or as tables for a word processor. */
function CopyButtons(props: { disabled: boolean; onCopy: (copyFormat: CopyFormat) => void }) {
  return (
    <div className={styles.copyButtons}>
      <Button size="sm" disabled={props.disabled} onClick={() => props.onCopy("markdown")}>
        <Trans comment="Key figures: copies the tables as Markdown text">Als Markdown kopieren</Trans>
      </Button>
      <Button size="sm" icon="copy" disabled={props.disabled} onClick={() => props.onCopy("table")}>
        <Trans comment="Key figures: copies the tables so that a word processor pastes real tables">
          Als Tabelle für Word kopieren
        </Trans>
      </Button>
    </div>
  );
}

/** What the numbers are, the way to the handbook's sample text, and the citation of Feldspur itself. */
function MetricsFooter() {
  const platform = usePlatform();
  const showErrorToast = useErrorToast();
  const citeCommand = useCommandInfo(HELP_COMMANDS.cite);
  return (
    <p className={styles.footer}>
      <Trans>Feldspur zählt und misst den jetzigen Stand im Projekt, es bewertet nicht.</Trans>{" "}
      <LinkButton onClick={() => platform.openCitationLink(METHODS_HANDBOOK_URL).catch(showErrorToast)}>
        <Trans comment="Link below the key figures: opens the handbook's sample text for a methods section in the browser">
          Mustertext im Handbuch
        </Trans>
      </LinkButton>
      {" · "}
      <LinkButton disabled={!citeCommand.active} onClick={citeCommand.run}>
        {citeCommand.label}
      </LinkButton>
    </p>
  );
}

/** Says what was copied; always there, so screen readers hear the change. */
function CopyStatus(props: { copyOutcome: CopyOutcome }) {
  const { copyOutcome } = props;
  return (
    <output
      className={cx(copyOutcome && styles.copyStatus)}
      data-failed={copyOutcome === "failed" || undefined}
      data-visually-hidden={!copyOutcome || undefined}
    >
      {copyOutcome === "table" && (
        <Trans>Kopiert. Einfügen ergibt in Word, LibreOffice und Pages echte Tabellen.</Trans>
      )}
      {copyOutcome === "markdown" && <Trans>Als Markdown kopiert.</Trans>}
      {copyOutcome === "failed" && (
        <Trans>Kopieren hat nicht geklappt. Markiere die Tabellen und kopiere sie von Hand.</Trans>
      )}
    </output>
  );
}

/** One table on screen. What is copied is not this markup but the version from `formatMethodsHtml`. */
function MethodsTableView(props: { methodsTable: MethodsTable }) {
  const { methodsTable } = props;
  return (
    // The caption (“Eingang: Aufzeichnungen aus …”) names the table for screen readers and is included in every copied
    // version; on the page the two tables follow each other without a line between, as in the design.
    <Table caption={methodsTable.caption} captionHidden dense>
      <thead>
        <tr>
          {methodsTable.head.map((columnHeading) => (
            <th key={columnHeading} scope="col">
              {columnHeading}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {/* Rows and cells have no identity beyond their place in the table. */}
        {methodsTable.rows.map((tableRow, rowIndex) => (
          <tr key={rowIndex}>
            {tableRow.map((cellText, columnIndex) => (
              <td
                key={columnIndex}
                className={styles.cell}
                data-short={cellText.length <= SHORT_CELL_MAX_LENGTH || undefined}
              >
                {cellText}
              </td>
            ))}
          </tr>
        ))}
        {methodsTable.rows.length === 0 && (
          <tr>
            <td colSpan={methodsTable.head.length} className={styles.emptyTableCell}>
              <Trans>Nichts auszugeben: Keine Quelle liegt auf der Zeitachse.</Trans>
            </td>
          </tr>
        )}
      </tbody>
    </Table>
  );
}

/**
 * Copying the tables, and what came of the last copy for the status line. The outcome belongs to one choice of
 * sessions: with another choice it is gone.
 *
 * @returns `copyTables` (takes the format) and `shownCopyOutcome`, `null` while nothing was copied for this choice.
 */
function useMethodsTablesCopy(
  chosenSessions: readonly OverviewSession[],
  methodsTables: MethodsTable[],
  softwareLine: string,
) {
  const platform = usePlatform();
  const chosenSessionsKey = chosenSessions.map((session) => session.sessionId).join(" ");
  const [lastCopy, setLastCopy] = useState<{ copyOutcome: CopyOutcome; chosenSessionsKey: string }>({
    copyOutcome: null,
    chosenSessionsKey,
  });
  const copyTables = (copyFormat: CopyFormat) =>
    void (
      copyFormat === "table"
        ? platform.copyTable(
            formatMethodsHtml(methodsTables, softwareLine),
            formatMethodsPlainText(methodsTables, softwareLine),
          )
        : platform.copyText(formatMethodsMarkdown(methodsTables, softwareLine))
    ).then(
      () => setLastCopy({ copyOutcome: copyFormat, chosenSessionsKey }),
      () => setLastCopy({ copyOutcome: "failed", chosenSessionsKey }),
    );
  const shownCopyOutcome = lastCopy.chosenSessionsKey === chosenSessionsKey ? lastCopy.copyOutcome : null;
  return { copyTables, shownCopyOutcome };
}
