/**
 * The “Alle Tasten” (all keys) sheet, opened with F1 or from the help menu: every command that has a key, read from
 * the command registry, so the sheet cannot say something else than the keys do. The commands of the open room stand
 * first, then those that apply everywhere.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { HELP_COMMANDS, useKeyLabels, type Command } from "../commands/index.ts";
import { Caption, Dialog, Kbd } from "../ui/index.ts";
import { ALL_COMMANDS } from "./commands.ts";
import { getKeySections, type KeySection } from "./help.ts";
import { findRoom, type RoomEntry } from "./rooms.ts";
import { useOpenRoomId } from "./useOpenRoomId.ts";
import styles from "./KeySheet.module.css";

/**
 * The dialog “Alle Tasten” (F1): every command that has a key, with the key as it is on this keyboard. The commands
 * of the open room come first, then those that apply everywhere. The list is read from the command registry, so it
 * cannot contradict what the keys do. The caller holds whether it is open.
 */
export function KeySheet(props: { open: boolean; onClose: () => void }) {
  const { t } = useLingui();
  const roomId = useOpenRoomId();
  const room = roomId ? findRoom(roomId) : undefined;
  const keySections = getKeySections(ALL_COMMANDS, room?.id);
  const roomName = room && keySections.some((keySection) => keySection.id === "room") ? t(room.label) : null;
  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      size="md"
      isTextOnly
      title={
        roomName
          ? t({
              comment: "Heading of the sheet with all keyboard shortcuts; {roomName}: name of the open room",
              message: `Alle Tasten: ${roomName}`,
            })
          : t(HELP_COMMANDS.keys.label)
      }
    >
      <div className={styles.keySheet}>
        {keySections.map((keySection) => (
          <KeySectionGroup
            key={keySection.id}
            keySection={keySection}
            hint={keySection.id === "room" ? room?.keySheetHint : undefined}
          />
        ))}
        <p className={styles.footer}>
          <Trans comment="Foot of the sheet with all keyboard shortcuts; names of keys as printed on the keyboard">
            Esc schließt, was gerade offen ist. Tab und Umschalt+Tab gehen durch alle Bedienelemente.
          </Trans>
        </p>
      </div>
    </Dialog>
  );
}

/** One group of commands under its heading; `hint` is the room's row for what the keyboard does without a command. */
function KeySectionGroup(props: { keySection: KeySection; hint?: RoomEntry["keySheetHint"] }) {
  const { t } = useLingui();
  const sectionHeading =
    props.keySection.id === "room"
      ? t({ comment: "Heading on the sheet with all keys: keys of the open room", message: "In diesem Raum" })
      : t({ comment: "Heading on the sheet with all keys: keys that work everywhere in the app", message: "Überall" });
  return (
    <section aria-label={sectionHeading}>
      <Caption as="h2" className={styles.heading}>
        {sectionHeading}
      </Caption>
      <dl>
        {props.keySection.commands.map((command) => (
          <KeyRow key={command.id} command={command} />
        ))}
        {props.hint && (
          <div className={styles.keyRow}>
            <dt>{t(props.hint.keys)}</dt>
            <dd>{t(props.hint.label)}</dd>
          </div>
        )}
      </dl>
    </section>
  );
}

/** One command: its keys on this system, then what it does. */
function KeyRow(props: { command: Command }) {
  const { t } = useLingui();
  const keyLabels = useKeyLabels(props.command);
  return (
    <div className={styles.keyRow}>
      <dt>
        {keyLabels.map((keyParts) => (
          <Kbd key={keyParts.join(" ")} keys={keyParts} />
        ))}
      </dt>
      <dd>{t(props.command.label)}</dd>
    </div>
  );
}
