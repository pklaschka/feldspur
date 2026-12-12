/**
 * Free extra fields of a session for the source citation, such as a DOI or a project number: pairs of a field's name
 * and its value. They are kept as a list of pairs while typing, so the order and half-typed names stay put.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { Button, FieldGroup, IconButton, TextInput } from "../ui/index.ts";
import styles from "./ExtraFields.module.css";

/** A field's name and its value, as typed. */
export type ExtraPair = [name: string, value: string];

/**
 * The pairs as they are saved.
 *
 * @returns Names and values without surrounding blanks; pairs without a name are dropped.
 */
export function toExtraRecord(pairs: readonly ExtraPair[]): Record<string, string> {
  return Object.fromEntries(pairs.filter(([name]) => name.trim()).map(([name, value]) => [name.trim(), value.trim()]));
}

/**
 * The group “Weitere Angaben”.
 *
 * @param props.onChange Called with the new pairs; `complete` is true when the change is finished by itself
 *   (a removed row) and false while typing, where leaving the field finishes it.
 */
// long-function: the rows, the button that adds one and the hint are one small group around the same list
export function ExtraFields(props: {
  pairs: readonly ExtraPair[];
  onChange: (pairs: ExtraPair[], complete: boolean) => void;
}) {
  const { t } = useLingui();
  const { pairs } = props;
  const set = (index: number, pair: ExtraPair) =>
    props.onChange(
      pairs.map((old, at) => (at === index ? pair : old)),
      false,
    );
  return (
    <FieldGroup
      layout="row"
      label={<Trans comment="Session details: caption of the group of free extra fields">Weitere Angaben</Trans>}
      hint={<Trans>Für den Quellennachweis, zum Beispiel eine DOI oder eine Projektnummer.</Trans>}
    >
      <div className={styles.extraFields}>
        {pairs.map(([name, value], index) => {
          const shownName =
            name.trim() || t({ comment: "Extra fields: stands for a field without a name yet", message: "Feld" });
          return (
            // The position is the row's identity: a name is typed letter by letter and may repeat.
            <div key={index} className={styles.pair}>
              <TextInput
                className={styles.name}
                aria-label={t({ comment: "Extra fields: name of the input for a field's name", message: "Feld" })}
                placeholder={t({ comment: "Extra fields: example for a field's name", message: "z. B. DOI" })}
                value={name}
                onChange={(event) => set(index, [event.target.value, value])}
              />
              <TextInput
                className={styles.value}
                aria-label={t({
                  comment: "Extra fields: name of the input for a field's value; {shownName}: the field's name",
                  message: `Wert für ${shownName}`,
                })}
                value={value}
                onChange={(event) => set(index, [name, event.target.value])}
              />
              <IconButton
                icon="close"
                size="sm"
                variant="ghost"
                label={t({
                  comment: "Extra fields: button that removes one field; {shownName}: the field's name",
                  message: `${shownName} entfernen`,
                })}
                onClick={() =>
                  props.onChange(
                    pairs.filter((_, at) => at !== index),
                    true,
                  )
                }
              />
            </div>
          );
        })}
        <div>
          <Button size="sm" icon="plus" onClick={() => props.onChange([...pairs, ["", ""]], false)}>
            <Trans comment="Extra fields: button that adds an empty field">Feld hinzufügen</Trans>
          </Button>
        </div>
      </div>
    </FieldGroup>
  );
}
