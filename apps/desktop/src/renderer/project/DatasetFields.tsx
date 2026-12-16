/**
 * The fields of the dataset details (#206), shared by “Projekt und Datensatz” (details for the whole project) and a
 * session's details (what holds for that session only). Which fields exist is said in `packages/media/src/dataset.ts`;
 * here, how they are grouped: content, people, use.
 *
 * Everything is optional. With `project` (a session's details) every empty field shows in grey what applies from the
 * project.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import type { DatasetInfo } from "@feldspur/core/model";
import { ACCESS_SUGGESTIONS, cleanDataset, toKeywordList, LICENSE_SUGGESTIONS } from "@feldspur/media/dataset";
import { useRef, type ReactNode } from "react";
import { Button, Field, TagInput, TextArea, TextInput } from "../ui/index.ts";
import { PeopleField } from "./PeopleField.tsx";
import { useResearchers } from "./useResearchers.ts";
import styles from "./DatasetFields.module.css";

type Key = keyof DatasetInfo;

/** Whether two sets of details say the same once blanks and empty fields are gone. */
export function isSameDataset(datasetA: DatasetInfo, datasetB: DatasetInfo): boolean {
  return JSON.stringify(cleanDataset(datasetA)) === JSON.stringify(cleanDataset(datasetB));
}

/** Properties of `DatasetFields`. */
export interface DatasetFieldsProps {
  value: DatasetInfo;
  /** Called with the new details; `complete` is true when the change is finished by itself (a click on a choice). */
  onChange: (next: DatasetInfo, complete: boolean) => void;
  /** In a session's details: the project's details, which apply as long as nothing is entered here. */
  project?: DatasetInfo;
  /** Suggestion for the title as long as none is entered (the name of the project). */
  titleSuggestion?: string;
}

/** Heading of a group with its fields. */
function Group(props: { title: ReactNode; children: ReactNode }) {
  return (
    <section className={styles.group}>
      <h3>{props.title}</h3>
      {props.children}
    </section>
  );
}

/**
 * A free text field with choices below it: a click enters the choice, a second one takes it out again. A choice that
 * ends in “…” is a beginning to write on.
 */
function Choices(props: {
  label: string;
  hint: ReactNode;
  options: readonly string[];
  value: string;
  placeholder: string | undefined;
  onChange: (text: string, complete: boolean) => void;
}) {
  const current = props.value.trim();
  const input = useRef<HTMLInputElement>(null);
  return (
    <Field layout="row" label={props.label} hint={props.hint}>
      <TextInput
        ref={input}
        className={styles.projectPlaceholder}
        value={props.value}
        placeholder={props.placeholder}
        onChange={(event) => props.onChange(event.target.value, false)}
      />
      <div role="group" aria-label={props.label} className={styles.choices}>
        {props.options.map((option) => {
          const opensMore = option.endsWith("…");
          return (
            <Button
              key={option}
              size="sm"
              pressed={opensMore ? undefined : current === option}
              onClick={() => {
                if (!opensMore) return props.onChange(current === option ? "" : option, true);
                props.onChange(option.slice(0, -1), false);
                input.current?.focus();
              }}
            >
              {option}
            </Button>
          );
        })}
      </div>
    </Field>
  );
}

/**
 * All fields in their three groups.
 *
 * @param props See `DatasetFieldsProps`.
 */
// long-function: eight fields in three groups, each a few lines of wording; apart they would only pass `set` around
export function DatasetFields(props: DatasetFieldsProps) {
  const { t } = useLingui();
  const { value } = props;
  // The people are chosen from the project's researchers (“Forschende”); until they are read, the menu is empty.
  const researchers = useResearchers().researchers ?? [];
  const inherited: DatasetInfo = cleanDataset(props.project);
  const set = (key: Key, text: string, complete = false) => props.onChange({ ...value, [key]: text }, complete);
  const titleSuggestion = !value.title?.trim() && !inherited.title ? props.titleSuggestion : undefined;
  return (
    <div className={styles.datasetFields}>
      <Group title={<Trans comment="Dataset details: heading of the group about the content">Inhalt</Trans>}>
        <Field
          layout="row"
          label={t({ comment: "Dataset details: label of the title of the dataset", message: "Titel des Datensatzes" })}
          hint={props.project ? undefined : <Trans>Ohne Titel heißt jede Ausgabe nach Einsatz und Datum.</Trans>}
        >
          <TextInput
            className={styles.projectPlaceholder}
            value={value.title ?? ""}
            placeholder={inherited.title}
            onChange={(event) => set("title", event.target.value)}
          />
          {titleSuggestion && (
            <div className={styles.choices}>
              <span className={styles.lead}>
                <Trans comment="Dataset details: in front of the suggested title">Name des Projekts:</Trans>
              </span>
              <Button size="sm" onClick={() => set("title", titleSuggestion, true)}>
                {titleSuggestion}
              </Button>
            </div>
          )}
        </Field>
        <Field
          layout="row"
          label={t({ comment: "Dataset details: label of the description", message: "Beschreibung" })}
          hint={<Trans>Was zu sehen und zu hören ist, wo und wozu es entstand.</Trans>}
        >
          <TextArea
            className={styles.projectPlaceholder}
            rows={3}
            value={value.description ?? ""}
            placeholder={inherited.description}
            onChange={(event) => set("description", event.target.value)}
          />
        </Field>
        <Field
          layout="row"
          label={t({ comment: "Dataset details: label of the keywords", message: "Schlagworte" })}
          hint={<Trans>Enter oder Komma schließt ein Schlagwort ab.</Trans>}
        >
          <TagInput
            value={toKeywordList(value.keywords)}
            placeholder={inherited.keywords}
            onChange={(tags) => set("keywords", tags.join(", "))}
          />
        </Field>
        <Field
          layout="row"
          label={t({ comment: "Dataset details: label of what the dataset is part of", message: "Gehört zu" })}
          hint={<Trans>Projekt, Studie oder Sammlung, gern mit DOI.</Trans>}
        >
          <TextInput
            className={styles.projectPlaceholder}
            value={value.partOf ?? ""}
            placeholder={inherited.partOf}
            onChange={(event) => set("partOf", event.target.value)}
          />
        </Field>
      </Group>
      <Group title={<Trans comment="Dataset details: heading of the group about people">Personen</Trans>}>
        <PeopleField
          label={t({ comment: "Dataset details: label of the creators", message: "Urheber*innen" })}
          value={value.creators}
          onChange={(text, complete) => set("creators", text, complete)}
          inherited={inherited.creators}
          emptyHint={<Trans>Ohne Eintrag gelten die Forschenden an den Geräten des Einsatzes.</Trans>}
          researchers={researchers}
        />
        <PeopleField
          label={t({ comment: "Dataset details: label of the contributors", message: "Mitwirkende" })}
          hint={<Trans>Wer beigetragen hat, ohne Urheber*in zu sein.</Trans>}
          value={value.contributors}
          onChange={(text, complete) => set("contributors", text, complete)}
          inherited={inherited.contributors}
          researchers={researchers}
        />
      </Group>
      <Group title={<Trans comment="Dataset details: heading of the group about licence and access">Nutzung</Trans>}>
        {/* The suggestions are what the export knows by name; they stay as written until the stage “Englisch”. */}
        <Choices
          label={t({ comment: "Dataset details: label of the licence", message: "Lizenz" })}
          hint={<Trans>Name oder Adresse der Lizenz.</Trans>}
          options={LICENSE_SUGGESTIONS}
          value={value.license ?? ""}
          placeholder={inherited.license}
          onChange={(text, complete) => set("license", text, complete)}
        />
        {/* No preselection: field material is often sensitive; access is set only by whoever enters it. */}
        <Choices
          label={t({ comment: "Dataset details: label of who may access the data", message: "Zugang" })}
          hint={<Trans>Wer die Daten bekommt und unter welchen Bedingungen. Nichts ist vorgewählt.</Trans>}
          options={ACCESS_SUGGESTIONS}
          value={value.access ?? ""}
          placeholder={inherited.access}
          onChange={(text, complete) => set("access", text, complete)}
        />
      </Group>
    </div>
  );
}
