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
import { ACCESS_SUGGESTIONS, cleanDataset, keywordList, LICENSE_SUGGESTIONS } from "@feldspur/media/dataset";
import { useRef, type ReactNode } from "react";
import { Button, Field, TagInput, TextArea, TextInput } from "../ui/index.ts";
import { PeopleField } from "./PeopleField.tsx";

type Key = keyof DatasetInfo;

/** Whether two sets of details say the same once blanks and empty fields are gone. */
export function isSameDataset(a: DatasetInfo, b: DatasetInfo): boolean {
  return JSON.stringify(cleanDataset(a)) === JSON.stringify(cleanDataset(b));
}

/** Properties of `DatasetFields`. */
export interface DatasetFieldsProps {
  value: DatasetInfo;
  /** Called with the new details; `complete` is true when the change is finished by itself (a click on a choice). */
  onChange: (next: DatasetInfo, complete: boolean) => void;
  /** In a session's details: the project's details, which apply as long as nothing is entered here. */
  project?: DatasetInfo;
  /** Researchers at the devices: suggestions for “Urheber*innen”. */
  researchers?: readonly string[];
  /** Suggestion for the title as long as none is entered (the name of the project). */
  titleSuggestion?: string;
}

/**
 * Classes for a text field that, while empty, shows the project's entry as its placeholder (in a session's details):
 * the grey text stands in italics, so it does not read as something typed into this session.
 */
const PROJECT_PLACEHOLDER = "placeholder:italic";

/** Heading of a group with its fields. */
function Group(props: { title: ReactNode; children: ReactNode }) {
  return (
    <section className="grid gap-3.5">
      <h3 className="mt-2 font-semibold first:mt-0">{props.title}</h3>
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
        className={PROJECT_PLACEHOLDER}
        value={props.value}
        placeholder={props.placeholder}
        onChange={(event) => props.onChange(event.target.value, false)}
      />
      <div role="group" aria-label={props.label} className="flex flex-wrap gap-1.5">
        {props.options.map((option) => {
          const open = option.endsWith("…");
          return (
            <Button
              key={option}
              size="sm"
              pressed={open ? undefined : current === option}
              onClick={() => {
                if (!open) return props.onChange(current === option ? "" : option, true);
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
  const inherited: DatasetInfo = cleanDataset(props.project);
  const set = (key: Key, text: string, complete = false) => props.onChange({ ...value, [key]: text }, complete);
  const titleSuggestion = !value.title?.trim() && !inherited.title ? props.titleSuggestion : undefined;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3.5">
      <Group title={<Trans comment="Dataset details: heading of the group about the content">Inhalt</Trans>}>
        <Field
          layout="row"
          label={t({ comment: "Dataset details: label of the title of the dataset", message: "Titel des Datensatzes" })}
          hint={props.project ? undefined : <Trans>Ohne Titel heißt jede Ausgabe nach Einsatz und Datum.</Trans>}
        >
          <TextInput
            className={PROJECT_PLACEHOLDER}
            value={value.title ?? ""}
            placeholder={inherited.title}
            onChange={(event) => set("title", event.target.value)}
          />
          {titleSuggestion && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[0.86rem] text-muted">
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
            className={PROJECT_PLACEHOLDER}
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
            value={keywordList(value.keywords)}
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
            className={PROJECT_PLACEHOLDER}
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
          suggestions={props.researchers}
        />
        <PeopleField
          label={t({ comment: "Dataset details: label of the contributors", message: "Mitwirkende" })}
          hint={<Trans>Wer beigetragen hat, ohne Urheber*in zu sein.</Trans>}
          value={value.contributors}
          onChange={(text, complete) => set("contributors", text, complete)}
          inherited={inherited.contributors}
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
