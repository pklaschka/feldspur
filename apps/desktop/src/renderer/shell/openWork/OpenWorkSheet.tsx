/**
 * The list “Offen” of a session (`OpenWorkSheet`), with its parts: a row per open work item (`OpenWorkItemRow`) and a
 * row per note of the researcher (`NoteRow`). The parts are used only within the list, so they are in the same file.
 */
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { Link, useNavigate } from "@tanstack/react-router";
import { useState, type ReactNode, type Ref } from "react";
import type { SourceNoteView } from "../../../shared/api/index.ts";
import { useErrorToast } from "../../errors/index.ts";
import { useSessionChangeMutation } from "../../files/index.ts";
import { formatDurationDigits } from "../../i18n/index.ts";
import type { OpenWorkItem } from "../../platform/index.ts";
import { Button, Caption, Checkbox } from "../../ui/index.ts";
import { getRoomAddress } from "../rooms.ts";
import { getRoomPlace, getRoomPlaceAddress } from "../search/index.ts";
import type { OpenWorkOfSession } from "./useOpenWork.ts";
import styles from "./OpenWorkSheet.module.css";

/** The stress marks of an open work item's sentence: what is between `<0>` and `</0>` is drawn bold. */
const STRESS_MARK = /<0>(.*?)<\/0>/;

/**
 * The list “Offen” below the button “10 offen” in a session's header (designs `zeitachse-offen`, `offen-leer`): how
 * many open work items there are and that exporting works anyway; the rooms' groups (“Material”, “Zeitachse · Uhren”
 * …), each open work item with its sentence and the link to its exact place; last the researcher's notes, which do not
 * count, each with a box that marks it done. With nothing open it says so and leads on to the export. A popover in the
 * top layer, hung at its button, which names it by `id`; Esc, a click elsewhere and following a link close it, and the
 * focus moves into it on opening.
 *
 * @param props.onToggle Told whether the list is open, after it opened or closed.
 */
export function OpenWorkSheet({
  ref,
  ...props
}: {
  id: string;
  ref: Ref<HTMLDialogElement>;
  openWorkOfSession: OpenWorkOfSession;
  onToggle: (isOpen: boolean) => void;
}) {
  const { i18n } = useLingui();
  const { sessionView, groups, openCount } = props.openWorkOfSession;
  const sessionId = sessionView.session.id;
  const headingId = `${props.id}-heading`;
  // Notes ticked while the list is open stay in it, ticked, so the row does not vanish under the pointer.
  const [noteIdsDoneHere, setNoteIdsDoneHere] = useState<ReadonlySet<string>>(new Set());
  const closeSheet = (event: { currentTarget: Element }) =>
    event.currentTarget.closest<HTMLDialogElement>("dialog")?.hidePopover();
  return (
    <dialog
      id={props.id}
      ref={ref}
      popover="auto"
      tabIndex={-1}
      aria-labelledby={headingId}
      className={styles.openWorkSheet}
      onToggle={(event) => {
        const isOpen = event.newState === "open";
        if (isOpen) event.currentTarget.focus();
        else setNoteIdsDoneHere(new Set());
        props.onToggle(isOpen);
      }}
    >
      {openCount > 0 ? (
        <OpenCountHeader headingId={headingId} openCount={openCount} />
      ) : (
        <NothingOpen headingId={headingId} sessionId={sessionId} onLeave={closeSheet} />
      )}
      {groups.map((group) => (
        <section key={group.id} className={styles.group} aria-labelledby={`${props.id}-${group.id}`}>
          <GroupHeading id={`${props.id}-${group.id}`} heading={i18n._(group.heading)} />
          <ul className={styles.rows}>
            {group.workItems.map((openWorkItem) => (
              <OpenWorkItemRow key={openWorkItem.id} openWorkItem={openWorkItem} onFollow={closeSheet} />
            ))}
          </ul>
        </section>
      ))}
      <NotesGroup
        id={`${props.id}-notes`}
        openWorkOfSession={props.openWorkOfSession}
        noteIdsDoneHere={noteIdsDoneHere}
        onDone={(noteId) => setNoteIdsDoneHere((noteIds) => new Set(noteIds).add(noteId))}
        onFollow={closeSheet}
      />
    </dialog>
  );
}

/**
 * The researcher's notes at the end of the list, which do not count: those not done, and those ticked while the list
 * is open. Nothing when there are none.
 */
function NotesGroup(props: {
  id: string;
  openWorkOfSession: OpenWorkOfSession;
  noteIdsDoneHere: ReadonlySet<string>;
  onDone: (noteId: string) => void;
  onFollow: (event: { currentTarget: Element }) => void;
}) {
  const { sessionView } = props.openWorkOfSession;
  const shownNotes = sessionView.sourceNotes.filter((note) => !note.done || props.noteIdsDoneHere.has(note.id));
  if (shownNotes.length === 0) return null;
  return (
    <section className={styles.group} aria-labelledby={props.id}>
      <GroupHeading
        id={props.id}
        heading={
          <Trans comment="Heading in the list “Offen” above the researcher's own work notes, which are not counted">
            Deine Notizen · zählen nicht mit
          </Trans>
        }
      />
      <ul className={styles.rows}>
        {shownNotes.map((note) => (
          <NoteRow
            key={note.id}
            note={note}
            sessionId={sessionView.session.id}
            sourceLabel={sessionView.sources.find((source) => source.id === note.sourceId)?.label ?? ""}
            onDone={() => props.onDone(note.id)}
            onFollow={props.onFollow}
          />
        ))}
      </ul>
    </section>
  );
}

/** The heading of a group of the list: a small line in capitals. */
function GroupHeading(props: { id: string; heading: ReactNode }) {
  return (
    <Caption as="h3" id={props.id} className={styles.groupHeading}>
      {props.heading}
    </Caption>
  );
}

/** The head of the list while something is open: “10 Punkte offen” and that exporting works anyway. */
function OpenCountHeader(props: { headingId: string; openCount: number }) {
  const { openCount } = props;
  // A plain box, not a header: inside the session's header that would be a second banner.
  return (
    <div className={styles.header}>
      <h2 id={props.headingId} className={styles.heading}>
        <Plural
          comment="Heading of the list “Offen”: how many things are still to be done in the session"
          value={openCount}
          one="# Punkt offen"
          other="# Punkte offen"
        />
      </h2>
      <p className={styles.headerNote}>
        <Trans comment="Beside the heading of the list “Offen”: open work items do not keep anyone from exporting">
          Ausgeben geht trotzdem
        </Trans>
      </p>
    </div>
  );
}

/** The head of the list when nothing is open: “Nichts offen.”, why, and the way on to the export. */
function NothingOpen(props: {
  headingId: string;
  sessionId: string;
  onLeave: (event: { currentTarget: Element }) => void;
}) {
  const navigate = useNavigate();
  return (
    <div className={styles.nothingOpen}>
      <h2 id={props.headingId} className={styles.nothingOpenHeading}>
        <Trans comment="Heading of the list “Offen” when nothing is left to do in the session">Nichts offen.</Trans>
      </h2>
      <p className={styles.nothingOpenText}>
        <Trans comment="Below “Nichts offen.” in the list “Offen”">
          Alle Originale liegen an ihrem Ort, jede Uhr ist abgeglichen, jede Scanseite eingeordnet, jeder Punkt
          entschieden.
        </Trans>
      </p>
      <div className={styles.onward}>
        <Button
          size="sm"
          variant="primary"
          iconEnd="arrow"
          onClick={(event) => {
            props.onLeave(event);
            void navigate(getRoomAddress(props.sessionId, "export"));
          }}
        >
          <Trans comment="Button in the list “Offen” when nothing is open: opens the room “Ausgabe”">Zur Ausgabe</Trans>
        </Button>
        <p className={styles.headerNote}>
          <Trans comment="Beside “Zur Ausgabe” in the list “Offen”: what the list does not count">
            Mitschreiben und Abtippen zählt diese Liste nicht.
          </Trans>
        </p>
      </div>
    </div>
  );
}

/** An open work item of the list: its sentence, stressed numbers and names bold, and the link to its place. */
function OpenWorkItemRow(props: { openWorkItem: OpenWorkItem; onFollow: (event: { currentTarget: Element }) => void }) {
  const { i18n } = useLingui();
  const { openWorkItem } = props;
  return (
    <li className={styles.row}>
      <span className={styles.rowText}>
        {getStressedParts(i18n._(openWorkItem.text)).map((part, partIndex) =>
          part.isStressed ? <strong key={partIndex}>{part.text}</strong> : part.text,
        )}
      </span>
      <Link {...openWorkItem.action.to} className={styles.rowLink} onClick={props.onFollow}>
        {i18n._(openWorkItem.action.label)}
      </Link>
    </li>
  );
}

/**
 * A note of the researcher: a box that marks it done, its file and point (“A-01 ab 12:30”) before its text, and the
 * link that opens it where it was written. A box the project file did not take reports it as a message at the upper
 * edge (the row has no room for a note) and stays as it was.
 */
function NoteRow(props: {
  note: SourceNoteView;
  sessionId: string;
  sourceLabel: string;
  onDone: () => void;
  onFollow: (event: { currentTarget: Element }) => void;
}) {
  const { note, sourceLabel } = props;
  const sessionChangeMutation = useSessionChangeMutation(props.sessionId);
  const showErrorToast = useErrorToast();
  const noteText = note.text;
  const fromMediaTimeText = note.fromMediaMs === null ? null : formatDurationDigits(note.fromMediaMs);
  const address = getRoomPlaceAddress(props.sessionId, getRoomPlace("note"), {
    source: note.sourceId,
    ...(note.fromMediaMs !== null && { at: note.fromMediaMs }),
  });
  return (
    <li className={styles.row}>
      <Checkbox
        className={styles.rowText}
        checked={note.done}
        onChange={(isDone) => {
          if (isDone) props.onDone();
          sessionChangeMutation.mutate((platform) => platform.updateSourceNote(note.id, { done: isDone }), {
            onError: showErrorToast,
          });
        }}
      >
        {fromMediaTimeText === null ? (
          <Trans comment="A work note in the list “Offen”: the short label of its file like T-02, then the note's text">
            {sourceLabel} {noteText}
          </Trans>
        ) : (
          <Trans comment="A work note in the list “Offen”: the short label of its file like A-01, the point in the file it starts at (m:ss), then the note's text">
            {sourceLabel} ab {fromMediaTimeText} {noteText}
          </Trans>
        )}
      </Checkbox>
      <Link
        {...address}
        state={{ highlightedSourceNoteId: note.id }}
        className={styles.rowLink}
        onClick={props.onFollow}
      >
        <Trans comment="Link at a work note in the list “Offen”: opens the note where it was written">Öffnen</Trans>
      </Link>
    </li>
  );
}

/**
 * Splits a translated sentence at its stress marks (`OpenWorkItem.text`): “<0>2</0> Originaldateien fehlen” gives “2”
 * stressed and “ Originaldateien fehlen” plain. A sentence without marks is one plain part.
 */
function getStressedParts(sentence: string): { text: string; isStressed: boolean }[] {
  // `split` with a capturing group keeps the captured text at the odd places.
  return sentence
    .split(STRESS_MARK)
    .map((text, partIndex) => ({ text, isStressed: partIndex % 2 === 1 }))
    .filter((part) => part.text !== "");
}
