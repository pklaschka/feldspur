/**
 * Key figures of the overview: two tables over the chosen sessions, made to be copied into a methods section. The
 * first says what went in, the second what Feldspur outputs from it. The tables and their versions for the clipboard
 * (HTML, text, Markdown) are built by `apps/desktop/src/shared/methods-table.ts`; their wording is German until the
 * stage “Englisch”, like the export itself.
 */
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { useState } from "react";
import type { CitationInfo, OverviewSession } from "../../shared/api.ts";
import { ALL_VERSIONS_DOI } from "../../shared/citation.ts";
import {
  getMaterialTable,
  METHODS_HANDBOOK_URL,
  formatMethodsHtml,
  formatMethodsMarkdown,
  formatMethodsPlainText,
  getOutputTable,
  formatSoftwareLine,
  type MethodsTable,
} from "../../shared/methods-table.ts";
import { useErrorToast } from "../errors/index.ts";
import { usePlatform } from "../platform/index.ts";
import { Button, cx, LinkButton, Sheet, Table } from "../ui/index.ts";
import styles from "./Metrics.module.css";

/** The ways to copy the tables. */
const COPY_FORMATS = {
  /** HTML and text, so that a word processor pastes real tables. */
  table: true,
  /** Markdown text. */
  markdown: true,
} as const satisfies Record<string, true>;
type CopyFormat = keyof typeof COPY_FORMATS;

/** What was copied last, for the status line; `failed` when copying did not work. */
type Copied = CopyFormat | "failed" | null;

/**
 * The sheet “Kennwerte für den Methodenteil” on the overview: two tables over the sessions that have a tick in the
 * field calendar, made to be copied into the methods section of a paper. The first says what went in (sources,
 * durations), the second what Feldspur outputs from it. Buttons copy them as tables for a word processor or as
 * Markdown. Without a ticked session the sheet says how to choose one.
 *
 * @param props.sessionCount Number of all sessions of the project.
 * @param props.chosen The sessions with a tick, by date.
 * @param props.citation Version of the app, for the line below the tables that names the software.
 */
export function Metrics(props: { sessionCount: number; chosen: readonly OverviewSession[]; citation: CitationInfo }) {
  const { t } = useLingui();
  const platform = usePlatform();
  const { chosen, sessionCount, citation } = props;
  const chosenCount = chosen.length;
  // The status belongs to one choice of sessions: with another choice it is gone.
  const key = chosen.map((session) => session.sessionId).join(" ");
  const [copied, setCopied] = useState<{ what: Copied; of: string }>({ what: null, of: key });
  const status = copied.of === key ? copied.what : null;
  const tables = [getMaterialTable([...chosen]), getOutputTable([...chosen])];
  const software = formatSoftwareLine({
    version: citation.version,
    released: citation.released,
    doi: citation.versionDoi?.doi ?? ALL_VERSIONS_DOI,
  });
  const copy = (what: CopyFormat) =>
    void (
      what === "table"
        ? platform.copyTable(formatMethodsHtml(tables, software), formatMethodsPlainText(tables, software))
        : platform.copyText(formatMethodsMarkdown(tables, software))
    ).then(
      () => setCopied({ what, of: key }),
      () => setCopied({ what: "failed", of: key }),
    );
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
            one="zu # Einsatz"
            other="zu allen # Einsätzen"
          />
        ) : (
          <Trans comment="Key figures: how many sessions are ticked; {chosenCount} of {sessionCount}">
            zu {chosenCount} von {sessionCount} Einsätzen mit Häkchen
          </Trans>
        )
      }
      actions={<CopyButtons disabled={chosenCount === 0} onCopy={copy} />}
    >
      <CopyStatus copied={status} />
      {chosenCount === 0 ? <NoFigures /> : <Figures tables={tables} software={software} />}
      <Foot />
    </Sheet>
  );
}

/** The tables of key figures with, below them, the sentence that names the software. */
function Figures(props: { tables: readonly MethodsTable[]; software: string }) {
  return (
    <div className={styles.metrics}>
      {props.tables.map((table) => (
        <MethodsTableView key={table.caption} table={table} />
      ))}
      <p className={styles.software}>{props.software}</p>
    </div>
  );
}

/** Stands in the place of the key figures while no session is ticked, and says what to do. */
function NoFigures() {
  return (
    <div className={styles.metrics}>
      <p className={styles.none}>
        <Trans>Kein Einsatz hat ein Häkchen. Setz oben im Feldkalender eines, dann stehen hier die Kennwerte.</Trans>
      </p>
    </div>
  );
}

/** The two buttons above the key figures that copy both tables: as Markdown text, or as tables for a word processor. */
function CopyButtons(props: { disabled: boolean; onCopy: (what: CopyFormat) => void }) {
  return (
    <div className={styles.copy}>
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

/** What the numbers are, and the way to the handbook's sample text. */
function Foot() {
  const platform = usePlatform();
  const showErrorToast = useErrorToast();
  return (
    <p className={styles.foot}>
      <Trans>Feldspur zählt und misst den jetzigen Stand im Projekt, es bewertet nicht.</Trans>{" "}
      <LinkButton onClick={() => platform.openCitationLink(METHODS_HANDBOOK_URL).catch(showErrorToast)}>
        <Trans comment="Link below the key figures: opens the handbook's sample text for a methods section in the browser">
          Mustertext im Handbuch
        </Trans>
      </LinkButton>
    </p>
  );
}

/** Says what was copied; always there, so screen readers hear the change. */
function CopyStatus(props: { copied: Copied }) {
  const { copied } = props;
  return (
    <p
      role="status"
      className={cx(copied && styles.copied)}
      data-failed={copied === "failed" || undefined}
      data-visually-hidden={!copied || undefined}
    >
      {copied === "table" && <Trans>Kopiert. Einfügen ergibt in Word, LibreOffice und Pages echte Tabellen.</Trans>}
      {copied === "markdown" && <Trans>Als Markdown kopiert.</Trans>}
      {copied === "failed" && (
        <Trans>Kopieren hat nicht geklappt. Markiere die Tabellen und kopiere sie von Hand.</Trans>
      )}
    </p>
  );
}

/** One table on screen. What is copied is not this markup but the version from `formatMethodsHtml`. */
function MethodsTableView(props: { table: MethodsTable }) {
  const { table } = props;
  return (
    <Table caption={table.caption} dense>
      <thead>
        <tr>
          {table.head.map((head) => (
            <th key={head} scope="col">
              {head}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {/* Rows and cells have no identity beyond their place in the table. */}
        {table.rows.map((row, at) => (
          <tr key={at}>
            {row.map((cell, column) => (
              <td key={column} className={styles.cell} data-short={cell.length <= 24 || undefined}>
                {cell}
              </td>
            ))}
          </tr>
        ))}
        {table.rows.length === 0 && (
          <tr>
            <td colSpan={table.head.length} className={styles.empty}>
              <Trans>Nichts auszugeben: Keine Quelle liegt auf der Zeitachse.</Trans>
            </td>
          </tr>
        )}
      </tbody>
    </Table>
  );
}
