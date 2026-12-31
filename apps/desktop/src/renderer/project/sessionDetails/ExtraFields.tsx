/**
 * Free extra fields of a session for the source citation, such as a DOI or a project number: pairs of a field's name
 * and its value. They are kept as a list of pairs while typing, so the order and half-typed names stay put.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { Button, FieldGroup, IconButton, TextInput } from "../../ui/index.ts";
import styles from "./ExtraFields.module.css";

/** A field's name and its value, as typed. */
export type ExtraPair = [fieldName: string, fieldValue: string];

/**
 * The group “Weitere Angaben”: one row per extra field and the button that adds an empty one.
 *
 * @param props.onChange Called with the new pairs; `isComplete` is true when the change is finished by itself
 *   (a removed row) and false while typing, where leaving the field finishes it.
 */
export function ExtraFields(props: {
  extraPairs: readonly ExtraPair[];
  onChange: (extraPairs: ExtraPair[], isComplete: boolean) => void;
}) {
  const { extraPairs } = props;
  return (
    <FieldGroup
      layout="row"
      label={<Trans comment="Session details: caption of the group of free extra fields">Weitere Angaben</Trans>}
      hint={<Trans>Für den Quellennachweis, zum Beispiel eine DOI oder eine Projektnummer.</Trans>}
    >
      <div className={styles.extraFields}>
        {extraPairs.map((extraPair, pairIndex) => (
          <ExtraFieldRow
            // The position is the row's identity: a name is typed letter by letter and may repeat.
            key={pairIndex}
            extraPair={extraPair}
            onChange={(changedPair) =>
              props.onChange(
                extraPairs.map((shownPair, rowIndex) => (rowIndex === pairIndex ? changedPair : shownPair)),
                false,
              )
            }
            onRemove={() =>
              props.onChange(
                extraPairs.filter((_, rowIndex) => rowIndex !== pairIndex),
                true,
              )
            }
          />
        ))}
        <div>
          <Button size="sm" icon="plus" onClick={() => props.onChange([...extraPairs, ["", ""]], false)}>
            <Trans comment="Extra fields: button that adds an empty field">Feld hinzufügen</Trans>
          </Button>
        </div>
      </div>
    </FieldGroup>
  );
}

/**
 * The pairs as they are saved.
 *
 * @returns Names and values without surrounding blanks; pairs without a name are dropped.
 */
export function toExtraRecord(extraPairs: readonly ExtraPair[]): Record<string, string> {
  return Object.fromEntries(
    extraPairs
      .filter(([fieldName]) => fieldName.trim())
      .map(([fieldName, fieldValue]) => [fieldName.trim(), fieldValue.trim()]),
  );
}

/** One extra field: its name, its value, and the button that removes it, both named after the field. */
function ExtraFieldRow(props: {
  extraPair: ExtraPair;
  onChange: (changedPair: ExtraPair) => void;
  onRemove: () => void;
}) {
  const { t } = useLingui();
  const [fieldName, fieldValue] = props.extraPair;
  const shownName =
    fieldName.trim() || t({ comment: "Extra fields: stands for a field without a name yet", message: "Feld" });
  return (
    <div className={styles.extraFieldRow}>
      <TextInput
        className={styles.fieldNameInput}
        aria-label={t({ comment: "Extra fields: name of the input for a field's name", message: "Feld" })}
        placeholder={t({ comment: "Extra fields: example for a field's name", message: "z. B. DOI" })}
        value={fieldName}
        onChange={(event) => props.onChange([event.target.value, fieldValue])}
      />
      <TextInput
        className={styles.fieldValueInput}
        aria-label={t({
          comment: "Extra fields: name of the input for a field's value; {shownName}: the field's name",
          message: `Wert für ${shownName}`,
        })}
        value={fieldValue}
        onChange={(event) => props.onChange([fieldName, event.target.value])}
      />
      <IconButton
        icon="close"
        size="sm"
        variant="ghost"
        label={t({
          comment: "Extra fields: button that removes one field; {shownName}: the field's name",
          message: `${shownName} entfernen`,
        })}
        onClick={props.onRemove}
      />
    </div>
  );
}
