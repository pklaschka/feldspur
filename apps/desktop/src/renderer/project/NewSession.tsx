/**
 * Creating a session: name, date and place. The same three fields appear in the dialog “Neuer Einsatz” and, in a
 * project that has no session yet, directly on the overview next to a preview of the header (`FirstSession`, #196).
 * After creating, the new session opens in its first room.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useNavigate } from "@tanstack/react-router";
import { useId, useState, type FormEvent } from "react";
import type { NewSessionInput } from "../../shared/api.ts";
import { ErrorNote } from "../errors/index.ts";
import { formatDate } from "../i18n/index.ts";
import { Button, Dialog, Field, Sheet, TextInput } from "../ui/index.ts";
import { today } from "./timeZones.ts";
import { useProject } from "./useProject.ts";
import { addedSession, useSessions } from "./useSessions.ts";

/**
 * The form's state and what sending it does.
 *
 * @param onDone Called once the session exists, before the app moves on to it (the dialog closes itself here).
 * @returns The `draft` with `change`, `submit` for the form, `checked` (true once sending was tried, so missing
 *   fields show their error) and the call's `error` and `pending`.
 */
function useNewSession(onDone?: () => void) {
  const navigate = useNavigate();
  const { project } = useProject();
  const { create } = useSessions();
  const [draft, setDraft] = useState<NewSessionInput>(() => ({ title: "", date: today(), place: "" }));
  const [checked, setChecked] = useState(false);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setChecked(true);
    // A second press while the first is on its way would create the session twice.
    if (!draft.title.trim() || !draft.date || create.isPending) return;
    create.mutate(
      { title: draft.title.trim(), date: draft.date, place: draft.place.trim() },
      {
        onSuccess: (after) => {
          const sessionId = addedSession(project, after);
          onDone?.();
          if (sessionId) void navigate({ to: "/session/$sessionId/$room", params: { sessionId, room: "material" } });
        },
      },
    );
  };
  return {
    draft,
    change: (part: Partial<NewSessionInput>) => setDraft({ ...draft, ...part }),
    submit,
    checked,
    error: create.error,
    pending: create.isPending,
  };
}

/** Name, date and place of the session to create. */
function Fields(props: { form: ReturnType<typeof useNewSession> }) {
  const { t } = useLingui();
  const { draft, change, checked } = props.form;
  return (
    <>
      <Field
        label={t({ comment: "New session: label of the field for its name", message: "Name" })}
        error={checked && !draft.title.trim() && <Trans>Gib dem Einsatz einen Namen.</Trans>}
      >
        <TextInput
          data-autofocus
          value={draft.title}
          placeholder={t({
            comment: "New session: example in the empty field for the name",
            message: "z. B. Wochenmarkt Südstadt",
          })}
          onChange={(event) => change({ title: event.target.value })}
        />
      </Field>
      <div className="grid grid-cols-[10.5rem_minmax(0,1fr)] gap-3">
        <Field
          label={t({ comment: "New session: label of the field for the day in the field", message: "Datum" })}
          error={checked && !draft.date && <Trans>Trag den Tag ein, an dem du im Feld warst.</Trans>}
        >
          <TextInput type="date" value={draft.date} onChange={(event) => change({ date: event.target.value })} />
        </Field>
        <Field label={t({ comment: "New session: label of the field for the place", message: "Ort" })}>
          <TextInput
            value={draft.place}
            placeholder={t({ comment: "New session: placeholder in the field for the place", message: "freiwillig" })}
            onChange={(event) => change({ place: event.target.value })}
          />
        </Field>
      </div>
      {props.form.error && <ErrorNote error={props.form.error} />}
    </>
  );
}

/**
 * The dialog “Neuer Einsatz”: name, date and place of a new session. On “Einsatz anlegen” the session is created and
 * opened in its first room. The caller holds `open`; the fields start fresh every time the dialog opens.
 */
export function NewSession(props: { open: boolean; onClose: () => void }) {
  const { t } = useLingui();
  const formId = useId();
  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      dismiss="esc"
      title={t({ comment: "Heading of the dialog that creates a session", message: "Neuer Einsatz" })}
      description={<Trans>Ein Einsatz ist ein Tag im Feld. Alles hier kannst du später ändern.</Trans>}
      actions={
        <>
          <Button onClick={props.onClose}>
            <Trans comment="Button that leaves a dialog without doing anything">Abbrechen</Trans>
          </Button>
          <CreateButton form={formId} />
        </>
      }
    >
      {props.open && <DialogForm id={formId} onDone={props.onClose} />}
    </Dialog>
  );
}

function CreateButton(props: { form?: string; disabled?: boolean }) {
  return (
    <Button variant="primary" type="submit" form={props.form} disabled={props.disabled}>
      <Trans comment="Button that creates the session from the form">Einsatz anlegen</Trans>
    </Button>
  );
}

function DialogForm(props: { id: string; onDone: () => void }) {
  const form = useNewSession(props.onDone);
  return (
    <form id={props.id} noValidate className="mt-3 grid gap-3.5" onSubmit={form.submit}>
      <Fields form={form} />
    </form>
  );
}

/** What a room is for, as the outlook of an empty project lists it. */
export interface RoomOutlook {
  name: string;
  /** Half a sentence on what happens there. */
  what: string;
}

/**
 * The empty state of a project: the form on the left, on the right how the session will stand in the header and the
 * rooms that follow. In a narrow window the preview moves below the form.
 *
 * @param props.rooms The rooms of a session in their order, as an outlook on the work ahead.
 */
export function FirstSession(props: { rooms: readonly RoomOutlook[] }) {
  const form = useNewSession();
  return (
    <div className="mx-auto flex max-w-[64rem] flex-wrap items-start gap-x-10 gap-y-8 px-6 py-10">
      <div className="w-full max-w-[28rem]">
        <h2 className="text-[22px] leading-tight font-semibold">
          <Trans comment="Heading on the overview of a project without sessions">Noch kein Einsatz</Trans>
        </h2>
        <p className="mt-1 text-ink-2">
          <Trans>Ein Einsatz ist ein Tag im Feld. Leg den ersten an, dann sammelst du sein Material ein.</Trans>
        </p>
        <form noValidate className="mt-5 grid gap-3.5" onSubmit={form.submit}>
          <Fields form={form} />
          <div>
            <CreateButton disabled={form.pending} />
          </div>
        </form>
      </div>
      <HeadPreview draft={form.draft} rooms={props.rooms} />
    </div>
  );
}

/**
 * How the session will stand in the header, in the header's own type, and below it the rooms. The header line is
 * hidden from screen readers: it only repeats what the fields say.
 */
function HeadPreview(props: { draft: NewSessionInput; rooms: readonly RoomOutlook[] }) {
  const { i18n, t } = useLingui();
  const title = props.draft.title.trim();
  const place = props.draft.place.trim();
  // A field still empty shows what will stand there, paler than what is already typed.
  const pale = "text-muted";
  return (
    <Sheet
      className="max-w-[34rem] min-w-[min(100%,22rem)] flex-1"
      heading={
        <span className="font-sans text-[13px] font-normal text-muted">
          <Trans comment="Heading of the preview next to the form for the first session">
            So steht der Einsatz dann oben
          </Trans>
        </span>
      }
    >
      <div aria-hidden="true" className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="font-serif text-[15px] text-muted italic">
          {props.draft.date
            ? formatDate(props.draft.date, i18n.locale)
            : t({ comment: "Preview: stands where the date will be", message: "Datum" })}
        </span>
        <span className={`min-w-0 font-serif text-[22px] leading-tight font-semibold break-words ${title ? "" : pale}`}>
          {title || t({ comment: "Preview: stands where the session's name will be", message: "Name" })}
        </span>
        <span className="text-muted">
          {place || t({ comment: "Preview: stands where the place will be", message: "Ort" })}
        </span>
      </div>
      <p className="mt-5 text-[13px] text-muted">
        <Trans>Danach führen fünf Räume durch den Einsatz</Trans>
      </p>
      <ol className="mt-2 grid gap-2">
        {props.rooms.map((room, index) => (
          <li key={room.name} className="flex items-baseline gap-2.5">
            <span className="w-4 flex-none text-end font-serif text-muted tabular-nums">{index + 1}</span>
            <span>
              <span className="font-semibold">{room.name}</span>
              <span className="text-ink-2"> · {room.what}</span>
            </span>
          </li>
        ))}
      </ol>
    </Sheet>
  );
}
