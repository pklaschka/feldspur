import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import type { RecordingTranscriptImportPreview } from "../../../../shared/api/index.ts";
import { usePlatform } from "../../../platform/index.ts";

/** What came of the transcript file chosen last: what it holds, or why it cannot be read. */
export type RecordingTranscriptFileOutcome =
  | { kind: "readable"; preview: RecordingTranscriptImportPreview }
  | { kind: "unreadable"; error: Error };

/**
 * The transcript file the import dialog is about. Asks for one with the system's dialog as soon as the import dialog
 * appears, and again with `chooseFile` (“Andere Datei…”); reads what the file holds and imports nothing.
 *
 * @param sourceId The recording the lines are for: it decides which of them are after its end.
 * @param onCancel The first question was cancelled, so there is no file to show; after that, cancelling keeps the
 * previous file.
 * @returns `fileOutcome` is `null` until the first file was chosen; `isChoosing` is true while the system's dialog is
 *   open or the file is being read.
 */
export function useRecordingTranscriptFile(sourceId: string, onCancel: () => void) {
  const platform = usePlatform();
  const [fileOutcome, setFileOutcome] = useState<RecordingTranscriptFileOutcome | null>(null);
  const { mutate, isPending } = useMutation({
    mutationFn: () => platform.previewRecordingTranscriptImport(sourceId),
    onSuccess: (preview) => {
      if (preview) setFileOutcome({ kind: "readable", preview });
      else if (fileOutcome === null) onCancel();
    },
    onError: (error) => setFileOutcome({ kind: "unreadable", error }),
  });
  const hasAskedRef = useRef(false);
  // Syncs the system's file dialog (outside React) with the import dialog appearing: it opens once, also when
  // StrictMode runs the effect twice.
  useEffect(() => {
    if (hasAskedRef.current) return;
    hasAskedRef.current = true;
    mutate();
  }, [mutate]);
  return { fileOutcome, chooseFile: () => mutate(), isChoosing: isPending };
}
