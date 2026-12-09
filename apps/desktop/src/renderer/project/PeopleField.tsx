/**
 * List of people for “Urheber*innen” and “Mitwirkende” of a dataset: one row per person with name and ORCID iD, a
 * button that removes the row and one that adds a person. Saved is a text with one person per line (`formatPeople`
 * writes it, `parsePeople` reads it, both in `packages/media/src/dataset.ts`); rows without a name are dropped.
 *
 * The ORCID iD is optional. If its form does not fit, the row says so once it is left, and the iD stays out of the
 * text instead of ending up as part of the name in the export.
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { formatPeople, normalizeOrcid, orcidChecksumOk, parsePeople } from "@feldspur/media/dataset";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { announce, Button, Icon, IconButton, TextInput } from "../ui/index.ts";

/** A row as typed; the iD is brought into the usual notation only when the row is left. */
interface Row {
  name: string;
  orcid: string;
}

const BLANK: Row = { name: "", orcid: "" };
const isBlank = (row: Row) => !row.name.trim() && !row.orcid.trim();
const toRows = (text: string | undefined): Row[] =>
  parsePeople(text).map((person) => ({ name: person.name, orcid: person.orcid ?? "" }));

/**
 * The rows as the text that is saved. An iD typed into the name counts like one in its own field, so tidying a row
 * up when it is left changes how it looks and not what is saved.
 */
function toText(rows: readonly Row[]): string {
  return formatPeople(
    rows.map((row) => {
      const orcid = normalizeOrcid(row.orcid);
      if (orcid) return { name: row.name, orcid };
      return (row.orcid.trim() ? undefined : parsePeople(row.name)[0]) ?? { name: row.name };
    }),
  );
}

/** Everything that can be wrong with a row, each with the sentence shown below it. The source of `Problem`. */
const PROBLEM_TEXT = {
  /** The iD does not have the form of an ORCID iD; it is not taken over. */
  form: msg`Eine ORCID iD hat 16 Zeichen in vier Blöcken, etwa 0000-0002-1825-0097. So wird sie nicht übernommen.`,
  /** An iD without a name next to it. */
  nameless: msg`Zu dieser ORCID iD fehlt der Name.`,
  /** The form fits, only the check digit does not: a hint, the iD is kept. */
  checksum: msg`Die Prüfziffer dieser ORCID iD stimmt nicht. Vergleiche die Ziffern mit dem ORCID-Profil.`,
} as const satisfies Record<string, MessageDescriptor>;

/** What can be wrong with a row: the keys of `PROBLEM_TEXT`. */
type Problem = keyof typeof PROBLEM_TEXT;

/** What is wrong with a row: the form of the iD, an iD without a name, or only the iD's check digit. */
function problemOf(row: Row): Problem | null {
  if (!row.orcid.trim()) return null;
  const orcid = normalizeOrcid(row.orcid);
  if (!orcid) return "form";
  if (!row.name.trim()) return "nameless";
  return orcidChecksumOk(orcid) ? null : "checksum";
}

/** Properties of `PeopleField`. */
export interface PeopleFieldProps {
  label: string;
  hint?: ReactNode;
  /** The people as text, one per line. */
  value: string | undefined;
  /** Called with the new text; `complete` is true when the change is finished by itself (a removed row). */
  onChange: (text: string, complete: boolean) => void;
  /** In a session's details: the people of the project as text; they apply as long as nobody is entered here. */
  inherited?: string;
  /** What applies as long as nobody is entered and nothing comes from the project. */
  emptyHint?: ReactNode;
  /** Names to take over with one click (the researchers at the devices). */
  suggestions?: readonly string[];
}

/** Keeps the rows and says where focus goes after the next drawing: to a row's name or to “Person hinzufügen”. */
function usePeopleRows(props: PeopleFieldProps) {
  const [rows, setRows] = useState(() => toRows(props.value));
  // The text last reported: if another one comes from outside (discarded, undone), the list starts anew.
  const [emitted, setEmitted] = useState(props.value ?? "");
  if ((props.value ?? "") !== emitted) {
    setEmitted(props.value ?? "");
    setRows(toRows(props.value));
  }
  const group = useRef<HTMLDivElement>(null);
  const focusNext = useRef<number | "add" | null>(null);
  useEffect(() => {
    const target = focusNext.current;
    focusNext.current = null;
    if (target === null) return;
    const selector = target === "add" ? "[data-add]" : `[data-person="${target}"] input`;
    group.current?.querySelector<HTMLElement>(selector)?.focus();
  });
  const update = (next: Row[], complete = false) => {
    setRows(next);
    const text = toText(next);
    setEmitted(text);
    props.onChange(text, complete);
  };
  return { rows, group, update, focusLater: (target: number | "add") => void (focusNext.current = target) };
}

/**
 * The list of people with its label to the left, laid out like a `Field` in a row.
 *
 * @param props See `PeopleFieldProps`.
 */
// long-function: adding, removing and tidying rows share the list and the place focus goes to next
export function PeopleField(props: PeopleFieldProps) {
  const { t } = useLingui();
  const id = useId();
  const { rows, group, update, focusLater } = usePeopleRows(props);
  // The row being typed in: its message waits until the row is left.
  const [active, setActive] = useState<number | null>(null);
  const inheritedNames = parsePeople(props.inherited)
    .map((person) => person.name)
    .join(", ");
  // Without an entry an empty row invites typing; in a session's details the people of the project stand there.
  const shown = rows.length || inheritedNames ? rows : [BLANK];
  const edit = (index: number, patch: Partial<Row>) =>
    update(shown.map((row, at) => (at === index ? { ...row, ...patch } : row)));
  /** On leaving a row: the iD in the usual notation, an iD in the name field moved to its own field. */
  const tidy = (index: number) => {
    const row = shown[index];
    if (!row) return;
    const inName = row.orcid.trim() ? undefined : parsePeople(row.name)[0];
    const next = inName?.orcid
      ? { name: inName.name, orcid: inName.orcid }
      : { name: row.name.trim(), orcid: normalizeOrcid(row.orcid) ?? row.orcid.trim() };
    if (next.name !== row.name || next.orcid !== row.orcid) edit(index, next);
  };
  const add = (name = "") => {
    const blank = shown.findIndex(isBlank);
    if (blank >= 0 && !name) return focusLater(blank);
    if (blank >= 0)
      update(
        shown.map((row, at) => (at === blank ? { name, orcid: "" } : row)),
        true,
      );
    else update([...shown, { name, orcid: "" }], Boolean(name));
    focusLater(name ? "add" : shown.length);
  };
  const remove = (index: number) => {
    setActive(null);
    update(
      shown.filter((_, at) => at !== index),
      true,
    );
    focusLater("add");
  };
  /** Enter leads to the next person instead of doing anything to the whole form. */
  const onEnter = (index: number) => (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (index + 1 < shown.length) focusLater(index + 1);
    else if (!isBlank(shown[index]!)) add();
    // Focus moves after the next drawing; without a change nothing would draw.
    setActive(null);
  };
  const open = (props.suggestions ?? []).filter((name) => !shown.some((row) => row.name.trim() === name));
  const nothing = rows.every(isBlank);
  const hintId = `${id}-hint`;
  return (
    <div
      ref={group}
      role="group"
      aria-labelledby={`${id}-label`}
      aria-describedby={props.hint ? hintId : undefined}
      className="grid grid-cols-[10.25rem_minmax(0,1fr)] gap-x-4"
    >
      <div id={`${id}-label`} className="pt-[5px] text-ink-2">
        {props.label}
      </div>
      <div className="grid min-w-0 gap-2">
        {nothing && inheritedNames && (
          <p className="pt-[5px] text-muted italic">
            <Trans comment="Session details: the people entered for the whole project apply; {inheritedNames}: names">
              Wie im Projekt: {inheritedNames}
            </Trans>
          </p>
        )}
        {shown.map((row, index) => (
          <PersonRow
            // The position is the row's identity: a name is typed letter by letter and may repeat.
            key={index}
            index={index}
            row={row}
            problem={active === index ? null : problemOf(row)}
            removable={rows.length > 0}
            onEdit={(patch) => edit(index, patch)}
            onKeyDown={onEnter(index)}
            onFocus={() => setActive(index)}
            onLeave={() => {
              setActive(null);
              tidy(index);
            }}
            onRemove={() => remove(index)}
          />
        ))}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
          <Button size="sm" icon="plus" data-add onClick={() => add()}>
            <Trans comment="People of a dataset: button that adds an empty row">Person hinzufügen</Trans>
          </Button>
          {nothing && inheritedNames && (
            // An entry replaces the whole field: whoever only wants to add someone starts with the project's list.
            <Button
              size="sm"
              onClick={() => {
                update(toRows(props.inherited), true);
                focusLater("add");
              }}
            >
              <Trans comment="Session details: button that copies the project's people into the session">
                Liste des Projekts übernehmen
              </Trans>
            </Button>
          )}
          {open.length > 0 && (
            <span
              role="group"
              aria-label={t({
                comment: "People of a dataset: name of the group of suggested names",
                message: "Forschende an den Geräten",
              })}
              className="flex flex-wrap items-center gap-1.5"
            >
              <span className="text-[0.86rem] text-muted">
                <Trans comment="People of a dataset: in front of the suggested names">An den Geräten:</Trans>
              </span>
              {open.map((name) => (
                <Button key={name} size="sm" variant="ghost" icon="plus" onClick={() => add(name)}>
                  {name}
                </Button>
              ))}
            </span>
          )}
        </div>
        {props.hint && (
          <p id={hintId} className="max-w-[68ch] text-[0.86rem] text-muted">
            {props.hint}
          </p>
        )}
        {nothing && !inheritedNames && props.emptyHint && (
          <p className="max-w-[68ch] text-[0.86rem] text-muted">{props.emptyHint}</p>
        )}
      </div>
    </div>
  );
}

/** One person: name, ORCID iD, the button that removes the row, and below it what is wrong with the iD. */
// long-function: two inputs with their names for screen readers; the wording takes the lines, not the logic
function PersonRow(props: {
  index: number;
  row: Row;
  problem: Problem | null;
  /** The one empty row of an empty list stays; it has no button. */
  removable: boolean;
  onEdit: (patch: Partial<Row>) => void;
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  onFocus: () => void;
  onLeave: () => void;
  onRemove: () => void;
}) {
  const { i18n, t } = useLingui();
  const problemId = useId();
  const { row, problem } = props;
  const number = props.index + 1;
  const who =
    row.name.trim() ||
    t({ comment: "People of a dataset: stands for a person without a name yet", message: `Person ${number}` });
  const atName = problem === "nameless";
  const atOrcid = problem === "form" || problem === "checksum";
  return (
    <div
      data-person={props.index}
      onFocus={props.onFocus}
      onBlur={(event) => {
        if (event.currentTarget.contains(event.relatedTarget)) return;
        props.onLeave();
        // What is wrong only shows once the row is left; without sight nobody would notice it then.
        const left = problemOf(row);
        if (left) announce(i18n._(PROBLEM_TEXT[left]));
      }}
    >
      <div className="flex min-w-0 items-center gap-2">
        <TextInput
          className="min-w-0 flex-1"
          aria-label={t({ comment: "People of a dataset: name of the input", message: `Person ${number}: Name` })}
          aria-invalid={atName || undefined}
          aria-describedby={atName ? problemId : undefined}
          autoComplete="off"
          value={row.name}
          onChange={(event) => props.onEdit({ name: event.target.value })}
          onKeyDown={props.onKeyDown}
        />
        <TextInput
          className="w-[11.5rem] flex-none font-mono"
          aria-label={t({
            comment: "People of a dataset: name of the input for the ORCID iD",
            message: `Person ${number}: ORCID iD`,
          })}
          aria-invalid={problem === "form" || undefined}
          aria-describedby={atOrcid ? problemId : undefined}
          placeholder="0000-0000-0000-0000"
          autoComplete="off"
          spellCheck={false}
          value={row.orcid}
          onChange={(event) => props.onEdit({ orcid: event.target.value })}
          onKeyDown={props.onKeyDown}
        />
        {props.removable ? (
          <IconButton
            icon="close"
            size="sm"
            variant="ghost"
            label={t({ comment: "People of a dataset: button; {who}: the person's name", message: `${who} entfernen` })}
            onClick={props.onRemove}
          />
        ) : (
          <span className="w-7 flex-none" />
        )}
      </div>
      {problem && <ProblemText id={problemId} problem={problem} />}
    </div>
  );
}

/** The sentence below a row; the check digit is a hint, the rest an error. */
function ProblemText(props: { id: string; problem: Problem }) {
  const { i18n } = useLingui();
  const { problem } = props;
  return (
    <p
      id={props.id}
      className={`mt-1 flex items-start gap-1.5 text-[0.86rem] ${problem === "checksum" ? "text-warn" : "text-bad"}`}
    >
      <Icon name="warning" className="mt-[3px] size-3.5" />
      <span>{i18n._(PROBLEM_TEXT[problem])}</span>
    </p>
  );
}
