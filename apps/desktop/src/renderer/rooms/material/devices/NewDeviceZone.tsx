/**
 * The place in the bar of chosen files (`SelectionBar.tsx`) that takes them for a device not yet in the list.
 */
import { Trans } from "@lingui/react/macro";
import { Icon } from "../../../ui/index.ts";
import styles from "./NewDeviceZone.module.css";
import { useDropTarget } from "./useDropTarget.ts";

/**
 * A dashed place that stands in for the buttons of the bar while the chosen files are dragged: dropping them here asks
 * for the name of a new device and puts the files under it. It is a button, so it also works when pressed; without a
 * drag the menu “Anderes Gerät” offers the same as “Neues Gerät…”.
 *
 * @param props.onOpenDialog Called when the files are dropped on the place or it is pressed.
 */
export function NewDeviceZone(props: { onOpenDialog: () => void }) {
  const dropTarget = useDropTarget({ onDrop: props.onOpenDialog });
  return (
    <button type="button" className={styles.newDeviceZone} {...dropTarget.targetProps} onClick={props.onOpenDialog}>
      <Icon name="plus" />
      <span className={styles.dropHint}>
        <Trans comment="Place in the bar of chosen files while they are dragged; the bold part names it">
          <strong>Neues Gerät:</strong> hier loslassen, wenn die Dateien von einem Gerät stammen, das noch nicht in der
          Liste steht
        </Trans>
      </span>
    </button>
  );
}
