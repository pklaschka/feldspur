/**
 * The part “Änderungsprotokoll” of “Projekt und Datensatz”: every saved change to the project as a table with its
 * time, the session it concerns, the action and the values before and after, newest first, narrowed to one session
 * and to a search if wished (`ChangeLogFilter.tsx`). For looking things up only; taking something back stays with undo.
 * The whole log can be saved as CSV.
 *
 * The steps are recorded by `packages/core/src/db/history.ts`. Areas, fields and values are named in the UI's language
 * (`i18n/changeLogTexts.ts`); the label a step was recorded with is stored in German and shown as it is.
 */
import type { FieldSession } from "@feldspur/core";
import { Trans, useLingui } from "@lingui/react/macro";
import { keepPreviousData, useInfiniteQuery, useMutation } from "@tanstack/react-query";
import { useSearch } from "@tanstack/react-router";
import { Fragment } from "react";
import type { ChangeLogStep } from "../../../shared/api/index.ts";
import { ErrorNote } from "../../errors/index.ts";
import { formatDateTime, formatStepName } from "../../i18n/index.ts";
import { getChangeLogQuery, usePlatform } from "../../platform/index.ts";
import { Button, LinkButton, SessionDateAndTitle, Sheet, showToast, Table } from "../../ui/index.ts";
import { ChangeLogFilter, getChangeLogSearch } from "./ChangeLogFilter.tsx";
import { ChangeLogStepChanges } from "./ChangeLogStepChanges.tsx";
import { useProject } from "../useProject.ts";
import { WithAside } from "../WithAside.tsx";
import styles from "./ChangeLog.module.css";

/**
 * The part “Änderungsprotokoll” of “Projekt und Datensatz” (design screen `projekt-protokoll`): every saved change to
 * the open project as a table, newest first, each with its time, the session it concerns, what was done and the
 * values before and after (folded in the row); above it chips for the session and a search, in the head a button that
 * saves the whole log as CSV. It is for looking things up only: nothing is taken back here, that stays with undo and
 * the backups. Takes no props: it reads the log of the open project and the filter from the address
 * (`?session=…&query=…`) itself.
 */
export function ChangeLog() {
  const platform = usePlatform();
  const { project } = useProject();
  const changeLogSearch = getChangeLogSearch(useSearch({ strict: false }));
  // While a new filter is asked for, the steps of the last one stay, instead of the list flashing empty.
  const changeLogQuery = useInfiniteQuery({
    ...getChangeLogQuery(platform, { sessionId: changeLogSearch.session, query: changeLogSearch.query }),
    placeholderData: keepPreviousData,
  });
  const changeLogSaveMutation = useChangeLogSaveMutation();
  const steps = changeLogQuery.data?.pages.flat();
  const sessions = project?.sessions ?? [];
  const shownError = changeLogQuery.error ?? changeLogSaveMutation.error;
  return (
    <WithAside
      asideLayout="belowTable"
      aside={<ChangeLogPurposeNote />}
      note={<Trans>Hier wird nichts zurückgenommen. Dafür gibt es Rückgängig und die Sicherungen.</Trans>}
    >
      <Sheet
        heading={<Trans comment="Heading of the change log of a project">Änderungsprotokoll</Trans>}
        description={
          <Trans>
            Jede Änderung am Projekt, die neueste oben, mit den Werten vorher und nachher. Es geht mit jeder Ausgabe
            mit.
          </Trans>
        }
        actions={
          <Button size="sm" disabled={changeLogSaveMutation.isPending} onClick={() => changeLogSaveMutation.mutate()}>
            <Trans comment="Button that saves the whole change log as a CSV file; a file dialog asks where">
              Als CSV speichern…
            </Trans>
          </Button>
        }
      >
        <div className={styles.changeLog}>
          <ChangeLogFilter search={changeLogSearch} sessions={sessions} />
          {shownError && <ErrorNote error={shownError} />}
          <EmptyChangeLogStatus
            isEmpty={steps?.length === 0}
            isFiltered={Boolean(changeLogSearch.session || changeLogSearch.query)}
          />
          {steps && steps.length > 0 && <ChangeLogTable steps={steps} sessions={sessions} />}
          {changeLogQuery.hasNextPage && (
            <p>
              <LinkButton
                disabled={changeLogQuery.isFetchingNextPage}
                onClick={() => void changeLogQuery.fetchNextPage()}
              >
                <Trans comment="Button below the change log that loads older steps">Frühere Einträge zeigen</Trans>
              </LinkButton>
            </p>
          )}
        </div>
      </Sheet>
    </WithAside>
  );
}

/** The steps as a table: when, which session, what was done, and the changes, folded in the last column. */
function ChangeLogTable(props: { steps: readonly ChangeLogStep[]; sessions: readonly FieldSession[] }) {
  const { t } = useLingui();
  return (
    <Table
      className={styles.stepTable}
      stacksWhereNarrow
      captionHidden
      caption={t({
        comment: "Change log: name of the table for screen readers",
        message: "Änderungsprotokoll, neueste zuerst",
      })}
    >
      <thead>
        <tr>
          <th className={styles.timeColumn}>
            <Trans comment="Change log: column with the moment of a step">Wann</Trans>
          </th>
          <th className={styles.sessionColumn}>
            <Trans comment="Change log: column with the sessions a step concerns">Einsatz</Trans>
          </th>
          <th className={styles.stepLabelColumn}>
            <Trans comment="Change log: column with what was done in a step">Was</Trans>
          </th>
          <th>
            <Trans comment="Change log: column with the changed values of a step, folded">Änderung</Trans>
          </th>
        </tr>
      </thead>
      <tbody>
        {props.steps.map((step) => (
          <ChangeLogStepRow key={step.stepNumber} changeLogStep={step} sessions={props.sessions} />
        ))}
      </tbody>
    </Table>
  );
}

/**
 * Says that the log has no steps, or none that fit the filter, as a status for screen readers; stays in place, empty,
 * while there are steps.
 */
function EmptyChangeLogStatus(props: { isEmpty: boolean; isFiltered: boolean }) {
  return (
    <p role="status" className={styles.emptyChangeLogStatus}>
      {props.isEmpty &&
        (props.isFiltered ? (
          <Trans>Kein Schritt passt dazu.</Trans>
        ) : (
          <Trans>Noch keine Änderungen. Der erste Schritt im Projekt steht dann hier.</Trans>
        ))}
    </p>
  );
}

/** The box beside the list: what the log is for. */
function ChangeLogPurposeNote() {
  return (
    <Sheet
      quiet
      heading={<Trans comment="Heading of the note on what the change log is for">Wozu das Protokoll</Trans>}
    >
      <p>
        <Trans>
          Es macht nachvollziehbar, wie aus dem Rohmaterial das Einsatztranskript wurde: welche Uhr wann korrigiert,
          welcher Widerspruch wie entschieden wurde.
        </Trans>
      </p>
    </Sheet>
  );
}

/** One step as a row of the table; the last cell opens to show what the step changed. */
function ChangeLogStepRow(props: { changeLogStep: ChangeLogStep; sessions: readonly FieldSession[] }) {
  const { i18n } = useLingui();
  const { changeLogStep } = props;
  return (
    <tr>
      <th scope="row" className={styles.stepTime}>
        <time dateTime={changeLogStep.at}>{formatDateTime(changeLogStep.at, i18n.locale, true)}</time>
      </th>
      <td className={styles.session}>
        <SessionNames sessionIds={changeLogStep.sessionIds} sessions={props.sessions} />
      </td>
      {/* Steps without a label of their own (collecting, audio sync) are named after what they changed. */}
      <td data-stacked="line" className={styles.stepLabel} data-derived={!changeLogStep.label || undefined}>
        {formatStepName(changeLogStep, i18n)}
      </td>
      <td data-stacked="line">
        <ChangeLogStepChanges changes={changeLogStep.changes} />
      </td>
    </tr>
  );
}

/**
 * The sessions a step concerns, as the log names them: date and name (“14.09. Wochenmarkt”), “Projekt” for a step on
 * the whole project.
 */
function SessionNames(props: { sessionIds: readonly string[]; sessions: readonly FieldSession[] }) {
  if (props.sessionIds.length === 0)
    return <Trans comment="Change log: the step concerns the whole project, not one session">Projekt</Trans>;
  return props.sessionIds.map((sessionId, sessionIndex) => {
    const session = props.sessions.find((candidate) => candidate.id === sessionId);
    return (
      <Fragment key={sessionId}>
        {sessionIndex > 0 && ", "}
        {session ? (
          <SessionDateAndTitle session={session} />
        ) : (
          <Trans comment="Change log: the step concerns a session deleted since">gelöschter Einsatz</Trans>
        )}
      </Fragment>
    );
  });
}

/** Saves the whole log as CSV, asked where with the system's dialog, and says where it went. */
function useChangeLogSaveMutation() {
  const { t } = useLingui();
  const platform = usePlatform();
  return useMutation({
    mutationFn: () => platform.exportChangeLog(),
    // A cancelled file dialog returns null; then nothing was saved and nothing is said.
    onSuccess: (savedPath) =>
      savedPath &&
      showToast({
        text: t({
          comment: "Message after the change log was saved; {savedPath}: path of the file",
          message: `Gespeichert: ${savedPath}`,
        }),
      }),
  });
}
