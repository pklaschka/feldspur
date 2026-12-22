import { useState } from "react";
import type { TranscriptView } from "../../../../shared/api.ts";
import { transcription } from "../store.ts";
import { createSerialQueue } from "./lineQueue.ts";
import { EMPTY_NEW_LINE_DRAFT, getNewLineDraftWithFailedLine, type NewLine } from "./newLineDraft.ts";
import { useLineChangeFunction } from "./useLineChangeFunction.ts";

/** What `useNewLineCreation` gives the lines of a recording. */
export interface NewLineCreation {
  /** The lines typed a moment ago that are on their way into the project, oldest first, shown at once. */
  linesBeingCreated: readonly TranscriptView[];
  /** Why the last line could not be created; `null` when it could, and again once the next one is typed. */
  creationError: unknown;
  /** Creates a line: it shows at once and reaches the project after the ones typed before it. */
  createLine: (newLine: NewLine) => void;
}

/** Ids of lines on their way begin with this, so none can be mistaken for a line of the project. */
const LINE_BEING_CREATED_ID_PREFIX = "line-being-created-";

/**
 * Creates the lines typed in the row at the bottom, one call after the other, so lines typed in quick succession keep
 * their order. A line shows at once (`linesBeingCreated`) and gives way to the project's own as its call answers. If
 * the call fails, the line's text goes back into the draft of the recording (also when the recording was left
 * meanwhile) and `creationError` says why.
 *
 * @param source The open recording; hold one hook per open recording (a `key` on the component).
 */
export function useNewLineCreation(
  sessionId: string,
  source: { id: string; startPlainDateTimeMs: number | null },
): NewLineCreation {
  const changeLines = useLineChangeFunction(sessionId);
  const [serialQueue] = useState(createSerialQueue);
  const [linesBeingCreated, setLinesBeingCreated] = useState<readonly TranscriptView[]>([]);
  const [creationError, setCreationError] = useState<unknown>(null);
  const [createdLineCount, setCreatedLineCount] = useState(0);
  const createLine = (newLine: NewLine) => {
    const lineBeingCreated: TranscriptView = {
      ...newLine,
      id: `${LINE_BEING_CREATED_ID_PREFIX}${createdLineCount}`,
      sourceId: source.id,
      plainDateTimeMs: source.startPlainDateTimeMs === null ? null : source.startPlainDateTimeMs + newLine.atMediaMs,
      isUnreadImport: false,
    };
    setCreatedLineCount(createdLineCount + 1);
    setCreationError(null);
    setLinesBeingCreated((lines) => [...lines, lineBeingCreated]);
    const forgetLineBeingCreated = () =>
      setLinesBeingCreated((lines) => lines.filter((line) => line.id !== lineBeingCreated.id));
    void serialQueue
      .run(() => changeLines(async (platform) => (await platform.addTranscriptLine(source.id, newLine)).sessionView))
      .then(forgetLineBeingCreated, (error: unknown) => {
        forgetLineBeingCreated();
        setCreationError(error);
        const newLineDraft = transcription.get().newLineDraftBySourceId[source.id] ?? EMPTY_NEW_LINE_DRAFT;
        transcription.send({
          type: "setNewLineDraft",
          sourceId: source.id,
          newLineDraft: getNewLineDraftWithFailedLine(newLineDraft, newLine),
        });
      });
  };
  return { linesBeingCreated, creationError, createLine };
}
