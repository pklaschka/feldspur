/**
 * The “Alle Tasten” (all keys) sheet, opened with F1 or from the help menu: every command that has a key, read from
 * the command registry, so the sheet cannot say something else than the keys do. In a room it has two columns: on the
 * left the commands of the room, grouped by its tasks, on the right those that apply everywhere.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { Fragment, type ReactNode } from "react";
import {
  HELP_COMMANDS,
  useCommandInfo,
  useKeyLabelParts,
  useKeyLabels,
  type Command,
  type KeySheetRow,
} from "../../commands/index.ts";
import { TIMELINE_COMMANDS } from "../../rooms/timeline/index.ts";
import { Caption, Dialog, Kbd, Note } from "../../ui/index.ts";
import { ALL_COMMANDS, SHARED_APP_KEY_SHEET_ROWS } from "../commands.ts";
import { getKeySheetSections, type KeySheetSection } from "./help.ts";
import { findRoom, type RoomId } from "../rooms.ts";
import { useOpenRoomId } from "../useOpenRoomId.ts";
import styles from "./KeySheet.module.css";

/** In this room Mod + Enter exports; the sheet then does not say that it records a decision and goes on. */
const ROOM_WHERE_MOD_ENTER_EXPORTS: RoomId = "export";

/**
 * The dialog “Alle Tasten” (F1): every command that has a key, with the key as it is on this keyboard. Related keys
 * share a row (“← → 1 s zurück, vor”). In a room the sheet is wide and has two columns, the room's commands on the
 * left under “In diesem Raum” and the names of its tasks, those that apply everywhere on the right; outside a room
 * there is only the latter. The list is read from the command registry, so it cannot contradict what the keys do.
 * The caller holds whether it is open.
 */
export function KeySheet(props: { open: boolean; onClose: () => void }) {
  const { t } = useLingui();
  const roomId = useOpenRoomId();
  const room = roomId ? findRoom(roomId) : undefined;
  const { roomSections, appSection } = getKeySheetSections(ALL_COMMANDS, room, SHARED_APP_KEY_SHEET_ROWS);
  const roomName = room && roomSections.length > 0 ? t(room.label) : null;
  return (
    <Dialog
      className={styles.keySheet}
      open={props.open}
      onClose={props.onClose}
      size={roomName ? "lg" : "md"}
      isTextOnly
      title={
        roomName
          ? t({
              comment: "Heading of the sheet with all keyboard shortcuts; {roomName}: name of the open room",
              message: `Alle Tasten: ${roomName}`,
            })
          : t(HELP_COMMANDS.keys.label)
      }
      actions={<KeySheetFooter />}
    >
      <div className={styles.columns} data-two-columns={roomName !== null || undefined}>
        {roomName && <RoomKeysColumn roomSections={roomSections} />}
        <AppKeysColumn appSection={appSection} saysModEnterRecords={roomId !== ROOM_WHERE_MOD_ENTER_EXPORTS} />
      </div>
    </Dialog>
  );
}

/** The left column: the keys of the open room, then those of its parts. */
function RoomKeysColumn({ roomSections }: { roomSections: readonly KeySheetSection[] }) {
  return (
    <div className={styles.column}>
      {roomSections.map((roomSection) => (
        <KeySheetSectionRows key={roomSection.scope} keySheetSection={roomSection} />
      ))}
    </div>
  );
}

/** The right column, the only one outside a room: the keys that apply everywhere, with Esc, and the note below them. */
function AppKeysColumn(props: { appSection: KeySheetSection; saysModEnterRecords: boolean }) {
  const { t } = useLingui();
  return (
    <div className={styles.column}>
      <KeySheetSectionRows keySheetSection={props.appSection}>
        <KeyRow
          keys={<Kbd keys={useKeyLabelParts("Escape")} />}
          label={t({
            comment: "Sheet “Alle Tasten”, after the key Esc: it closes the dialog, menu or sheet that is open",
            message: "Schließt, was gerade offen ist.",
          })}
        />
      </KeySheetSectionRows>
      <LetterKeysNote saysModEnterRecords={props.saysModEnterRecords} />
    </div>
  );
}

/** The yellow note below “Überall”: when bare letters act as keys, and what Mod + Enter means. */
function LetterKeysNote({ saysModEnterRecords }: { saysModEnterRecords: boolean }) {
  const recordDecisionKeyParts = useCommandInfo(TIMELINE_COMMANDS.recordDecision).keyParts;
  return (
    <Note tone="warn" className={styles.letterKeysNote}>
      <Trans comment="Note on the sheet with all keyboard shortcuts">
        Buchstabentasten gelten, solange du nicht in einem Feld schreibst.
      </Trans>
      {saysModEnterRecords && (
        <>
          {" "}
          <Trans comment="Note on the sheet with all keyboard shortcuts, after the sentence that letter keys apply while not typing in a field; “dort” is in a field; <0/>: the keys Ctrl + Enter (on the Mac Cmd + Enter) as printed on the keyboard">
            <Kbd keys={recordDecisionKeyParts} /> gilt auch dort: „festhalten und weiter“.
          </Trans>
        </>
      )}
    </Note>
  );
}

/** The footer of the sheet: how Tab moves. Printing the cheat sheet comes with stage 10. */
function KeySheetFooter() {
  const forwardKeyParts = useKeyLabelParts("Tab");
  const backwardKeyParts = useKeyLabelParts("Shift+Tab");
  return (
    <p className={styles.footer}>
      <Trans comment="Footer of the sheet with all keyboard shortcuts; <0/>: the key Tab, <1/>: the keys Shift + Tab, as printed on the keyboard">
        <Kbd keys={forwardKeyParts} /> und <Kbd keys={backwardKeyParts} /> gehen durch alle Bedienelemente.
      </Trans>
    </p>
  );
}

/** The rows of one section under its heading; `children` are further rows at its end, for what has no command. */
function KeySheetSectionRows(props: { keySheetSection: KeySheetSection; children?: ReactNode }) {
  const { t } = useLingui();
  const { heading, rows, hint } = props.keySheetSection;
  const sectionHeading = t(heading);
  return (
    <section aria-label={sectionHeading}>
      <Caption as="h2" className={styles.heading}>
        {sectionHeading}
      </Caption>
      <dl>
        {rows.map((row) => (
          <CommandKeyRow key={row.commands[0]?.id} keySheetRow={row} />
        ))}
        {hint && <KeyRow keys={t(hint.keys)} label={t(hint.label)} />}
        {props.children}
      </dl>
    </section>
  );
}

/**
 * The row of one command or of several that belong together: their keys on this system, then what they do (the
 * row's own words, else the commands' names). A series of like keys shows its first and last with “…” between.
 */
function CommandKeyRow({ keySheetRow }: { keySheetRow: KeySheetRow }) {
  const { t, i18n } = useLingui();
  const shiftKey = useKeyLabelParts("Shift").join("");
  const { commands, label: rowLabel, isKeySeries } = keySheetRow;
  const shownCommands = isKeySeries
    ? commands.filter((_, commandIndex) => commandIndex === 0 || commandIndex === commands.length - 1)
    : commands;
  return (
    <KeyRow
      keys={shownCommands.map((command, commandIndex) => (
        <Fragment key={command.id}>
          {commandIndex > 0 && " "}
          {isKeySeries && commandIndex > 0 && (
            <span className={styles.keySeriesEllipsis} aria-hidden="true">
              …
            </span>
          )}
          <CommandKeys command={command} isFollowed={!isKeySeries && commandIndex < shownCommands.length - 1} />
        </Fragment>
      ))}
      label={
        rowLabel
          ? i18n._({ ...rowLabel, values: { shiftKey } })
          : commands.map((command) => t(command.label)).join(", ")
      }
    />
  );
}

/**
 * Every key of one command, as printed on this keyboard, with “oder” between them, so they do not look like keys to
 * be pressed together. “oder” stays with the key after it when the keys take two lines.
 *
 * @param props.isFollowed Whether the keys of another command follow in the row: a comma then sets them apart, as in
 *   the words of the row (“Rückgängig, Wiederholen”).
 */
function CommandKeys({ command, isFollowed }: { command: Command; isFollowed: boolean }) {
  const keyLabels = useKeyLabels(command);
  return (
    <span className={styles.commandKeys}>
      {keyLabels.map((keyParts, keyIndex) => (
        <Fragment key={keyParts.join(" ")}>
          {/* The spaces do not show between flex items; they part the words for screen readers and when copied. */}
          {keyIndex > 0 && " "}
          {/* plain: only holds “oder”, the key and the comma together on a line; the keys are `<kbd>` */}
          <span className={styles.alternativeKey}>
            {keyIndex > 0 && (
              <>
                <Trans comment="Sheet “Alle Tasten”, between two keys that do the same: “F8 oder F3”">oder</Trans>{" "}
              </>
            )}
            <Kbd keys={keyParts} />
            {isFollowed && keyIndex === keyLabels.length - 1 && ","}
          </span>
        </Fragment>
      ))}
    </span>
  );
}

/** One row of the sheet: keys (or words in their place), then what they do. */
function KeyRow(props: { keys: ReactNode; label: string }) {
  return (
    <div className={styles.keyRow}>
      <dt>{props.keys}</dt>
      <dd>{props.label}</dd>
    </div>
  );
}
