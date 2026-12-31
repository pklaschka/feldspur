import { Plural, Trans } from "@lingui/react/macro";
import type { FileCheckRun } from "../../../shared/api/index.ts";

/**
 * The sentence that says what Feldspur is doing while it checks or searches originals: which file of how many it
 * reads again (“Feldspur prüft die Originale: 3 von 12.”), or, in a search, how many files of the folder it has looked
 * at and then that it compares checksums. Shown on the page “Originaldateien” and in the room “Material”, so the
 * words and their translations exist once.
 *
 * @param props.activeRun The run as the main process says it (`FileCheckRun`).
 */
export function FileCheckRunHeadline(props: { activeRun: FileCheckRun }) {
  const { task, progress } = props.activeRun;
  const doneCount = progress?.done ?? 0;
  if (task === "checking") {
    const fileCount = progress?.total ?? 0;
    const currentNumber = Math.min(doneCount + 1, fileCount);
    return fileCount > 0 ? (
      <Trans comment="While every original is read again; {currentNumber}: the file in hand, {fileCount}: count of files">
        Feldspur prüft die Originale: {currentNumber} von {fileCount}.
      </Trans>
    ) : (
      <Trans comment="While every original is read again, before the first report">Feldspur prüft die Originale.</Trans>
    );
  }
  if (progress?.phase === "checking") {
    return (
      <Trans comment="While searching a folder, second step: files of the right size are compared by checksum">
        Feldspur vergleicht Prüfsummen.
      </Trans>
    );
  }
  return (
    <Plural
      comment="While searching a folder for originals, first step; the count of files looked at grows"
      value={doneCount}
      one="Feldspur durchsucht den Ordner: eine Datei angesehen."
      other="Feldspur durchsucht den Ordner: # Dateien angesehen."
    />
  );
}
