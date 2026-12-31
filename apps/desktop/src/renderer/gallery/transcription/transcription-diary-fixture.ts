/**
 * The session of the gallery as the designs of the diary transcription sheet show it (`text-tagebuch`): T-02 · 2 open,
 * typed up in full, going on on S. 4 and referring to K 2; T-02 · 3 still waiting. Built on `TRANSCRIPTION_VIEW`, with
 * stand-ins for the calls the sheet makes, so a state or a test sees the result without a main process. All made up.
 */
import type { ContextView, DiaryEntryView, SessionView, SourceView } from "../../../shared/api.ts";
import { isTranscribedAfterPatch } from "../../../shared/diary-transcribed.ts";
import type { Platform } from "../../platform/index.ts";
import {
  CONTEXT_DIARY_ENTRY_ON_SCAN_SPREAD,
  DIARY_ENTRY_REACHING_EDGE,
  PDF_SCAN_ID,
} from "../timeline/timeline-diary-fixture.ts";
import { TRANSCRIPTION_VIEW } from "./transcription-fixture.ts";

/** The calls `createDiaryStandIns` answers. */
type DiaryStandIns = Pick<
  Platform,
  | "patchDiaryEntry"
  | "setDiaryEntryTranscribed"
  | "setDiaryEntryRefs"
  | "createContextText"
  | "deleteDiaryEntry"
  | "setContextDetails"
  | "setImageDescription"
  | "setMainImage"
  | "setPhotoStackMainImage"
>;

/** The entry the designs show open: T-02 · 2. */
export const OPEN_DIARY_ENTRY_ID = DIARY_ENTRY_REACHING_EDGE.id;
/** The entry after it, T-02 · 3, which still waits in the designs. */
export const WAITING_DIARY_ENTRY_ID = "e-spread-3";
/** The context item framed on S. 2: K 2 “Lageplan”. */
export const FRAMED_CONTEXT_DIARY_ENTRY_ID = CONTEXT_DIARY_ENTRY_ON_SCAN_SPREAD.id;
/** The context item that is a text without a scan: K 1 “Zwischenstand”. */
export const CONTEXT_TEXT_DIARY_ENTRY_ID = "e-context-text";
/** The key of K 2 as a reference. */
const FRAMED_CONTEXT_KEY = `entry:${FRAMED_CONTEXT_DIARY_ENTRY_ID}`;

/** The text of T-02 · 2 as the design shows it. */
export const OPEN_DIARY_ENTRY_FULL_TEXT =
  "Gespräch mit Testperson B über den neuen Standplan. Sie zeigt auf die Ecke am Brunnen, dort stand früher der Blumenstand. „Seit die Zufahrt frei bleiben muss, ist alles enger.“";

/** The second frame of T-02 · 2: the top of S. 4, where the entry goes on. */
const CONTINUATION_FRAME: DiaryEntryView["frames"][number] = {
  sourceId: PDF_SCAN_ID,
  scanPageIndex: 1,
  diaryPageNumber: null,
  diaryPageLabel: "4",
  x: 0.066,
  y: 0.119,
  width: 0.4,
  height: 0.25,
};

/** The session as `text-tagebuch` shows it. */
export const DIARY_TRANSCRIPTION_VIEW: SessionView = {
  ...getViewWithChangedDiaryEntries(TRANSCRIPTION_VIEW, {
    [OPEN_DIARY_ENTRY_ID]: {
      diaryEntryMode: "full",
      fullText: OPEN_DIARY_ENTRY_FULL_TEXT,
      isTranscribed: true,
      continuation: null,
      frames: [...DIARY_ENTRY_REACHING_EDGE.frames, CONTINUATION_FRAME],
      refs: [FRAMED_CONTEXT_KEY],
    },
    [WAITING_DIARY_ENTRY_ID]: {
      diaryEntryMode: "scan",
      fullText: "",
      isTranscribed: false,
      notedAtPlainTimeString: "11:52",
    },
  }),
  context: TRANSCRIPTION_VIEW.context.map((context) =>
    context.key === FRAMED_CONTEXT_KEY
      ? {
          ...context,
          mentionedBy: [
            {
              diaryEntryId: OPEN_DIARY_ENTRY_ID,
              diaryEntryLabel: "T-02 · 2",
              notedAtPlainTimeString: "10:56",
              scanId: PDF_SCAN_ID,
            },
          ],
        }
      : context,
  ),
};

/** The same session once every entry and the framed context item are typed up (`text-abgetippt`). */
export const TRANSCRIBED_DIARY_VIEW: SessionView = getViewWithChangedDiaryEntries(DIARY_TRANSCRIPTION_VIEW, {
  [WAITING_DIARY_ENTRY_ID]: { isTranscribed: true },
  [FRAMED_CONTEXT_DIARY_ENTRY_ID]: { isTranscribed: true },
});

/** The photo kept as context in these states: F-001. */
export const CONTEXT_PHOTO_ID = "f1";

/** K 3: the photo, with a title, “Entstanden” and a mention. */
const PHOTO_CONTEXT: ContextView = {
  ...DIARY_TRANSCRIPTION_VIEW.context[0]!,
  key: `source:${CONTEXT_PHOTO_ID}`,
  contextPosition: 3,
  diaryEntryId: null,
  sourceId: CONTEXT_PHOTO_ID,
  sourceKind: "photo",
  title: "Aushang am Eingang",
  contextMode: "scan",
  text: "",
  textEditable: false,
  made: "hängt seit dem Frühjahr, fotografiert beim ersten Besuch",
  canReturn: true,
  mentionedBy: [
    { diaryEntryId: OPEN_DIARY_ENTRY_ID, diaryEntryLabel: "T-02 · 2", notedAtPlainTimeString: "10:56", scanId: null },
  ],
  thumbnail: { sourceId: CONTEXT_PHOTO_ID, frame: null, previewable: true, isPDF: false },
};

/** The session with the photo F-001 kept as context. */
export const VIEW_WITH_CONTEXT_FILE: SessionView = {
  ...DIARY_TRANSCRIPTION_VIEW,
  context: [...DIARY_TRANSCRIPTION_VIEW.context, PHOTO_CONTEXT],
};

/** A view with some of its diary entries changed. */
export function getViewWithChangedDiaryEntries(
  sessionView: SessionView,
  changeByDiaryEntryId: Record<string, Partial<DiaryEntryView>>,
): SessionView {
  return {
    ...sessionView,
    diaryEntries: sessionView.diaryEntries.map((diaryEntry) => ({
      ...diaryEntry,
      ...changeByDiaryEntryId[diaryEntry.id],
    })),
  };
}

/**
 * Stand-ins for the calls of the diary transcription sheet and the context sheets, to be spread into
 * `createFakePlatform` or handed to `showApp`. Each call works on what the one before it answered and answers the
 * session after the change; the rule for “abgetippt” is the one of the main process (`shared/diary-transcribed.ts`).
 */
export function createDiaryStandIns(startSessionView: SessionView): DiaryStandIns {
  let currentSessionView = startSessionView;
  let createdCount = 0;
  const change = (getChanged: (sessionView: SessionView) => SessionView) => {
    currentSessionView = getChanged(currentSessionView);
    return currentSessionView;
  };
  const changeDiaryEntry = (diaryEntryId: string, getChange: (diaryEntry: DiaryEntryView) => Partial<DiaryEntryView>) =>
    change((sessionView) => ({
      ...sessionView,
      diaryEntries: sessionView.diaryEntries.map((diaryEntry) =>
        diaryEntry.id === diaryEntryId ? { ...diaryEntry, ...getChange(diaryEntry) } : diaryEntry,
      ),
    }));
  return {
    patchDiaryEntry: async (diaryEntryId, patch) => {
      changeDiaryEntry(diaryEntryId, (diaryEntry) => ({
        ...(patch as Partial<DiaryEntryView>),
        isTranscribed: isTranscribedAfterPatch(diaryEntry, patch),
      }));
      // The context item of the entry shows the same title.
      const { title } = patch;
      if (title === undefined) return currentSessionView;
      return change((sessionView) => ({
        ...sessionView,
        context: sessionView.context.map((context) =>
          context.diaryEntryId === diaryEntryId ? { ...context, title } : context,
        ),
      }));
    },
    setDiaryEntryTranscribed: async (diaryEntryId, isTranscribed) =>
      changeDiaryEntry(diaryEntryId, () => ({ isTranscribed })),
    setDiaryEntryRefs: async (diaryEntryId, refs) => changeDiaryEntry(diaryEntryId, () => ({ refs })),
    createContextText: async (_sessionId, { title, text }) => {
      createdCount++;
      const diaryEntryId = `e-new-context-${createdCount}`;
      const sessionView = change((view) => {
        const { diaryEntry, context } = createContextTextEntry(view, diaryEntryId, title, text);
        return { ...view, diaryEntries: [...view.diaryEntries, diaryEntry], context: [...view.context, context] };
      });
      return { sessionView, key: `entry:${diaryEntryId}` };
    },
    deleteDiaryEntry: async (diaryEntryId) =>
      change((sessionView) => ({
        ...sessionView,
        diaryEntries: sessionView.diaryEntries.filter((diaryEntry) => diaryEntry.id !== diaryEntryId),
        context: sessionView.context.filter((context) => context.diaryEntryId !== diaryEntryId),
      })),
    setImageDescription: async (sourceId, imageDescription) =>
      change((sessionView) => getViewWithSource(sessionView, sourceId, { imageDescription: imageDescription.trim() })),
    setMainImage: async (sourceId, mainImageId) =>
      change((sessionView) => getViewWithStackedPhoto(sessionView, sourceId, mainImageId)),
    setPhotoStackMainImage: async (sourceId) => change((sessionView) => getViewWithMainImage(sessionView, sourceId)),
    setContextDetails: async (key, details) =>
      change((sessionView) => ({
        ...sessionView,
        context: sessionView.context.map((context) => (context.key === key ? { ...context, ...details } : context)),
      })),
  };
}

/** A context text as `createContextText` makes it, at the end of the context items. */
function createContextTextEntry(sessionView: SessionView, diaryEntryId: string, title: string, text: string) {
  const contextPosition = sessionView.context.length + 1;
  const diaryEntry: DiaryEntryView = {
    ...CONTEXT_DIARY_ENTRY_ON_SCAN_SPREAD,
    id: diaryEntryId,
    diaryEntryNumberInSession: sessionView.diaryEntries.length + 1,
    label: `K ${contextPosition}`,
    title,
    contextPosition,
    diaryEntryMode: "full",
    fullText: text,
    isTranscribed: true,
    frames: [],
  };
  const context: ContextView = {
    ...sessionView.context[0]!,
    key: `entry:${diaryEntryId}`,
    contextPosition,
    diaryEntryId,
    sourceId: null,
    title,
    contextMode: "full",
    text,
    textEditable: true,
    canReturn: false,
    thumbnail: null,
    mentionedBy: [],
  };
  return { diaryEntry, context };
}

/** A session where a photo lies in the stack of another one, or (`mainImageId` null) no longer does. */
function getViewWithStackedPhoto(sessionView: SessionView, photoId: string, mainImageId: string | null): SessionView {
  const photo = sessionView.sources.find((source) => source.id === photoId)!;
  const mainImage = sessionView.sources.find((source) => source.id === mainImageId);
  if (!mainImage) return getViewWithSource(sessionView, photoId, { mainImageId: null });
  const imageDescription = [mainImage.imageDescription, photo.imageDescription].filter(Boolean).join("\n\n");
  return {
    ...sessionView,
    sources: sessionView.sources.map((source) => {
      if (source.id === mainImage.id) return { ...source, imageDescription };
      // The photos of a stack come along when the stack itself is stacked
      const isStacked = source.id === photoId || source.mainImageId === photoId;
      return isStacked ? { ...source, mainImageId: mainImage.id, imageDescription: "" } : source;
    }),
  };
}

/** A session with one file changed. */
function getViewWithSource(sessionView: SessionView, sourceId: string, changes: Partial<SourceView>): SessionView {
  return {
    ...sessionView,
    sources: sessionView.sources.map((source) => (source.id === sourceId ? { ...source, ...changes } : source)),
  };
}

/** A session where another image lies on top of its stack and holds the description. */
function getViewWithMainImage(sessionView: SessionView, imageId: string): SessionView {
  const mainImage = sessionView.sources.find(
    (source) => source.id === sessionView.sources.find((image) => image.id === imageId)!.mainImageId,
  )!;
  return {
    ...sessionView,
    sources: sessionView.sources.map((source) => {
      if (source.id === imageId) return { ...source, mainImageId: null, imageDescription: mainImage.imageDescription };
      if (source.id === mainImage.id) return { ...source, mainImageId: imageId, imageDescription: "" };
      return source.mainImageId === mainImage.id ? { ...source, mainImageId: imageId } : source;
    }),
  };
}
