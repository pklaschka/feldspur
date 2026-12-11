import { Trans } from "@lingui/react/macro";
import { useState, type DragEvent, type ReactNode } from "react";
import { usePlatform } from "../../platform/index.ts";
import { Icon } from "../../ui/index.ts";
import styles from "./DropZone.module.css";

const carriesFiles = (event: DragEvent) => event.dataTransfer.types.includes("Files");

/**
 * The area of the room “Material” that takes dropped files and folders: the whole room. While files hover over it, a
 * frame and one line say that they can be dropped; on the drop, their paths go to `onDrop`. While `busy` (a collecting run
 * runs) the area takes nothing and the pointer shows “not here”. It is marked `data-dropzone`, so the window's guard
 * against stray files (`shell/StrayDrop`) leaves it alone.
 *
 * @param props.onDrop Receives the paths of the dropped files and folders.
 */
export function DropZone(props: { busy: boolean; onDrop: (paths: string[]) => void; children: ReactNode }) {
  const platform = usePlatform();
  const [over, setOver] = useState(false);
  const allow = (event: DragEvent) => {
    if (!carriesFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = props.busy ? "none" : "copy";
    setOver(!props.busy);
  };
  return (
    <div
      data-dropzone
      data-over={over || undefined}
      className={styles.dropZone}
      onDragEnter={allow}
      onDragOver={allow}
      // Leaving for a child of the area is not leaving.
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(event) => {
        if (!carriesFiles(event)) return;
        event.preventDefault();
        setOver(false);
        if (!props.busy) props.onDrop([...event.dataTransfer.files].map((file) => platform.pathForFile(file)));
      }}
    >
      {props.children}
      {over && (
        <p className={styles.hint}>
          <Icon name="plus" />
          <Trans comment="Shown while files are dragged over the room “Material”">
            Loslassen, um die Dateien einzusammeln
          </Trans>
        </p>
      )}
    </div>
  );
}
