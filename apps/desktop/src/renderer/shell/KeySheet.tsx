/**
 * The “Alle Tasten” (all keys) sheet, opened with F1 or from the help menu: every command that has a key, read from
 * the command registry, so the sheet cannot say something else than the keys do. In a room it has two columns: on the
 * left the commands of the room, grouped by its tasks, on the right those that apply everywhere.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { Fragment, type ReactNode } from "react";
import { HELP_COMMANDS, useKeyLabels, type Command, type KeySheetRow } from "../commands/index.ts";
import { Caption, Dialog, Kbd, Note } from "../ui/index.ts";
import { ALL_COMMANDS, APP_KEY_SHEET_ROWS } from "./commands.ts";
import { getKeySections, type KeySection } from "./help.ts";
import { findRoom } from "./rooms.ts";
import { useOpenRoomId } from "./useOpenRoomId.ts";
import styles from "./KeySheet.module.css";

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
  const keySections = getKeySections(ALL_COMMANDS, room, APP_KEY_SHEET_ROWS);
  const roomSections = keySections.filter((keySection) => keySection.id !== "app");
  const appSection = keySections.find((keySection) => keySection.id === "app");
  const roomName = room && roomSections.length > 0 ? t(room.label) : null;
  const roomHint = room?.keySheetHint;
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
      <div className={styles.columns} data-columns={roomName ? 2 : 1}>
        {roomSections.length > 0 && (
          <div className={styles.column}>
            {roomSections.map((keySection) => (
              <KeySectionGroup key={keySection.id} keySection={keySection}>
                {keySection.id === "room" && roomHint && <KeyRow keys={t(roomHint.keys)} label={t(roomHint.label)} />}
              </KeySectionGroup>
            ))}
          </div>
        )}
        <div className={styles.column}>
          {appSection && (
            <KeySectionGroup keySection={appSection}>
              <KeyRow
                keys={<Kbd>{t({ comment: "Name of a key as printed on the keyboard", message: "Esc" })}</Kbd>}
                label={t({
                  comment: "Sheet “Alle Tasten”, after the key Esc: it closes the dialog, menu or sheet that is open",
                  message: "Schließt, was gerade offen ist.",
                })}
              />
            </KeySectionGroup>
          )}
          <LetterKeysNote />
        </div>
      </div>
    </Dialog>
  );
}

/** The yellow note below “Überall”: when bare letters act as keys, and what Mod + Enter means. */
function LetterKeysNote() {
  return (
    <Note tone="warn" className={styles.note}>
      <Trans comment="Note on the sheet with all keyboard shortcuts; “Strg Enter” is the key combination Ctrl + Enter as printed on the keyboard">
        Buchstabentasten gelten, solange du nicht in einem Feld schreibst. <strong>Strg Enter</strong> heißt überall
        „festhalten und weiter“.
      </Trans>
    </Note>
  );
}

/** The foot of the sheet: how Tab moves. Printing the cheat sheet comes with stage 10. */
function KeySheetFooter() {
  return (
    <p className={styles.footer}>
      <Trans comment="Foot of the sheet with all keyboard shortcuts; names of keys as printed on the keyboard">
        Tab und Umschalt Tab gehen durch alle Bedienelemente.
      </Trans>
    </p>
  );
}

/** One group of rows under its heading; `children` are further rows at its end, for what has no command. */
function KeySectionGroup(props: { keySection: KeySection; children?: ReactNode }) {
  const { t } = useLingui();
  const sectionHeading = t(props.keySection.heading);
  return (
    <section aria-label={sectionHeading}>
      <Caption as="h2" className={styles.heading}>
        {sectionHeading}
      </Caption>
      <dl>
        {props.keySection.rows.map((row) => (
          <CommandKeyRow key={row.commands[0]?.id} keySheetRow={row} />
        ))}
        {props.children}
      </dl>
    </section>
  );
}

/**
 * The row of one command or of several that belong together: their keys on this system, then what they do (the
 * row's own words, else the commands' names). A run of like keys shows its first and last with “…” between.
 */
function CommandKeyRow({ keySheetRow }: { keySheetRow: KeySheetRow }) {
  const { t } = useLingui();
  const row = keySheetRow;
  const firstCommand = row.commands[0];
  const lastCommand = row.commands.at(-1);
  const shownCommands = row.isRange && firstCommand && lastCommand ? [firstCommand, lastCommand] : row.commands;
  return (
    <KeyRow
      keys={shownCommands.map((command, commandIndex) => (
        <Fragment key={command.id}>
          {row.isRange && commandIndex > 0 && <span aria-hidden="true">…</span>}
          <CommandKeys command={command} />
        </Fragment>
      ))}
      label={row.label ? t(row.label) : row.commands.map((command) => t(command.label)).join(", ")}
    />
  );
}

/** Every key of one command, as printed on this keyboard. */
function CommandKeys({ command }: { command: Command }) {
  const keyLabels = useKeyLabels(command);
  return keyLabels.map((keyParts) => <Kbd key={keyParts.join(" ")} keys={keyParts} />);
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
