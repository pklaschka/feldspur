import type { SourceRow } from "../../../shared/api.ts";
import { useMediaAddress } from "../../platform/index.ts";
import styles from "./FileStrip.module.css";

/** Properties of `FileStrip`. */
export interface FileStripProps {
  /** Name of the strip for screen readers: whose files these are. */
  label: string;
  files: readonly SourceRow[];
  selectedFileId: string;
  onSelect: (file: SourceRow) => void;
}

/**
 * A strip of files to choose one from, in the order of the time axis: a photo shows itself small, every other file
 * its short name. The chosen one is set off (`aria-pressed`). A strip longer than its place rolls sideways.
 */
export function FileStrip({ label, files, selectedFileId, onSelect }: FileStripProps) {
  const getMediaAddress = useMediaAddress();
  return (
    <div role="group" aria-label={label} className={styles.fileStrip}>
      {files.map((file) => (
        <button
          key={file.id}
          type="button"
          className={styles.file}
          aria-pressed={file.id === selectedFileId}
          aria-label={`${file.label} · ${file.fileName}`}
          onClick={() => onSelect(file)}
        >
          {file.previewable && !file.isPdf ? (
            <img className={styles.thumbnail} src={getMediaAddress(file.id)} alt="" loading="lazy" />
          ) : (
            file.label
          )}
        </button>
      ))}
    </div>
  );
}
