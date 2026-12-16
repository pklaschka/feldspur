/**
 * The bar of the room “Material” while files are chosen: how many, and what can be done with all of them at once.
 */
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useRef } from "react";
import type { SessionView, SourceView } from "../../../shared/api.ts";
import { getCurrentPlatform, useCommand, useCommandInfo } from "../../commands/index.ts";
import { MATERIAL_COMMANDS } from "./commands.ts";
import { formatErrorLine } from "../../errors/index.ts";
import { Button, Kbd, MenuButton, MenuItem, MenuSeparator, showToast } from "../../ui/index.ts";
import { DRAG_PICTURE_ID } from "./drag.ts";
import { getKindToSwitchAllTo } from "./fileTasks.ts";
import { NewDeviceZone } from "./NewDeviceZone.tsx";
import styles from "./SelectionBar.module.css";
import { material } from "./store.ts";
import { useSessionChangeMutation } from "./useSessionChangeMutation.ts";

/** How many short labels the picture under the pointer names; more would make it wider than a device. */
const SHOWN_LABELS = 3;

/**
 * The bar that lies over the filters while files are chosen; the room keeps their place, so the list below does not
 * move (`Room.module.css`). It says how many files are chosen and acts on all of them as one undo step: put them under
 * another device (a menu of the devices, and “Neues Gerät…”, which asks for a name), move them into another session
 * (a dialog), treat images as diary pages or photos, take them out of the session. “Auswahl aufheben” (or Esc, while no
 * dialog or menu is open) lets them go. While the chosen files are dragged, the buttons give way to the place for a
 * new device (`NewDeviceZone`). The room places it so that it stays at the top while the list scrolls beneath it.
 * After a step that worked the selection is let go too. Use it only with at least one chosen file.
 *
 * @param props.sources The chosen files.
 */
export function SelectionBar(props: { sources: readonly SourceView[]; sessionView: SessionView }) {
  const { t } = useLingui();
  const { sources } = props;
  const chosenIds = sources.map((source) => source.id);
  const chosenCount = sources.length;
  const isDraggingChosen = material.useValue((state) => state.isDraggingChosen);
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
      {isDraggingChosen ? (
        <NewDeviceZone
          onOpenDialog={() =>
            material.send({
              type: "openFileDialog",
              dialog: { kind: "deviceMoveDialog", sourceIds: chosenIds, startOnNew: true },
            })
          }
        />
      ) : (
        <>
          <ChosenFilesActions sources={sources} sessionView={props.sessionView} />
          <Hint />
        </>
      )}
      <LetGoButton onLetGo={() => material.send({ type: "chooseNone" })} />
      <DragPicture sources={sources} />
    </section>
  );
}

/**
 * The buttons of the bar, each acting on all chosen files as one undo step; after a step that worked the files are let
 * go.
 */
function ChosenFilesActions(props: { sources: readonly SourceView[]; sessionView: SessionView }) {
  const { i18n } = useLingui();
  const { sources, sessionView } = props;
  const sessionChangeMutation = useSessionChangeMutation(sessionView.session.id);
  const chosenIds = sources.map((source) => source.id);
  const changeAndLetGo = (call: Parameters<typeof sessionChangeMutation.mutate>[0]) =>
    sessionChangeMutation.mutate(call, {
      onSuccess: () => material.send({ type: "chooseNone" }),
      onError: (error) => showToast({ text: formatErrorLine(error, i18n) }),
    });
  const sharedDeviceId = sources.every((source) => source.deviceId === sources[0]?.deviceId)
    ? sources[0]?.deviceId
    : undefined;
  const targetKind = getKindToSwitchAllTo(sources);
  return (
    <>
      <DeviceMoveMenu
        sessionView={sessionView}
        sharedDeviceId={sharedDeviceId}
        chosenIds={chosenIds}
        onMoveTo={(deviceId) => changeAndLetGo((platform) => platform.moveSources(chosenIds, deviceId))}
      />
      <SessionMoveButton chosenIds={chosenIds} />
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
      <Button size="sm" onClick={() => changeAndLetGo((platform) => platform.removeSources(chosenIds))}>
        <Trans comment="Button in the bar of chosen files: removes them from the session; the originals stay">
          Aus dem Einsatz nehmen
        </Trans>
      </Button>
    </>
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

/** Whatever lies on top of the room and takes Esc for itself: an open dialog, menu or tooltip. */
const OPEN_OVERLAY_SELECTOR = "dialog[open], :popover-open";

/**
 * “Auswahl aufheben” with its key, at the end of the bar. Esc belongs to whatever lies on top (a dialog, a menu) before
 * it lets the selection go: what was open counts as the key goes down, because the browser may close a menu on that
 * same key before the command hears it.
 */
function LetGoButton(props: { onLetGo: () => void }) {
  const command = useCommandInfo(MATERIAL_COMMANDS.chooseNone);
  const wasOverlayOpenAtEscape = useRef(false);
  useEffect(() => {
    const noteOverlayAtEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape")
        wasOverlayOpenAtEscape.current = document.querySelector(OPEN_OVERLAY_SELECTOR) !== null;
    };
    // The note holds for one press only: a command from a menu entry later must not find it.
    const forgetOverlayAtEscape = () => {
      wasOverlayOpenAtEscape.current = false;
    };
    // Capture: before the menu or dialog and before the key binding of the command hear the key.
    window.addEventListener("keydown", noteOverlayAtEscape, { capture: true });
    window.addEventListener("keyup", forgetOverlayAtEscape, { capture: true });
    return () => {
      window.removeEventListener("keydown", noteOverlayAtEscape, { capture: true });
      window.removeEventListener("keyup", forgetOverlayAtEscape, { capture: true });
    };
  }, []);
  useCommand(MATERIAL_COMMANDS.chooseNone, () => {
    if (!wasOverlayOpenAtEscape.current && !document.querySelector(OPEN_OVERLAY_SELECTOR)) props.onLetGo();
  });
  return (
    <Button
      variant="ghost"
      size="sm"
      icon="close"
      className={styles.letGo}
      onClick={props.onLetGo}
      aria-keyshortcuts={command.ariaKeys}
    >
      {command.label}
      {command.keys && <Kbd>{command.keys}</Kbd>}
    </Button>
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
  sessionView: SessionView;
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
      {props.sessionView.allDevices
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

/**
 * How to choose more files with the pointer and what dragging does, after the buttons. It gives way where the bar is
 * narrow; the same is said in the handbook.
 */
function Hint() {
  const { t } = useLingui();
  const isMac = getCurrentPlatform() === "mac";
  const shiftKey = isMac ? "⇧" : t({ comment: "Name of the Shift key", message: "Umschalt" });
  return (
    <p className={styles.hint}>
      <Trans comment="Hint in the bar of chosen files; {shiftKey}: name of the Shift key">
        <Kbd>{shiftKey}</Kbd> + Klick wählt einen Bereich. Zieh Dateien auf ein anderes Gerät.
      </Trans>
    </p>
  );
}

/**
 * What hangs on the pointer while the chosen files are dragged: how many, and the first short labels. Drawn outside
 * the window; the browser takes the picture of a drag from an element that is laid out.
 */
function DragPicture(props: { sources: readonly SourceView[] }) {
  const labels = props.sources.slice(0, SHOWN_LABELS).map((source) => source.label);
  const count = props.sources.length;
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
