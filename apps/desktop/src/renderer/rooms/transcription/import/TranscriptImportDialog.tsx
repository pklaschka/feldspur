/**
 * The dialog “Transkript importieren” of the room “Transkription”. Placeholder of package D (Stufe 6): the props are
 * the contract, the content follows.
 */
import type { ReactNode } from "react";
import type { SessionView, SourceView } from "../../../../shared/api.ts";

/** Properties of `TranscriptImportDialog`: fixed for Stufe 6, the room hands exactly these. */
export interface TranscriptImportDialogProps {
  sessionView: SessionView;
  /** The recording the lines are imported into. */
  source: SourceView;
  /** Closes the dialog (the room sends `closeTranscriptImport` to its store). */
  onClose: () => void;
}

/**
 * The dialog that takes a finished transcript file (SRT, VTT, JSON, TSV) over as lines of a recording, with a preview
 * of what the file holds. The room draws it while its store names a recording (`transcriptImportSourceId`); whoever
 * offers “Transkript importieren…” sends `openTranscriptImport`.
 */
export function TranscriptImportDialog(_props: TranscriptImportDialogProps): ReactNode {
  return null;
}
