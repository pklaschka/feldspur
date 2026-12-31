import { notifyManager } from "@tanstack/react-query";
import { useRef, useState } from "react";
import type { SourceView, TranscriptLineView } from "../../../../../shared/api.ts";
import { transcription, type NewTranscriptLineDraft } from "../../store.ts";
import { useIsMountedRef } from "../../leaving.ts";
import { createSerialQueue } from "../../serialQueue.ts";
import {
  EMPTY_NEW_TRANSCRIPT_LINE_DRAFT,
  getNewTranscriptLineDraftWithFailedTranscriptLine,
  getNewTranscriptLineDraftWithoutFailedTranscriptLine,
  hasTextOfFailedTranscriptLine,
  type NewTranscriptLine,
} from "./newTranscriptLineDraft.ts";
import { useTranscriptLineChangeFunction } from "../editedTranscriptLine/useTranscriptLineChangeFunction.ts";
import { useUnsavedTranscriptLineToast } from "../editedTranscriptLine/useUnsavedTranscriptLineToast.ts";

/** What `useNewTranscriptLineCreation` gives the lines of a recording. */
export interface NewTranscriptLineCreation {
  /** The lines typed a moment ago that are on their way into the project, oldest first, shown at once. */
  transcriptLinesBeingCreated: readonly TranscriptLineView[];
  /** Why the last line could not be created; `null` when it could, and again once the next one is typed. */
  creationError: unknown;
  /** Creates a line: it shows at once and reaches the project after the ones typed before it. */
  createTranscriptLine: (newTranscriptLine: NewTranscriptLine) => void;
}

/** A line on its way, and what became of it. */
interface TranscriptLineBeingCreated {
  transcriptLine: TranscriptLineView;
  /** The id of the project's own line once the call has answered. */
  createdTranscriptLineId: string | null;
}

/** Ids of lines on their way begin with this, so none can be mistaken for a line of the project. */
const TRANSCRIPT_LINE_BEING_CREATED_ID_PREFIX = "transcript-line-being-created-";

/**
 * Creates the lines typed in the row at the bottom, one call after the other, so lines typed in quick succession keep
 * their order. A line shows at once (`transcriptLinesBeingCreated`) and gives way to the project's own as its call
 * answers. If the call fails, the line's text goes back into the draft of the recording and `creationError` says why;
 * when the recording was left meanwhile, a message says so and leads back to it. The band “Nicht gespeichert” can run
 * the call again (“Erneut versuchen”): the text then leaves the draft, and if it is no longer there, because it was
 * sent again or deleted, nothing is created, so no line comes twice.
 *
 * @param sessionId The session of the recording.
 * @param source The open recording; hold one hook per open recording (a `key` on the component).
 * @param projectTranscriptLines The lines of the recording that the project holds.
 */
export function useNewTranscriptLineCreation(
  sessionId: string,
  source: Pick<SourceView, "id" | "label" | "startPlainDateTimeMs">,
  projectTranscriptLines: readonly TranscriptLineView[],
): NewTranscriptLineCreation {
  const changeTranscriptLines = useTranscriptLineChangeFunction(sessionId);
  const [serialQueue] = useState(createSerialQueue);
  const { transcriptLinesBeingCreated, showTranscriptLine, forgetTranscriptLine, replaceTranscriptLine } =
    useTranscriptLinesBeingCreated(projectTranscriptLines);
  const [creationError, setCreationError] = useState<unknown>(null);
  const [createdTranscriptLineCount, setCreatedTranscriptLineCount] = useState(0);
  const isMountedRef = useIsMountedRef();
  const failedTexts = useFailedTranscriptLineTexts(source.id);
  const showUnsavedTranscriptLineToast = useUnsavedTranscriptLineToast(sessionId, source, null);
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
    failedTexts.forgetTexts();
    setCreationError(null);
    showTranscriptLine(transcriptLineBeingCreated);
    let isTextBackInDraft = false;
    let createdTranscriptLineId = "";
    void serialQueue
      .run(() =>
        changeTranscriptLines(async (platform) => {
          if (isTextBackInDraft && !failedTexts.hasText(newTranscriptLine)) {
            setCreationError(null);
            return platform.getSession(sessionId);
          }
          const { sessionView, transcriptLineId } = await platform.addTranscriptLine(source.id, newTranscriptLine);
          if (isTextBackInDraft) {
            failedTexts.takeTextOut(newTranscriptLine);
            setCreationError(null);
          }
          createdTranscriptLineId = transcriptLineId;
          return sessionView;
        }),
      )
      .then(
        () => replaceTranscriptLine(transcriptLineBeingCreated.id, createdTranscriptLineId),
        (error: unknown) => {
          forgetTranscriptLine(transcriptLineBeingCreated.id);
          setCreationError(error);
          isTextBackInDraft = true;
          failedTexts.giveTextBack(newTranscriptLine);
          if (!isMountedRef.current) showUnsavedTranscriptLineToast(error);
        },
      );
  };
  return { transcriptLinesBeingCreated, creationError, createTranscriptLine };
}

/**
 * The texts of lines that could not be created, in the draft of the recording: gives them back in the order they were
 * typed and takes them out again.
 */
function useFailedTranscriptLineTexts(sourceId: string) {
  // The lines whose text came back since the last line was sent, oldest first.
  const failedTranscriptLinesRef = useRef<readonly NewTranscriptLine[]>([]);
  return {
    giveTextBack: (failedTranscriptLine: NewTranscriptLine) => {
      const earlierFailedTranscriptLines = failedTranscriptLinesRef.current;
      failedTranscriptLinesRef.current = [...earlierFailedTranscriptLines, failedTranscriptLine];
      changeNewTranscriptLineDraft(sourceId, (newTranscriptLineDraft) =>
        getNewTranscriptLineDraftWithFailedTranscriptLine(
          newTranscriptLineDraft,
          failedTranscriptLine,
          earlierFailedTranscriptLines,
        ),
      );
    },
    hasText: (failedTranscriptLine: NewTranscriptLine) =>
      hasTextOfFailedTranscriptLine(getNewTranscriptLineDraftOfRecording(sourceId), failedTranscriptLine),
    takeTextOut: (failedTranscriptLine: NewTranscriptLine) =>
      changeNewTranscriptLineDraft(sourceId, (newTranscriptLineDraft) =>
        getNewTranscriptLineDraftWithoutFailedTranscriptLine(newTranscriptLineDraft, failedTranscriptLine),
      ),
    /** The draft was sent as a line, and with it the texts in it. */
    forgetTexts: () => {
      failedTranscriptLinesRef.current = [];
    },
  };
}

/**
 * The lines on their way. Each stands in the list until the project's own line does: the answer reaches the cache
 * before the components are told, and a line forgotten right away would be gone for a moment.
 */
function useTranscriptLinesBeingCreated(projectTranscriptLines: readonly TranscriptLineView[]) {
  const [linesBeingCreated, setLinesBeingCreated] = useState<readonly TranscriptLineBeingCreated[]>([]);
  const projectTranscriptLineIds = new Set(projectTranscriptLines.map(({ id }) => id));
  const forgetTranscriptLine = (transcriptLineId: string) =>
    setLinesBeingCreated((lines) => lines.filter(({ transcriptLine }) => transcriptLine.id !== transcriptLineId));
  return {
    transcriptLinesBeingCreated: linesBeingCreated
      .filter(({ createdTranscriptLineId }) => !projectTranscriptLineIds.has(createdTranscriptLineId ?? ""))
      .map(({ transcriptLine }) => transcriptLine),
    showTranscriptLine: (transcriptLine: TranscriptLineView) =>
      setLinesBeingCreated((lines) => [...lines, { transcriptLine, createdTranscriptLineId: null }]),
    forgetTranscriptLine,
    /** The project has the line: it gives way as the project's own shows. */
    replaceTranscriptLine: (transcriptLineId: string, createdTranscriptLineId: string) => {
      setLinesBeingCreated((lines) =>
        lines.map((line) =>
          line.transcriptLine.id === transcriptLineId ? { ...line, createdTranscriptLineId } : line,
        ),
      );
      // Runs after the cache has told the components of the answer, also when that line was taken back again.
      notifyManager.schedule(() => forgetTranscriptLine(transcriptLineId));
    },
  };
}

/** Changes the draft of a recording's new line in the room's store, from what it holds at that moment. */
function changeNewTranscriptLineDraft(
  sourceId: string,
  getChangedDraft: (newTranscriptLineDraft: NewTranscriptLineDraft) => NewTranscriptLineDraft,
): void {
  transcription.send({
    type: "setNewTranscriptLineDraft",
    sourceId,
    newTranscriptLineDraft: getChangedDraft(getNewTranscriptLineDraftOfRecording(sourceId)),
  });
}

function getNewTranscriptLineDraftOfRecording(sourceId: string) {
  return transcription.get().newTranscriptLineDraftBySourceId[sourceId] ?? EMPTY_NEW_TRANSCRIPT_LINE_DRAFT;
}
