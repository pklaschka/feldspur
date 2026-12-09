/**
 * The “Alle Tasten” (all keys) sheet, opened with F1 or from the help menu: every command that has a key, read from
 * the command registry, so the sheet cannot say something else than the keys do. The commands of the open room stand
 * first, then those that apply everywhere.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useParams } from "@tanstack/react-router";
import { useKeyLabels, type Command } from "../commands/index.ts";
import { Dialog, Kbd } from "../ui/index.ts";
import { ALL_COMMANDS, HELP_COMMANDS } from "./commands.ts";
import { keySections, type KeySection } from "./help.ts";
import { roomById } from "./rooms.ts";

/**
 * The dialog “Alle Tasten” (F1): every command that has a key, with the key as it is on this keyboard. The commands
 * of the open room come first, then those that apply everywhere. The list is read from the command registry, so it
 * cannot contradict what the keys do. The caller holds whether it is open.
 */
export function KeySheet(props: { open: boolean; onClose: () => void }) {
  const { t } = useLingui();
  const { room: roomId } = useParams({ strict: false });
  const room = roomId ? roomById(roomId) : undefined;
  const sections = keySections(ALL_COMMANDS, room?.id);
  const roomName = room && sections.some((section) => section.id === "room") ? t(room.label) : null;
  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      size="md"
      title={
        roomName
          ? t({
              comment: "Heading of the sheet with all keyboard shortcuts; {roomName}: name of the open room",
              message: `Alle Tasten: ${roomName}`,
            })
          : t(HELP_COMMANDS.keys.label)
      }
    >
      <div className="flex flex-col gap-4">
        {sections.map((section) => (
          <Section key={section.id} section={section} />
        ))}
        <p className="border-t border-line pt-3 text-[13px] text-muted">
          <Trans comment="Foot of the sheet with all keyboard shortcuts; names of keys as printed on the keyboard">
            Esc schließt, was gerade offen ist. Tab und Umschalt+Tab gehen durch alle Bedienelemente.
          </Trans>
        </p>
      </div>
    </Dialog>
  );
}

/** One group of commands under its heading. */
function Section(props: { section: KeySection }) {
  const { t } = useLingui();
  const title =
    props.section.id === "room"
      ? t({ comment: "Heading on the sheet with all keys: keys of the open room", message: "In diesem Raum" })
      : t({ comment: "Heading on the sheet with all keys: keys that work everywhere in the app", message: "Überall" });
  return (
    <section aria-label={title}>
      <h2 className="mb-1 text-xs font-semibold tracking-wider text-muted uppercase">{title}</h2>
      <dl>
        {props.section.commands.map((command) => (
          <KeyRow key={command.id} command={command} />
        ))}
      </dl>
    </section>
  );
}

/** One command: its keys on this system, then what it does. */
function KeyRow(props: { command: Command }) {
  const { t } = useLingui();
  const keys = useKeyLabels(props.command);
  return (
    <div className="flex items-baseline gap-3 py-[3px]">
      <dt className="flex w-48 flex-none flex-wrap gap-1.5">
        {keys.map((key) => (
          <Kbd key={key}>{key}</Kbd>
        ))}
      </dt>
      <dd className="min-w-0">{t(props.command.label)}</dd>
    </div>
  );
}
