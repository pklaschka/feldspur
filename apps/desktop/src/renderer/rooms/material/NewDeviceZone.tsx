/**
 * The zone above the devices of the room “Material” that takes the chosen files for a device not yet in the list.
 */
import { Trans } from "@lingui/react/macro";
import { Icon } from "../../ui/index.ts";
import styles from "./NewDeviceZone.module.css";
import { useDropTarget } from "./useDropTarget.ts";

/**
 * A dashed zone shown while files are chosen: dropping them here, or pressing it, asks for the name of a new device
 * and puts the chosen files under it. It is a button, so it works without dragging.
 *
 * @param props.onOpenDialog Called when the files are dropped on the zone or it is pressed.
 */
export function NewDeviceZone(props: { onOpenDialog: () => void }) {
  const dropTarget = useDropTarget({ onDrop: props.onOpenDialog });
  return (
    <button type="button" className={styles.newDeviceZone} {...dropTarget.targetProps} onClick={props.onOpenDialog}>
      <Icon name="plus" />
      <span>
        <Trans comment="Zone above the list of devices while files are chosen; the bold part names it">
          <strong>Neues Gerät:</strong> Zieh die Auswahl hierher, wenn sie von einem Gerät stammt, das noch nicht in der
          Liste steht.
        </Trans>
      </span>
    </button>
  );
}
