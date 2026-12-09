/**
 * The part “Änderungsprotokoll” of “Projekt und Datensatz”: every saved change to the project with its time, the
 * action and the values before and after, newest first. For looking things up only; taking something back stays with
 * undo. The whole log can be saved as CSV.
 *
 * The steps are recorded by `packages/core/src/db/history.ts`. Their names for areas, fields and values come from
 * `apps/desktop/src/shared/changelog.ts`, the same ones the CSV and every export use; they stay German until the stage
 * “Englisch”.
 */
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import type { ChangeEntry, ChangeStep } from "@feldspur/core";
import { useInfiniteQuery, useMutation } from "@tanstack/react-query";
import { FIELD_LABEL, OP_LABEL, TABLE_LABEL, fieldChanges, showValue, stepLabel } from "../../shared/changelog.ts";
import { ErrorNote } from "../errors/index.ts";
import { formatDateTime } from "../i18n/index.ts";
import { changeLogQuery, usePlatform } from "../platform/index.ts";
import { Button, Icon, Sheet } from "../ui/index.ts";

/**
 * The part “Änderungsprotokoll” of “Projekt und Datensatz”: every saved change to the open project, newest first,
 * each with its time, what was done and the values before and after, and a button that saves the whole log as CSV. It
 * is for looking things up only: nothing is taken back here, that stays with undo and the backups. Takes no props: it
 * reads the log of the open project itself.
 */
export function ChangeLog() {
  const platform = usePlatform();
  const log = useInfiniteQuery(changeLogQuery(platform));
  const save = useMutation({ mutationFn: () => platform.exportChangeLog() });
  const steps = log.data?.pages.flat();
  const failed = log.error ?? save.error;
  return (
    <div className="@container">
      <div className="grid items-start gap-4 @[62rem]:grid-cols-[minmax(0,1fr)_20rem]">
        <Sheet
          heading={<Trans comment="Heading of the change log of a project">Änderungsprotokoll</Trans>}
          description={
            <Trans>
              Jede Änderung am Projekt, die neueste oben, mit den Werten vorher und nachher. Es geht mit jeder Ausgabe
              mit.
            </Trans>
          }
          actions={
            <Button disabled={save.isPending} onClick={() => save.mutate()}>
              <Trans comment="Button that saves the whole change log as a CSV file; a file dialog asks where">
                Als CSV speichern…
              </Trans>
            </Button>
          }
        >
          <div className="grid gap-3">
            {failed && <ErrorNote error={failed} />}
            <SavedStatus path={save.data} />
            {steps?.length === 0 && (
              <p className="text-muted">
                <Trans>Noch keine Änderungen. Der erste Schritt im Projekt steht dann hier.</Trans>
              </p>
            )}
            {steps && steps.length > 0 && (
              <ol className="border-t border-line">
                {steps.map((step) => (
                  <Step key={step.step} step={step} />
                ))}
              </ol>
            )}
            {log.hasNextPage && (
              <div>
                <Button size="sm" disabled={log.isFetchingNextPage} onClick={() => void log.fetchNextPage()}>
                  <Trans comment="Button below the change log that loads older steps">Frühere Einträge zeigen</Trans>
                </Button>
              </div>
            )}
          </div>
        </Sheet>
        <WhatFor />
      </div>
    </div>
  );
}

/** The note beside the list: what the log is for, and what it is not. */
function WhatFor() {
  return (
    <aside className="grid gap-3">
      <Sheet
        quiet
        heading={<Trans comment="Heading of the note on what the change log is for">Wozu das Protokoll</Trans>}
      >
        <p className="text-[0.9rem]">
          <Trans>
            Es macht nachvollziehbar, wie aus dem Rohmaterial das Einsatztranskript wurde: welche Uhr wann korrigiert,
            welcher Widerspruch wie entschieden wurde.
          </Trans>
        </p>
      </Sheet>
      <p className="px-1 text-[0.86rem] text-muted">
        <Trans>Hier wird nichts zurückgenommen. Dafür gibt es Rückgängig und die Sicherungen.</Trans>
      </p>
    </aside>
  );
}

/** One step: a line that opens to show what it changed. */
function Step(props: { step: ChangeStep }) {
  const { i18n } = useLingui();
  const { step } = props;
  const count = step.changes.length;
  return (
    <li className="border-b border-line">
      <details className="group">
        <summary className="flex cursor-pointer list-none items-baseline gap-3 rounded-md px-1 py-2 hover:bg-sunken [&::-webkit-details-marker]:hidden">
          <Icon
            name="chevron"
            className="size-3.5 flex-none self-center -rotate-90 text-muted transition-transform duration-(--motion-fast) group-open:rotate-0"
          />
          <span className="w-[10.5rem] flex-none text-[0.86rem] text-muted tabular-nums">
            {formatDateTime(step.at, i18n.locale, true)}
          </span>
          {/* Steps without a label of their own (collecting, audio sync) are named after what they changed. */}
          <span className={`min-w-0 flex-1 wrap-anywhere ${step.label ? "" : "text-ink-2 italic"}`}>
            {stepLabel(step)}
          </span>
          <span className="flex-none text-[0.86rem] text-muted">
            <Plural value={count} one="# Änderung" other="# Änderungen" />
          </span>
        </summary>
        <ul className="grid gap-2.5 pt-1 pr-1 pb-3 pl-[2.1rem] text-[0.9rem]">
          {step.changes.map((change, index) => (
            // A step may change the same row twice; the position tells the entries apart.
            <Change key={index} change={change} />
          ))}
        </ul>
      </details>
    </li>
  );
}

/** One changed row: its area and what happened to it, below it the fields with their values before and after. */
function Change(props: { change: ChangeEntry }) {
  const { change } = props;
  const fields = fieldChanges(change);
  return (
    <li>
      <div className="font-semibold">
        {TABLE_LABEL[change.table] ?? change.table} {OP_LABEL[change.op]}
        <span className="ml-2 font-normal text-muted">#{change.rowKey}</span>
      </div>
      {fields.length > 0 && (
        <dl className="mt-0.5 grid grid-cols-[9rem_minmax(0,1fr)] gap-x-3 gap-y-0.5">
          {fields.map((field) => {
            // A field that was empty before has nothing to cross out.
            const was = change.op !== "insert" && (change.op === "delete" || (field.before ?? "") !== "");
            const is = change.op !== "delete";
            return (
              <div key={field.field} className="col-span-full grid grid-cols-subgrid">
                <dt className="wrap-anywhere text-muted">{FIELD_LABEL[field.field] ?? field.field}</dt>
                <dd className="wrap-anywhere">
                  {was && <del className="text-ink-2 decoration-muted">{showValue(field.before, 80, field.field)}</del>}
                  {was && is && " → "}
                  {is && <ins className="no-underline">{showValue(field.after, 80, field.field)}</ins>}
                </dd>
              </div>
            );
          })}
        </dl>
      )}
    </li>
  );
}

/**
 * Says where the change log was saved, as a status for screen readers; stays in place, empty, before that.
 *
 * @param props.path The file written; `undefined` while nothing was saved, `null` when saving was cancelled.
 */
function SavedStatus({ path }: { path: string | null | undefined }) {
  return (
    <p role="status" className="text-[0.86rem] text-good empty:hidden">
      {path && (
        <Trans comment="Status after the change log was saved; {path}: path of the file">Gespeichert: {path}</Trans>
      )}
    </p>
  );
}
