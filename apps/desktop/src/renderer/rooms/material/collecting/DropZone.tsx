import { Trans } from "@lingui/react/macro";
import { useState, type DragEvent, type ReactNode } from "react";
import { usePlatform } from "../../../platform/index.ts";
import { Icon } from "../../../ui/index.ts";
import styles from "./DropZone.module.css";

/**
 * The area of the room “Material” that takes dropped files and folders: the whole room. While files hover over it, a
 * frame and one line say that they can be dropped; on the drop, their paths go to `onDrop`. While `isBusy` (a collecting run
 * runs) the area takes nothing and the pointer shows “not here”. It is marked `data-dropzone`, so the window's guard
 * against stray files (`shell/StrayDrop`) leaves it alone.
 *
 * @param props.onDrop Receives the paths of the dropped files and folders.
 */
export function DropZone(props: { isBusy: boolean; onDrop: (paths: string[]) => void; children: ReactNode }) {
  const platform = usePlatform();
  const [isFilesOver, setIsFilesOver] = useState(false);
  const allowDrop = (event: DragEvent) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = props.isBusy ? "none" : "copy";
    setIsFilesOver(!props.isBusy);
  };
  return (
    <div
      data-dropzone
      data-over={isFilesOver || undefined}
      className={styles.dropZone}
      onDragEnter={allowDrop}
      onDragOver={allowDrop}
      // Leaving for a child of the area is not leaving.
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsFilesOver(false);
      }}
      onDrop={(event) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        setIsFilesOver(false);
        if (!props.isBusy) props.onDrop([...event.dataTransfer.files].map((file) => platform.getPathForFile(file)));
      }}
    >
      {props.children}
      {isFilesOver && (
        <p className={styles.dropHint}>
          <Icon name="plus" />
          <Trans comment="Shown while files are dragged over the room “Material”">
            Loslassen, um die Dateien einzusammeln
          </Trans>
        </p>
      )}
    </div>
  );
}

/** Whether the drag carries files from outside the window, not text or a dragged row. */
function hasFiles(event: DragEvent) {
  return event.dataTransfer.types.includes("Files");
}
