/**
 * The bar of the room “Material” while files are chosen: how many, and what can be done with all of them at once.
 */
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import type { SessionView, SourceRow } from "../../../shared/api.ts";
import { getCurrentPlatform, useCommand, useCommandInfo } from "../../commands/index.ts";
import { MATERIAL_COMMANDS } from "./commands.ts";
import { formatErrorLine } from "../../errors/index.ts";
import { Button, Kbd, LinkButton, MenuButton, MenuItem, MenuSeparator, showToast } from "../../ui/index.ts";
import { DRAG_PICTURE_ID } from "./drag.ts";
import { getKindToSwitchAllTo } from "./fileTasks.ts";
import styles from "./SelectionBar.module.css";
import { material } from "./store.ts";
import { useSessionChange } from "./useSessionChange.ts";

/** How many short labels the picture under the pointer names; more would make it wider than a device. */
const SHOWN_LABELS = 3;

/**
 * The bar that takes the place of the filters while files are chosen. It says how many files are chosen and acts on
 * all of them as one undo step: put them under another device (a menu of the devices, and “Neues Gerät…”, which asks
 * for a name), move them into another session (a dialog), treat images as diary pages or photos, take them out of
 * the session. “Auswahl aufheben” (or Esc, while no dialog or menu is open) lets them go.
 * After a step that worked the selection is let go too. Use it only with at least one chosen file.
 *
 * @param props.rows The chosen files.
 */
export function SelectionBar(props: { rows: readonly SourceRow[]; view: SessionView }) {
  const { i18n, t } = useLingui();
  const { rows, view } = props;
  const sessionChangeMutation = useSessionChange(view.session.id);
  const chosenIds = rows.map((row) => row.id);
  const chosenCount = rows.length;
  const letGoOfAll = () => material.send({ type: "chooseNone" });
  const changeAndLetGo = (call: Parameters<typeof sessionChangeMutation.mutate>[0]) =>
    sessionChangeMutation.mutate(call, {
      onSuccess: letGoOfAll,
      onError: (error) => showToast({ text: formatErrorLine(error, i18n) }),
    });
  const sharedDeviceId = rows.every((row) => row.deviceId === rows[0]?.deviceId) ? rows[0]?.deviceId : undefined;
  const targetKind = getKindToSwitchAllTo(rows);
  return (
    <section
      className={styles.selectionBar}
      aria-label={t({ comment: "Name of the bar shown while files are chosen", message: "Auswahl" })}
    >
      <p className={styles.count} role="status">
        <Plural
          comment="In the bar shown while files are chosen; #: how many"
          value={chosenCount}
          one="# Datei gewählt"
          other="# Dateien gewählt"
        />
      </p>
      <DeviceMoveMenu
        view={view}
        sharedDeviceId={sharedDeviceId}
        chosenIds={chosenIds}
        onMoveTo={(deviceId) => changeAndLetGo((platform) => platform.moveSources(chosenIds, deviceId))}
      />
      {targetKind && (
        <Button size="sm" onClick={() => changeAndLetGo((platform) => platform.setSourcesKind(chosenIds, targetKind))}>
          {targetKind === "diary" ? (
            <Trans comment="Button in the bar of chosen files: the chosen photos become diary pages">
              Als Tagebuchseiten führen
            </Trans>
          ) : (
            <Trans comment="Button in the bar of chosen files: the chosen diary pages become photos">
              Als Fotos führen
            </Trans>
          )}
        </Button>
      )}
      <SessionMoveButton chosenIds={chosenIds} />
      <Button size="sm" onClick={() => changeAndLetGo((platform) => platform.removeSources(chosenIds))}>
        <Trans comment="Button in the bar of chosen files: removes them from the session; the originals stay">
          Aus dem Einsatz nehmen
        </Trans>
      </Button>
      <LetGoLink onLetGo={letGoOfAll} />
      <Hint />
      <DragPicture rows={rows} />
    </section>
  );
}

/** The button “Anderer Einsatz…” of the bar: opens the dialog that moves the chosen files into another session. */
function SessionMoveButton(props: { chosenIds: readonly string[] }) {
  return (
    <Button
      size="sm"
      onClick={() =>
        material.send({ type: "openFileDialog", dialog: { kind: "sessionMoveDialog", sourceIds: props.chosenIds } })
      }
    >
      <Trans comment="Button in the bar of chosen files: opens the dialog that moves them into another session">
        Anderer Einsatz…
      </Trans>
    </Button>
  );
}

/**
 * “Auswahl aufheben” with its key. Esc belongs to whatever lies on top (a dialog, a menu) before it lets the selection
 * go.
 */
function LetGoLink(props: { onLetGo: () => void }) {
  const command = useCommandInfo(MATERIAL_COMMANDS.chooseNone);
  useCommand(MATERIAL_COMMANDS.chooseNone, () => {
    if (!document.querySelector("dialog[open], :popover-open")) props.onLetGo();
  });
  return (
    <>
      <LinkButton onClick={props.onLetGo} aria-keyshortcuts={command.ariaKeys}>
        {command.label}
      </LinkButton>
      {command.keys && <Kbd>{command.keys}</Kbd>}
    </>
  );
}

/**
 * The button “Anderes Gerät” of the bar with the devices of the session as its menu, and “Neues Gerät…”, which opens
 * the dialog that asks for a name.
 *
 * @param props.sharedDeviceId The device that holds every chosen file, if there is one; it is not offered.
 * @param props.onMoveTo Called with the id of the device chosen.
 */
function DeviceMoveMenu(props: {
  view: SessionView;
  chosenIds: readonly string[];
  sharedDeviceId: string | null | undefined;
  onMoveTo: (deviceId: string) => void;
}) {
  const { t } = useLingui();
  return (
    <MenuButton
      size="sm"
      label={t({ comment: "Button in the bar of chosen files: opens the list of devices", message: "Anderes Gerät" })}
    >
      {props.view.allDevices
        .filter((device) => device.id !== props.sharedDeviceId)
        .map((device) => (
          <MenuItem key={device.id} onSelect={() => props.onMoveTo(device.id)}>
            {device.label}
          </MenuItem>
        ))}
      <MenuSeparator />
      <MenuItem
        onSelect={() =>
          material.send({
            type: "openFileDialog",
            dialog: { kind: "deviceMoveDialog", sourceIds: props.chosenIds, startOnNew: true },
          })
        }
      >
        <Trans comment="Entry in the list of devices for the chosen files: asks for the name of a new device">
          Neues Gerät…
        </Trans>
      </MenuItem>
    </MenuButton>
  );
}

/** How to choose more files with the pointer, below the buttons of the bar. */
function Hint() {
  const { t } = useLingui();
  const isMac = getCurrentPlatform() === "mac";
  const shiftKey = isMac ? "⇧" : t({ comment: "Name of the Shift key", message: "Umschalt" });
  const ctrlKey = isMac ? "⌘" : t({ comment: "Name of the Ctrl key", message: "Strg" });
  return (
    <p className={styles.hint}>
      <Trans comment="Hint in the bar of chosen files; {shiftKey}, {ctrlKey}: names of the Shift key and of Ctrl (Cmd on the Mac)">
        <Kbd>{shiftKey}</Kbd> + Klick wählt einen Bereich, <Kbd>{ctrlKey}</Kbd> + Klick einzelne Dateien. Zieh die
        Auswahl auf ein anderes Gerät.
      </Trans>
    </p>
  );
}

/**
 * What hangs on the pointer while the chosen files are dragged: how many, and the first short labels. Drawn outside
 * the window; the browser takes the picture of a drag from an element that is laid out.
 */
function DragPicture(props: { rows: readonly SourceRow[] }) {
  const labels = props.rows.slice(0, SHOWN_LABELS).map((row) => row.label);
  const count = props.rows.length;
  return (
    <p id={DRAG_PICTURE_ID} className={styles.dragPicture} aria-hidden="true">
      <Plural
        comment="Shown under the pointer while files are dragged; #: how many"
        value={count}
        one="# Datei"
        other="# Dateien"
      />
      <span>{labels.join(", ")}</span>
    </p>
  );
}
