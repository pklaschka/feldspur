import { useEffect, useRef, useState } from "react";
import type { SourceView, TranscriptLineView } from "../../../../shared/api.ts";
import { transcription, type NewTranscriptLineDraft } from "../store.ts";
import { createSerialQueue } from "./transcriptLineQueue.ts";
import {
  EMPTY_NEW_TRANSCRIPT_LINE_DRAFT,
  getNewTranscriptLineDraftWithFailedTranscriptLine,
  getNewTranscriptLineDraftWithoutFailedTranscriptLine,
  hasTextOfFailedTranscriptLine,
  type NewTranscriptLine,
} from "./newTranscriptLineDraft.ts";
import { useTranscriptLineChangeFunction } from "./useTranscriptLineChangeFunction.ts";
import { useUnsavedTranscriptLineToast } from "./useUnsavedTranscriptLineToast.ts";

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

const getNewTranscriptLineDraftOfRecording = (sourceId: string) =>
  transcription.get().newTranscriptLineDraftBySourceId[sourceId] ?? EMPTY_NEW_TRANSCRIPT_LINE_DRAFT;

/** Tells whether the component is still there, for a call that comes back after the recording was left. */
function useIsShownRef() {
  const isShownRef = useRef(false);
  // Syncs the ref with the component being in the document.
  useEffect(() => {
    isShownRef.current = true;
    return () => {
      isShownRef.current = false;
    };
  }, []);
  return isShownRef;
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
 * Creates the lines typed in the row at the bottom, one call after the other, so lines typed in quick succession keep
 * their order. A line shows at once (`transcriptLinesBeingCreated`) and gives way to the project's own as its call answers. If
 * the call fails, the line's text goes back into the draft of the recording and `creationError` says why; when the
 * recording was left meanwhile, a message says so and leads back to it. The band “Nicht gespeichert” can run the call
 * again (“Erneut versuchen”): the text then leaves the draft, and if it is no longer there, because it was sent again or
 * deleted, nothing is created, so no line comes twice.
 *
 * @param sessionId The session of the recording.
 * @param source The open recording; hold one hook per open recording (a `key` on the component).
 */
export function useNewTranscriptLineCreation(
  sessionId: string,
  source: Pick<SourceView, "id" | "label" | "startPlainDateTimeMs">,
): NewTranscriptLineCreation {
  const changeTranscriptLines = useTranscriptLineChangeFunction(sessionId);
  const [serialQueue] = useState(createSerialQueue);
  const [transcriptLinesBeingCreated, setTranscriptLinesBeingCreated] = useState<readonly TranscriptLineView[]>([]);
  const [creationError, setCreationError] = useState<unknown>(null);
  const [createdTranscriptLineCount, setCreatedTranscriptLineCount] = useState(0);
  const isShownRef = useIsShownRef();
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
    setTranscriptLinesBeingCreated((transcriptLines) => [...transcriptLines, transcriptLineBeingCreated]);
    const forgetTranscriptLineBeingCreated = () =>
      setTranscriptLinesBeingCreated((transcriptLines) =>
        transcriptLines.filter((transcriptLine) => transcriptLine.id !== transcriptLineBeingCreated.id),
      );
    let isTextBackInDraft = false;
    void serialQueue
      .run(() =>
        changeTranscriptLines(async (platform) => {
          if (isTextBackInDraft && !failedTexts.hasText(newTranscriptLine)) {
            setCreationError(null);
            return platform.getSession(sessionId);
          }
          const { sessionView } = await platform.addTranscriptLine(source.id, newTranscriptLine);
          if (isTextBackInDraft) {
            failedTexts.takeTextOut(newTranscriptLine);
            setCreationError(null);
          }
          return sessionView;
        }),
      )
      .then(forgetTranscriptLineBeingCreated, (error: unknown) => {
        forgetTranscriptLineBeingCreated();
        setCreationError(error);
        isTextBackInDraft = true;
        failedTexts.giveTextBack(newTranscriptLine);
        if (!isShownRef.current) showUnsavedTranscriptLineToast(error);
      });
  };
  return { transcriptLinesBeingCreated, creationError, createTranscriptLine };
}
