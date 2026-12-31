/**
 * The session of the gallery as the designs of the room “Transkription” show it (`text-mitschreiben`): the recorder
 * A-01 with 360 lines, the videos V-01 with 14 and V-02 with 38, two recordings without lines, two whose original is
 * missing, the three episodes of the design (drawn along the lower edge of the minimap), the diary of
 * `timeline-diary-fixture.ts` with T-01 typed up and two of three entries of T-02, and the context items K 1
 * “Zwischenstand” (a text without a scan) and K 2 “Lageplan” (a frame on S. 2). All made up.
 */
import type { ContextView, SessionView, TranscriptLineView } from "../../../shared/api.ts";
import { PREVIEW_VIEW } from "../preview/preview-view-fixture.ts";
import {
  CONTEXT_DIARY_ENTRY_ON_SCAN_SPREAD,
  DIARY_ENTRY_ON_IMAGE,
  DIARY_VIEW,
  FIRST_DIARY_ENTRY_ON_SCAN_SPREAD,
  PDF_SCAN_ID,
} from "../timeline/timeline-diary-fixture.ts";

/** What people say on a market, over and over: the lines of the made-up transcript take turns through these. */
const SPOKEN_TEXTS = [
  "Drei Meter. Wegen der Feuerwehrzufahrt, ja.",
  "Und dann hat das Ordnungsamt gesagt, die Stände müssen weiter auseinander.",
  "Seit die Zufahrt frei bleiben muss, ist alles enger.",
  "Die Kisten kommen morgens um sechs, da ist hier noch keiner.",
  "(lacht) Das fragen Sie am besten die Kollegin vom Käsestand.",
  "Früher standen wir drüben am Brunnen, das war besser für die Laufkundschaft.",
];
const SPEAKERS = ["TB", "B1", "B2"];

/** How many lines each recording of the design has. */
const TRANSCRIPT_LINE_COUNT_BY_SOURCE_ID: Record<string, number> = { a1: 360, v1: 14, v2: 38 };

/** The entry that becomes K 1: a text written without a scan. */
const CONTEXT_TEXT_ID = "e-context-text";

const CONTEXT_BASE = {
  sourceId: null,
  sourceKind: "diary",
  personName: "TA",
  made: "",
  notedAtPlainTimeString: null,
  wouldStartPlainDateTimeMs: null,
  mentionedBy: [],
} as const satisfies Partial<ContextView>;

const CONTEXT: ContextView[] = [
  {
    ...CONTEXT_BASE,
    key: `entry:${CONTEXT_TEXT_ID}`,
    contextPosition: 1,
    diaryEntryId: CONTEXT_TEXT_ID,
    title: "Zwischenstand",
    contextMode: "full",
    text: "Nach dem zweiten Besuch: Die Enge am Durchgang ist das Thema fast aller Gespräche.",
    textEditable: true,
    canReturn: false,
    thumbnail: null,
  },
  {
    ...CONTEXT_BASE,
    key: `entry:${CONTEXT_DIARY_ENTRY_ON_SCAN_SPREAD.id}`,
    contextPosition: 2,
    diaryEntryId: CONTEXT_DIARY_ENTRY_ON_SCAN_SPREAD.id,
    title: "Lageplan",
    contextMode: "scan",
    text: "",
    textEditable: false,
    canReturn: true,
    thumbnail: {
      sourceId: PDF_SCAN_ID,
      frame: CONTEXT_DIARY_ENTRY_ON_SCAN_SPREAD.frames[0]!,
      previewable: true,
      isPDF: true,
    },
  },
];

/** The entries typed up in the design: T-01 and two of the three of T-02. */
const TRANSCRIBED_DIARY_ENTRY_IDS = new Set([
  DIARY_ENTRY_ON_IMAGE.id,
  FIRST_DIARY_ENTRY_ON_SCAN_SPREAD.id,
  "e-spread-3",
]);

/** The session as the designs of the room “Transkription” show it. */
export const TRANSCRIPTION_VIEW: SessionView = {
  ...DIARY_VIEW,
  session: { ...DIARY_VIEW.session, episodes: true },
  episodes: PREVIEW_VIEW.episodes,
  transcriptLines: DIARY_VIEW.sources.flatMap((source) =>
    createTranscriptLines(source, TRANSCRIPT_LINE_COUNT_BY_SOURCE_ID[source.id] ?? 0),
  ),
  diaryEntries: [
    ...DIARY_VIEW.diaryEntries.map((diaryEntry) =>
      TRANSCRIBED_DIARY_ENTRY_IDS.has(diaryEntry.id)
        ? { ...diaryEntry, isTranscribed: true, diaryEntryMode: "full" as const, fullText: SPOKEN_TEXTS[2]! }
        : diaryEntry,
    ),
    {
      ...CONTEXT_DIARY_ENTRY_ON_SCAN_SPREAD,
      id: CONTEXT_TEXT_ID,
      diaryEntryNumberInSession: 6,
      label: "K 1",
      title: "Zwischenstand",
      contextPosition: 1,
      diaryEntryMode: "full",
      fullText: CONTEXT[0]!.text,
      frames: [],
    },
  ],
  context: CONTEXT,
};

/** The same session before any context item exists. */
export const TRANSCRIPTION_VIEW_WITHOUT_CONTEXT: SessionView = {
  ...TRANSCRIPTION_VIEW,
  diaryEntries: TRANSCRIPTION_VIEW.diaryEntries.filter((diaryEntry) => diaryEntry.diaryEntryKind !== "context"),
  context: [],
};

/** Evenly spread lines of one recording, the same for every run. */
function createTranscriptLines(
  source: { id: string; startPlainDateTimeMs: number | null; durationMs: number | null },
  transcriptLineCount: number,
): TranscriptLineView[] {
  const gapMediaMs = (source.durationMs ?? 0) / (transcriptLineCount + 1);
  return Array.from({ length: transcriptLineCount }, (_, transcriptLineIndex) => {
    const atMediaMs = Math.round(gapMediaMs * (transcriptLineIndex + 1));
    return {
      id: `line-${source.id}-${transcriptLineIndex}`,
      sourceId: source.id,
      atMediaMs,
      plainDateTimeMs: (source.startPlainDateTimeMs ?? 0) + atMediaMs,
      speaker: SPEAKERS[transcriptLineIndex % SPEAKERS.length]!,
      text: SPOKEN_TEXTS[transcriptLineIndex % SPOKEN_TEXTS.length]!,
      isUnreadImport: false,
    };
  });
}
