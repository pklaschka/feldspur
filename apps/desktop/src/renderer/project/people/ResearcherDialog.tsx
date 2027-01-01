/**
 * The dialog that adds a researcher or changes one: name, short label, ORCID iD and a remark. Opened from the part
 * “Forschende” (`Researchers.tsx`).
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useId, useState, type FormEvent } from "react";
import type { ResearcherInput, ResearcherView } from "../../../shared/api/index.ts";
import { ErrorNote } from "../../errors/index.ts";
import { Button, Dialog, Field, TextInput } from "../../ui/index.ts";
import { useResearchers } from "./useResearchers.ts";
import styles from "./ResearcherDialog.module.css";

const BLANK: ResearcherInput = { name: "", short: "", orcid: "", note: "" };

/**
 * The dialog “Person hinzufügen” or, with `researcher`, “Person bearbeiten”: name (required), short label, ORCID iD
 * and remark. Saving is one undo step; what the main process rejects (an ORCID iD with a wrong check digit) is said
 * inside the dialog, which then stays open. The caller holds `open`; the fields start fresh every time it opens.
 *
 * @param props.researcher The person to change; without it a new one is added.
 */
export function ResearcherDialog(props: { open: boolean; researcher?: ResearcherView; onClose: () => void }) {
  const { t } = useLingui();
  const formId = useId();
  return (
    <Dialog
      className={styles.researcherDialog}
      open={props.open}
      onClose={props.onClose}
      dismiss="esc"
      title={
        props.researcher
          ? t({ comment: "Heading of the dialog that changes a researcher", message: "Person bearbeiten" })
          : t({ comment: "Heading of the dialog that adds a researcher", message: "Person hinzufügen" })
      }
      description={<Trans>Nur der Name ist nötig. Alles hier kannst du später ändern.</Trans>}
      actions={
        <>
          <Button onClick={props.onClose}>
            <Trans comment="Button that leaves a dialog without doing anything">Abbrechen</Trans>
          </Button>
          <Button variant="primary" type="submit" form={formId}>
            {props.researcher ? (
              <Trans comment="Button that saves the changed researcher">Speichern</Trans>
            ) : (
              <Trans comment="Button that adds the researcher from the form">Hinzufügen</Trans>
            )}
          </Button>
        </>
      }
    >
      {props.open && <ResearcherForm id={formId} researcher={props.researcher} onDone={props.onClose} />}
    </Dialog>
  );
}

/** The dialog's form, made anew each time the dialog opens, so it starts from the person as they are now. */
function ResearcherForm(props: { id: string; researcher?: ResearcherView; onDone: () => void }) {
  const { t } = useLingui();
  const { saveResearcherMutation } = useResearchers();
  const [draft, setDraft] = useState<ResearcherInput>(() => {
    if (!props.researcher) return BLANK;
    const { name, short, orcid, note } = props.researcher;
    return { name, short, orcid, note };
  });
  const [hasTriedSubmit, setHasTriedSubmit] = useState(false);
  const change = (part: Partial<ResearcherInput>) => setDraft({ ...draft, ...part });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setHasTriedSubmit(true);
    // A second press while the first is on its way would add the person twice.
    if (!draft.name.trim() || saveResearcherMutation.isPending) return;
    saveResearcherMutation.mutate(
      { researcherId: props.researcher?.id, researcherInput: draft },
      { onSuccess: props.onDone },
    );
  };
  return (
    <form id={props.id} noValidate onSubmit={submit}>
      <NameAndShort draft={draft} nameMissing={hasTriedSubmit && !draft.name.trim()} onChange={change} />
      <Field
        label={t({ comment: "Researcher: label of the field for the ORCID iD", message: "ORCID iD" })}
        hint={<Trans>Freiwillig. 16 Zeichen in vier Blöcken, etwa 0000-0002-1825-0097.</Trans>}
      >
        <TextInput
          inputMode="numeric"
          autoComplete="off"
          value={draft.orcid}
          onChange={(event) => change({ orcid: event.target.value })}
        />
      </Field>
      <Field
        label={t({ comment: "Researcher: label of the field for a free remark or role", message: "Anmerkung" })}
        hint={<Trans>Freiwillig, etwa die Rolle oder „nur am 10.09. dabei“.</Trans>}
      >
        <TextInput autoComplete="off" value={draft.note} onChange={(event) => change({ note: event.target.value })} />
      </Field>
      {saveResearcherMutation.error && <ErrorNote error={saveResearcherMutation.error} />}
    </form>
  );
}

/** The first line of the form: the name, which is required, and the short label beside it. */
function NameAndShort(props: {
  draft: ResearcherInput;
  nameMissing: boolean;
  onChange: (part: Partial<ResearcherInput>) => void;
}) {
  const { t } = useLingui();
  const { draft } = props;
  return (
    <div className={styles.nameAndShort}>
      <Field
        label={t({ comment: "Researcher: label of the field for the full name", message: "Name" })}
        error={props.nameMissing && <Trans>Trag ein, wie die Person heißt.</Trans>}
      >
        <TextInput
          data-autofocus
          autoComplete="off"
          value={draft.name}
          onChange={(event) => props.onChange({ name: event.target.value })}
        />
      </Field>
      <Field
        label={t({
          comment: "Researcher: label of the field for the short label of up to four characters, such as “TB”",
          message: "Kürzel",
        })}
      >
        <TextInput
          maxLength={4}
          autoComplete="off"
          value={draft.short}
          placeholder={t({
            comment: "Researcher: placeholder in the empty field for the short label",
            message: "Initialen",
          })}
          onChange={(event) => props.onChange({ short: event.target.value })}
        />
      </Field>
    </div>
  );
}
