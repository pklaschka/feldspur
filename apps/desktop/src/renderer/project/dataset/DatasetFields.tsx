/**
 * The fields of the dataset details (#206), shared by “Projekt und Datensatz” (details for the whole project) and a
 * session's details (what holds for that session only). Which fields exist is said in `packages/media/src/dataset/dataset.ts`;
 * here, how they are grouped: content, people, use.
 *
 * Everything is optional. With `projectDataset` (a session's details) every empty field shows in grey what applies from the
 * project.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import type { DatasetInfo } from "@feldspur/core/model";
import { ACCESS_SUGGESTIONS, cleanDataset, toKeywordList, LICENSE_SUGGESTIONS } from "@feldspur/media/dataset";
import { useRef, type ReactNode } from "react";
import { Button, Field, TagInput, TextArea, TextInput } from "../../ui/index.ts";
import { PeopleField } from "../people/PeopleField.tsx";
import { useResearchers } from "../people/useResearchers.ts";
import styles from "./DatasetFields.module.css";

/** Properties of `DatasetFields`. */
export interface DatasetFieldsProps {
  /** The details in the form, as typed. */
  dataset: DatasetInfo;
  /**
   * Called with the changed details; `isComplete` is true when the change is finished by itself (a click on a choice)
   * and false while typing, where leaving the field finishes it.
   */
  onChange: (changedDataset: DatasetInfo, isComplete: boolean) => void;
  /** In a session's details: the project's details, which apply as long as nothing is entered here. */
  projectDataset?: DatasetInfo;
  /** Suggestion for the title as long as none is entered (the name of the project). */
  titleSuggestion?: string;
}

/** The name of one field of the dataset details. */
type DatasetKey = keyof DatasetInfo;

/** What each group of fields needs: the details as typed, the project's entries for the placeholders, and the setter. */
interface DatasetGroupProps {
  dataset: DatasetInfo;
  /** The project's entries in a session's details, empty for the project itself. */
  inheritedDataset: DatasetInfo;
  onFieldChange: (datasetKey: DatasetKey, text: string, isComplete?: boolean) => void;
}

/**
 * All fields of the dataset details in their three groups: content, people, use.
 *
 * @param props See `DatasetFieldsProps`.
 */
export function DatasetFields(props: DatasetFieldsProps) {
  const { dataset } = props;
  const inheritedDataset: DatasetInfo = cleanDataset(props.projectDataset);
  const groupProps: DatasetGroupProps = {
    dataset,
    inheritedDataset,
    onFieldChange: (datasetKey, text, isComplete = false) =>
      props.onChange({ ...dataset, [datasetKey]: text }, isComplete),
  };
  const titleSuggestion = !dataset.title?.trim() && !inheritedDataset.title ? props.titleSuggestion : undefined;
  return (
    <div className={styles.datasetFields}>
      <ContentFields {...groupProps} isForProject={!props.projectDataset} titleSuggestion={titleSuggestion} />
      <PeopleFields {...groupProps} />
      <UseFields {...groupProps} />
    </div>
  );
}

/** Whether two sets of details say the same once blanks and empty fields are gone. */
export function isSameDataset(datasetA: DatasetInfo, datasetB: DatasetInfo): boolean {
  return JSON.stringify(cleanDataset(datasetA)) === JSON.stringify(cleanDataset(datasetB));
}

/**
 * The group “Inhalt”: title (with the project's name as a suggestion), description, keywords and what the dataset is
 * part of.
 *
 * @param props.isForProject For the project's own details, which say what an export without a title is called.
 * @param props.titleSuggestion The suggested title, `undefined` once a title is there.
 */
function ContentFields(props: DatasetGroupProps & { isForProject: boolean; titleSuggestion: string | undefined }) {
  const { t } = useLingui();
  const { dataset, inheritedDataset, onFieldChange, titleSuggestion } = props;
  return (
    <DatasetFieldGroup
      heading={<Trans comment="Dataset details: heading of the group about the content">Inhalt</Trans>}
    >
      <DatasetTitleField
        title={dataset.title ?? ""}
        inheritedTitle={inheritedDataset.title}
        isForProject={props.isForProject}
        titleSuggestion={titleSuggestion}
        onChange={(title, isComplete) => onFieldChange("title", title, isComplete)}
      />
      <Field
        layout="row"
        label={t({ comment: "Dataset details: label of the description", message: "Beschreibung" })}
        hint={<Trans>Was zu sehen und zu hören ist, wo und wozu es entstand.</Trans>}
      >
        <TextArea
          className={styles.projectPlaceholder}
          rows={3}
          value={dataset.description ?? ""}
          placeholder={inheritedDataset.description}
          onChange={(event) => onFieldChange("description", event.target.value)}
        />
      </Field>
      <Field
        layout="row"
        label={t({ comment: "Dataset details: label of the keywords", message: "Schlagworte" })}
        hint={<Trans>Enter oder Komma schließt ein Schlagwort ab.</Trans>}
      >
        <TagInput
          value={toKeywordList(dataset.keywords)}
          placeholder={inheritedDataset.keywords}
          onChange={(keywords) => onFieldChange("keywords", keywords.join(", "))}
        />
      </Field>
      <Field
        layout="row"
        label={t({ comment: "Dataset details: label of what the dataset is part of", message: "Gehört zu" })}
        hint={<Trans>Projekt, Studie oder Sammlung, gern mit DOI.</Trans>}
      >
        <TextInput
          className={styles.projectPlaceholder}
          value={dataset.partOf ?? ""}
          placeholder={inheritedDataset.partOf}
          onChange={(event) => onFieldChange("partOf", event.target.value)}
        />
      </Field>
    </DatasetFieldGroup>
  );
}

/** A group of fields under its heading. */
function DatasetFieldGroup(props: { heading: ReactNode; children: ReactNode }) {
  return (
    <section className={styles.datasetGroup}>
      <h3>{props.heading}</h3>
      {props.children}
    </section>
  );
}

/**
 * The title of the dataset, with the project's name below it as a suggestion while no title is there.
 *
 * @param props.inheritedTitle In a session's details: the project's title, shown in grey while none is typed.
 */
function DatasetTitleField(props: {
  title: string;
  inheritedTitle: string | undefined;
  isForProject: boolean;
  titleSuggestion: string | undefined;
  onChange: (title: string, isComplete?: boolean) => void;
}) {
  const { t } = useLingui();
  const { titleSuggestion } = props;
  return (
    <Field
      layout="row"
      label={t({ comment: "Dataset details: label of the title of the dataset", message: "Titel des Datensatzes" })}
      hint={props.isForProject ? <Trans>Ohne Titel heißt jede Ausgabe nach Einsatz und Datum.</Trans> : undefined}
    >
      <TextInput
        className={styles.projectPlaceholder}
        value={props.title}
        placeholder={props.inheritedTitle}
        onChange={(event) => props.onChange(event.target.value)}
      />
      {titleSuggestion && (
        <div className={styles.choiceRow}>
          <p className={styles.choiceLead}>
            <Trans comment="Dataset details: in front of the suggested title">Name des Projekts:</Trans>
          </p>
          <Button size="sm" onClick={() => props.onChange(titleSuggestion, true)}>
            {titleSuggestion}
          </Button>
        </div>
      )}
    </Field>
  );
}

/** The group “Personen”: creators and contributors, chosen from the project's researchers or typed. */
function PeopleFields({ dataset, inheritedDataset, onFieldChange }: DatasetGroupProps) {
  const { t } = useLingui();
  // The people are chosen from the project's researchers (“Forschende”); until they are read, the menu is empty.
  const researchers = useResearchers().researchers ?? [];
  return (
    <DatasetFieldGroup heading={<Trans comment="Dataset details: heading of the group about people">Personen</Trans>}>
      <PeopleField
        label={t({ comment: "Dataset details: label of the creators", message: "Urheber*innen" })}
        peopleText={dataset.creators}
        onChange={(peopleText, isComplete) => onFieldChange("creators", peopleText, isComplete)}
        inheritedPeopleText={inheritedDataset.creators}
        emptyHint={<Trans>Ohne Eintrag gelten die Forschenden an den Geräten des Einsatzes.</Trans>}
        researchers={researchers}
      />
      <PeopleField
        label={t({ comment: "Dataset details: label of the contributors", message: "Mitwirkende" })}
        hint={
          <Trans>Wer beigetragen hat, ohne Urheber*in zu sein. Die Rolle, etwa „Seminarleitung“, ist freiwillig.</Trans>
        }
        hasContributorRoles
        peopleText={dataset.contributors}
        onChange={(peopleText, isComplete) => onFieldChange("contributors", peopleText, isComplete)}
        inheritedPeopleText={inheritedDataset.contributors}
        researchers={researchers}
      />
    </DatasetFieldGroup>
  );
}

/** The group “Nutzung”: licence and access, each free text with the choices the export knows by name. */
function UseFields({ dataset, inheritedDataset, onFieldChange }: DatasetGroupProps) {
  const { t } = useLingui();
  return (
    <DatasetFieldGroup
      heading={<Trans comment="Dataset details: heading of the group about licence and access">Nutzung</Trans>}
    >
      {/* The suggestions are what the export knows by name; they stay as written until the stage “Englisch”. */}
      <TextWithChoicesField
        label={t({ comment: "Dataset details: label of the licence", message: "Lizenz" })}
        hint={<Trans>Name oder Adresse der Lizenz.</Trans>}
        choices={LICENSE_SUGGESTIONS}
        text={dataset.license ?? ""}
        placeholder={inheritedDataset.license}
        onChange={(text, isComplete) => onFieldChange("license", text, isComplete)}
      />
      {/* No preselection: field material is often sensitive; access is set only by whoever enters it. */}
      <TextWithChoicesField
        label={t({ comment: "Dataset details: label of who may access the data", message: "Zugang" })}
        hint={<Trans>Wer die Daten bekommt und unter welchen Bedingungen. Nichts ist vorgewählt.</Trans>}
        choices={ACCESS_SUGGESTIONS}
        text={dataset.access ?? ""}
        placeholder={inheritedDataset.access}
        onChange={(text, isComplete) => onFieldChange("access", text, isComplete)}
      />
    </DatasetFieldGroup>
  );
}

/**
 * A free text field with choices below it: a click enters the choice, a second one takes it out again. A choice that
 * ends in “…” is a beginning to write on.
 */
function TextWithChoicesField(props: {
  label: string;
  hint: ReactNode;
  choices: readonly string[];
  text: string;
  placeholder: string | undefined;
  onChange: (text: string, isComplete: boolean) => void;
}) {
  const chosenText = props.text.trim();
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <Field layout="row" label={props.label} hint={props.hint}>
      <TextInput
        ref={inputRef}
        className={styles.projectPlaceholder}
        value={props.text}
        placeholder={props.placeholder}
        onChange={(event) => props.onChange(event.target.value, false)}
      />
      <div role="group" aria-label={props.label} className={styles.choiceRow}>
        {props.choices.map((choice) => {
          const opensMore = choice.endsWith("…");
          return (
            <Button
              key={choice}
              size="sm"
              pressed={opensMore ? undefined : chosenText === choice}
              onClick={() => {
                if (!opensMore) return props.onChange(chosenText === choice ? "" : choice, true);
                props.onChange(choice.slice(0, -1), false);
                inputRef.current?.focus();
              }}
            >
              {choice}
            </Button>
          );
        })}
      </div>
    </Field>
  );
}
