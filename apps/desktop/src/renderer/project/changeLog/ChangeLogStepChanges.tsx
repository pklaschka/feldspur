import { Plural, Trans, useLingui } from "@lingui/react/macro";
import type { ChangeEntry } from "@feldspur/core";
import { useState } from "react";
import { getChangeLogValue, getFieldChanges } from "../../../shared/changelog.ts";
import { Icon, LinkButton, NoValue } from "../../ui/index.ts";
import { formatChangeLogValue, formatFieldName, formatRowChange } from "../../i18n/index.ts";
import styles from "./ChangeLogStepChanges.module.css";

/** A value before or after a change is cut after this many characters; the CSV holds it whole. */
const SHOWN_VALUE_LENGTH = 80;

/** How many changes of a step are drawn at once: a replaced transcript changes thousands of rows in one step. */
const CHANGES_PER_BATCH = 100;

/**
 * What one step of the change log changed, folded in the last cell of its row: how many changes, and unfolded each
 * with its values before and after. The changes are drawn only once unfolded, and `CHANGES_PER_BATCH` at a time.
 */
export function ChangeLogStepChanges({ changes }: { changes: readonly ChangeEntry[] }) {
  const [isUnfolded, setIsUnfolded] = useState(false);
  const [shownChangeCount, setShownChangeCount] = useState(CHANGES_PER_BATCH);
  const changeCount = changes.length;
  const hiddenChangeCount = Math.max(0, changeCount - shownChangeCount);
  return (
    <details className={styles.changeLogStepChanges} onToggle={(event) => setIsUnfolded(event.currentTarget.open)}>
      <summary className={styles.changeCount}>
        <Icon name="chevron" />
        <Plural
          comment="Change log: how many changes one step made, on the line that unfolds them"
          value={changeCount}
          one="# Änderung"
          other="# Änderungen"
        />
      </summary>
      {isUnfolded && (
        <>
          <ul className={styles.changedRows}>
            {changes.slice(0, shownChangeCount).map((change, changeIndex) => (
              // A step may change the same row twice; the position tells the entries apart.
              <ChangeItem key={changeIndex} change={change} />
            ))}
          </ul>
          {hiddenChangeCount > 0 && (
            <LinkButton onClick={() => setShownChangeCount(shownChangeCount + CHANGES_PER_BATCH)}>
              <Trans comment="Change log, button below the first changes of a step that made very many; {hiddenChangeCount}: how many are not shown yet">
                Weitere Änderungen zeigen (noch {hiddenChangeCount})
              </Trans>
            </LinkButton>
          )}
        </>
      )}
    </details>
  );
}

/** One changed row: its area and what happened to it, below it the fields with their values before and after. */
function ChangeItem(props: { change: ChangeEntry }) {
  const { i18n } = useLingui();
  const { change } = props;
  const fieldChanges = getFieldChanges(change);
  return (
    <li>
      <p className={styles.changedRow}>
        {formatRowChange(change, i18n)}
        <small className={styles.rowKey}>#{change.rowKey}</small>
      </p>
      {fieldChanges.length > 0 && (
        <dl className={styles.changedFields}>
          {fieldChanges.map((fieldChange) => {
            // A field that was empty before has nothing to cross out.
            const showsBefore = change.op !== "insert" && (change.op === "delete" || (fieldChange.before ?? "") !== "");
            const showsAfter = change.op !== "delete";
            return (
              <div key={fieldChange.field}>
                <dt>{formatFieldName(fieldChange.field, i18n)}</dt>
                <dd>
                  {showsBefore && (
                    <del>
                      <ChangedValue field={fieldChange.field} value={fieldChange.before} />
                    </del>
                  )}
                  {showsBefore && showsAfter && " → "}
                  {showsAfter && (
                    <ins>
                      <ChangedValue field={fieldChange.field} value={fieldChange.after} />
                    </ins>
                  )}
                </dd>
              </div>
            );
          })}
        </dl>
      )}
    </li>
  );
}

/** The value of a changed field before or after the change, in the UI's language; a dash for an empty one. */
function ChangedValue(props: { field: string; value: unknown }) {
  const { i18n } = useLingui();
  const shownValue = getChangeLogValue(props.field, props.value, SHOWN_VALUE_LENGTH);
  if (shownValue.kind !== "empty") return formatChangeLogValue(shownValue, i18n);
  return (
    <NoValue>
      <Trans comment="Read out by screen readers in place of a dash, in the change log: the field holds no value">
        leer
      </Trans>
    </NoValue>
  );
}
