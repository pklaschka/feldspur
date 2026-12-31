import type { SourceView } from "../../../../../../shared/api/index.ts";
import { useMediaAddress } from "../../../../../platform/index.ts";
import styles from "./FilePicker.module.css";

/** Properties of `FilePicker`. */
export interface FilePickerProps {
  /** Name of the row for screen readers: whose files these are. */
  label: string;
  files: readonly SourceView[];
  selectedFileId: string;
  onSelect: (file: SourceView) => void;
}

/**
 * A row of buttons that picks one file, in the order of the time axis: a photo shows itself small, every other file
 * its short name. The chosen one is set off (`aria-pressed`). A row longer than its place rolls sideways.
 */
export function FilePicker({ label, files, selectedFileId, onSelect }: FilePickerProps) {
  const getMediaAddress = useMediaAddress();
  return (
    <div role="group" aria-label={label} className={styles.filePicker}>
      {files.map((file) => (
        <button
          key={file.id}
          type="button"
          className={styles.file}
          aria-pressed={file.id === selectedFileId}
          aria-label={`${file.label} · ${file.fileName}`}
          onClick={() => onSelect(file)}
        >
          {file.previewable && !file.isPDF ? (
            <img className={styles.thumbnail} src={getMediaAddress(file.id)} alt="" loading="lazy" />
          ) : (
            file.label
          )}
        </button>
      ))}
    </div>
  );
}
