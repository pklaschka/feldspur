/**
 * The bar of the room “Material” while files are chosen: how many, and what can be done with all of them at once.
 */
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import type { SessionView, SourceView } from "../../../shared/api.ts";
import { getCurrentPlatform, useCommandInfo, useEscapeCommand } from "../../commands/index.ts";
import { MATERIAL_COMMANDS } from "./commands.ts";
import { useErrorToast } from "../../errors/index.ts";
import { Button, Kbd, LinkButton, MenuButton, MenuItem, MenuSeparator } from "../../ui/index.ts";
import { DRAG_PICTURE_ID } from "./drag.ts";
import { formatFileCount } from "./fileCountText.ts";
import { getChosenPhotoStack, getKindToSwitchAllTo } from "./fileTasks.ts";
import { NewDeviceZone } from "./NewDeviceZone.tsx";
import styles from "./SelectionBar.module.css";
import { material } from "./store.ts";
import { useSessionChangeMutation } from "../../files/index.ts";

/** How many short labels the picture under the pointer names; more would make it wider than a device. */
const DRAG_PICTURE_LABEL_LIMIT = 3;

/**
 * The bar that lies over the filters while files are chosen, a soft band across the room as in the design
 * (`material-auswahl`); the room keeps the filters' place, so the list below does not move (`Room.module.css`). It says how many files are chosen and acts on all of them as one undo step: put them under
 * another device (a menu of the devices, and “Neues Gerät…”, which asks for a name), move them into another session
 * (a dialog), stack photos that show the same, treat images as diary pages or photos, take them out of the session. The link “Auswahl aufheben” after the buttons (or Esc, while no
 * dialog or menu is open) lets them go; a hint on choosing and dragging ends the line where there is room. While the chosen files are dragged, the buttons give way to the place for a
 * new device (`NewDeviceZone`). The room places it so that it stays at the top while the list scrolls beneath it.
 * After a step that worked the selection is let go too. Use it only with at least one chosen file.
 *
 * @param props.sources The chosen files.
 */
export function SelectionBar(props: { sources: readonly SourceView[]; sessionView: SessionView }) {
  const { t } = useLingui();
  const { sources } = props;
  const chosenSourceIds = sources.map((source) => source.id);
  const chosenCount = sources.length;
  const isDraggingChosen = material.useValue((state) => state.isDraggingChosen);
  return (
    <section
      className={styles.selectionBar}
      aria-label={t({ comment: "Name of the bar shown while files are chosen", message: "Auswahl" })}
    >
      <output className={styles.chosenCount}>
        <Plural
          comment="In the bar shown while files are chosen; #: how many"
          value={chosenCount}
          one="# Datei gewählt"
          other="# Dateien gewählt"
        />
      </output>
      {isDraggingChosen ? (
        <NewDeviceZone
          onOpenDialog={() =>
            material.send({
              type: "openFileDialog",
              dialog: { kind: "deviceMoveDialog", sourceIds: chosenSourceIds, startOnNew: true },
            })
          }
        />
      ) : (
        <ChosenFilesActions sources={sources} sessionView={props.sessionView} />
      )}
      <LetGoLink onLetGo={() => material.send({ type: "chooseNone" })} />
      {!isDraggingChosen && <ChoosingHint />}
      <DragPicture sources={sources} />
    </section>
  );
}

/**
 * The buttons of the bar, each acting on all chosen files as one undo step; after a step that worked the files are let
 * go.
 */
function ChosenFilesActions(props: { sources: readonly SourceView[]; sessionView: SessionView }) {
  const showErrorToast = useErrorToast();
  const { sources, sessionView } = props;
  const sessionChangeMutation = useSessionChangeMutation(sessionView.session.id);
  const chosenSourceIds = sources.map((source) => source.id);
  const changeAndLetGo = (sessionChange: Parameters<typeof sessionChangeMutation.mutate>[0]) =>
    sessionChangeMutation.mutate(sessionChange, {
      onSuccess: () => material.send({ type: "chooseNone" }),
      onError: showErrorToast,
    });
  const sharedDeviceId = sources.every((source) => source.deviceId === sources[0]?.deviceId)
    ? sources[0]?.deviceId
    : undefined;
  const kindToSwitchTo = getKindToSwitchAllTo(sources);
  const chosenPhotoStack = getChosenPhotoStack(sources);
  return (
    <>
      <DeviceMoveMenu
        sessionView={sessionView}
        sharedDeviceId={sharedDeviceId}
        chosenSourceIds={chosenSourceIds}
        onMoveTo={(deviceId) => changeAndLetGo((platform) => platform.moveSources(chosenSourceIds, deviceId))}
      />
      <SessionMoveButton chosenSourceIds={chosenSourceIds} />
      {chosenPhotoStack && (
        <Button
          size="sm"
          onClick={() =>
            changeAndLetGo((platform) => platform.stackPhotos(chosenPhotoStack.map((source) => source.id)))
          }
        >
          <Trans comment="Button in the bar of chosen files: the chosen photos show the same and become one stack that counts as one photo; the earliest lies on top">
            Stapeln
          </Trans>
        </Button>
      )}
      {kindToSwitchTo && (
        <Button
          size="sm"
          onClick={() => changeAndLetGo((platform) => platform.setSourcesKind(chosenSourceIds, kindToSwitchTo))}
        >
          {kindToSwitchTo === "diary" ? (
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
      <Button size="sm" onClick={() => changeAndLetGo((platform) => platform.removeSources(chosenSourceIds))}>
        <Trans comment="Button in the bar of chosen files: removes them from the session; the originals stay">
          Aus dem Einsatz nehmen
        </Trans>
      </Button>
    </>
  );
}

/** The button “Anderer Einsatz…” of the bar: opens the dialog that moves the chosen files into another session. */
function SessionMoveButton(props: { chosenSourceIds: readonly string[] }) {
  return (
    <Button
      size="sm"
      onClick={() =>
        material.send({
          type: "openFileDialog",
          dialog: { kind: "sessionMoveDialog", sourceIds: props.chosenSourceIds },
        })
      }
    >
      <Trans comment="Button in the bar of chosen files: opens the dialog that moves them into another session">
        Anderer Einsatz…
      </Trans>
    </Button>
  );
}

/**
 * The link “Auswahl aufheben” directly after the buttons, as in the design. Esc does the same; the key belongs to
 * whatever lies on top (a dialog, a menu) before it lets the selection go (`useEscapeCommand`).
 */
function LetGoLink(props: { onLetGo: () => void }) {
  const chooseNoneCommandInfo = useCommandInfo(MATERIAL_COMMANDS.chooseNone);
  useEscapeCommand(MATERIAL_COMMANDS.chooseNone, props.onLetGo);
  return (
    <LinkButton className={styles.letGo} onClick={props.onLetGo} aria-keyshortcuts={chooseNoneCommandInfo.ariaKeys}>
      {chooseNoneCommandInfo.label}
    </LinkButton>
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
  chosenSourceIds: readonly string[];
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
            dialog: { kind: "deviceMoveDialog", sourceIds: props.chosenSourceIds, startOnNew: true },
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
 * How to choose more files with the pointer and what dragging does, at the end of the bar. It gives way where the bar
 * is narrow; the same is said in the handbook.
 */
function ChoosingHint() {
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
 * What hangs on the pointer while the chosen files are dragged: how many, by their kind where they share one (“3
 * Fotos”), and the first short labels. Drawn outside
 * the window; the browser takes the picture of a drag from an element that is laid out.
 */
function DragPicture(props: { sources: readonly SourceView[] }) {
  const { i18n } = useLingui();
  const shownLabels = props.sources.slice(0, DRAG_PICTURE_LABEL_LIMIT).map((source) => source.label);
  return (
    <p id={DRAG_PICTURE_ID} className={styles.dragPicture} aria-hidden="true">
      {formatFileCount(props.sources, i18n)}
      <small className={styles.shownLabels}>{shownLabels.join(", ")}</small>
    </p>
  );
}
