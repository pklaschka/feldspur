import { useState } from "react";
import type { TranscriptLineView } from "../../../../shared/api.ts";
import { transcription } from "../store.ts";
import { createSerialQueue } from "./transcriptLineQueue.ts";
import {
  EMPTY_NEW_TRANSCRIPT_LINE_DRAFT,
  getNewTranscriptLineDraftWithFailedTranscriptLine,
  type NewTranscriptLine,
} from "./newTranscriptLineDraft.ts";
import { useTranscriptLineChangeFunction } from "./useTranscriptLineChangeFunction.ts";

/** What `useNewTranscriptLineCreation` gives the lines of a recording. */
export interface NewTranscriptLineCreation {
  /** The lines typed a moment ago that are on their way into the project, oldest first, shown at once. */
  transcriptLinesBeingCreated: readonly TranscriptLineView[];
  /** Why the last line could not be created; `null` when it could, and again once the next one is typed. */
  creationError: unknown;
  /** Creates a line: it shows at once and reaches the project after the ones typed before it. */
  createTranscriptLine: (newTranscriptLine: NewTranscriptLine) => void;
}

/** Ids of lines on their way begin with this, so none can be mistaken for a line of the project. */
const TRANSCRIPT_LINE_BEING_CREATED_ID_PREFIX = "line-being-created-";

/**
 * Creates the lines typed in the row at the bottom, one call after the other, so lines typed in quick succession keep
 * their order. A line shows at once (`transcriptLinesBeingCreated`) and gives way to the project's own as its call answers. If
 * the call fails, the line's text goes back into the draft of the recording (also when the recording was left
 * meanwhile) and `creationError` says why.
 *
 * @param source The open recording; hold one hook per open recording (a `key` on the component).
 */
export function useNewTranscriptLineCreation(
  sessionId: string,
  source: { id: string; startPlainDateTimeMs: number | null },
): NewTranscriptLineCreation {
  const changeTranscriptLines = useTranscriptLineChangeFunction(sessionId);
  const [serialQueue] = useState(createSerialQueue);
  const [transcriptLinesBeingCreated, setTranscriptLinesBeingCreated] = useState<readonly TranscriptLineView[]>([]);
  const [creationError, setCreationError] = useState<unknown>(null);
  const [createdTranscriptLineCount, setCreatedTranscriptLineCount] = useState(0);
  const createTranscriptLine = (newTranscriptLine: NewTranscriptLine) => {
    const transcriptLineBeingCreated: TranscriptLineView = {
      ...newTranscriptLine,
      id: `${TRANSCRIPT_LINE_BEING_CREATED_ID_PREFIX}${createdTranscriptLineCount}`,
      sourceId: source.id,
      plainDateTimeMs:
        source.startPlainDateTimeMs === null ? null : source.startPlainDateTimeMs + newTranscriptLine.atMediaMs,
      isUnreadImport: false,
    };
    setCreatedTranscriptLineCount(createdTranscriptLineCount + 1);
    setCreationError(null);
    setTranscriptLinesBeingCreated((transcriptLines) => [...transcriptLines, transcriptLineBeingCreated]);
    const forgetTranscriptLineBeingCreated = () =>
      setTranscriptLinesBeingCreated((transcriptLines) =>
        transcriptLines.filter((transcriptLine) => transcriptLine.id !== transcriptLineBeingCreated.id),
      );
    void serialQueue
      .run(() =>
        changeTranscriptLines(
          async (platform) => (await platform.addTranscriptLine(source.id, newTranscriptLine)).sessionView,
        ),
      )
      .then(forgetTranscriptLineBeingCreated, (error: unknown) => {
        forgetTranscriptLineBeingCreated();
        setCreationError(error);
        const newTranscriptLineDraft =
          transcription.get().newTranscriptLineDraftBySourceId[source.id] ?? EMPTY_NEW_TRANSCRIPT_LINE_DRAFT;
        transcription.send({
          type: "setNewTranscriptLineDraft",
          sourceId: source.id,
          newTranscriptLineDraft: getNewTranscriptLineDraftWithFailedTranscriptLine(
            newTranscriptLineDraft,
            newTranscriptLine,
          ),
        });
      });
  };
  return { transcriptLinesBeingCreated, creationError, createTranscriptLine };
}
