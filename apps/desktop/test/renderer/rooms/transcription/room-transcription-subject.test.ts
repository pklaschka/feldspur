/**
 * What the room “Transkription” shows for an address (`apps/desktop/src/renderer/rooms/transcription/subject/subject.ts`): a
 * recording, a diary entry, a file kept as context, something that is gone, or nothing; and where the room opens
 * when the address names nothing.
 */
import { describe, expect, it } from "vite-plus/test";
import type { ContextView, SessionView } from "../../../../src/shared/api/index.ts";
import { SESSION_VIEW } from "../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import {
  findDefaultSubjectSearch,
  getRecordings,
  getSubjectSearch,
  getTranscriptionSubject,
} from "../../../../src/renderer/rooms/transcription/subject/subject.ts";

/** The photo F-001 of the sample session, kept as context. */
const PHOTO_ID = SESSION_VIEW.sources.find((source) => source.sourceKind === "photo")!.id;
const PHOTO_CONTEXT: ContextView = {
  key: `source:${PHOTO_ID}`,
  contextPosition: 1,
  diaryEntryId: null,
  sourceId: PHOTO_ID,
  sourceKind: "photo",
  title: "Lageplan",
  personName: "",
  contextMode: "scan",
  text: "",
  textEditable: false,
  made: "",
  notedAtPlainTimeString: null,
  wouldStartPlainDateTimeMs: null,
  canReturn: true,
  mentionedBy: [],
  thumbnail: null,
};
const VIEW_WITH_CONTEXT_FILE: SessionView = { ...SESSION_VIEW, context: [PHOTO_CONTEXT] };

describe("subject of the room “Transkription”", () => {
  it.each`
    case                                         | search                               | kind
    ${"a recording"}                             | ${{ source: "v2" }}                  | ${"recording"}
    ${"a recording with a point in it"}          | ${{ source: "v2", at: 502_000 }}     | ${"recording"}
    ${"a diary entry"}                           | ${{ diaryEntry: "e2" }}              | ${"diaryEntry"}
    ${"a diary entry, even with a source named"} | ${{ diaryEntry: "e2", source: "x" }} | ${"diaryEntry"}
    ${"a file kept as context"}                  | ${{ source: PHOTO_ID }}              | ${"contextFile"}
    ${"a source that is gone"}                   | ${{ source: "gone" }}                | ${"missing"}
    ${"a diary entry that is gone"}              | ${{ diaryEntry: "gone" }}            | ${"missing"}
    ${"nothing"}                                 | ${{}}                                | ${"none"}
    ${"only a point"}                            | ${{ at: 12 }}                        | ${"none"}
  `("shows $kind for an address that names $case", ({ search, kind }) => {
    expect(getTranscriptionSubject(VIEW_WITH_CONTEXT_FILE, search).kind).toBe(kind);
  });

  it("opens a photo that is not context as a photo subject", () => {
    expect(getTranscriptionSubject(SESSION_VIEW, { source: PHOTO_ID })).toMatchObject({
      kind: "photoSubject",
      source: { id: PHOTO_ID },
      shownPhotoSource: { id: PHOTO_ID },
    });
  });

  it("hands on the recording, the diary entry and the context item themselves", () => {
    expect(getTranscriptionSubject(VIEW_WITH_CONTEXT_FILE, { source: "v2" })).toMatchObject({
      source: { label: "V-02" },
    });
    expect(getTranscriptionSubject(VIEW_WITH_CONTEXT_FILE, { diaryEntry: "e2" })).toMatchObject({
      diaryEntry: { label: "T-02 · 2" },
    });
    expect(getTranscriptionSubject(VIEW_WITH_CONTEXT_FILE, { source: PHOTO_ID })).toMatchObject({
      context: { title: "Lageplan" },
    });
  });

  it("names a subject in the address by its id alone, without the point", () => {
    const getSearchOf = (search: object) => getSubjectSearch(getTranscriptionSubject(VIEW_WITH_CONTEXT_FILE, search));
    expect(getSearchOf({ source: "v2", at: 5 })).toEqual({ source: "v2" });
    expect(getSearchOf({ diaryEntry: "e2" })).toEqual({ diaryEntry: "e2" });
    expect(getSearchOf({ source: PHOTO_ID })).toEqual({ source: PHOTO_ID });
    expect(getSearchOf({ source: "gone" })).toBeNull();
    expect(getSearchOf({})).toBeNull();
  });
});

describe("where the room “Transkription” opens without a subject in the address", () => {
  it("lists sound and video recordings in the order of the session, nothing else", () => {
    expect(getRecordings(SESSION_VIEW).map((source) => source.label)).toEqual([
      "A-01",
      "V-01",
      "V-03",
      "V-02",
      "V-04",
      "V-05",
      "A-02",
    ]);
  });

  it("opens what was open last, if the session still holds it", () => {
    expect(findDefaultSubjectSearch(SESSION_VIEW, { diaryEntry: "e2" })).toEqual({ diaryEntry: "e2" });
    expect(findDefaultSubjectSearch(SESSION_VIEW, { source: "a2", at: 9 })).toEqual({ source: "a2", at: 9 });
  });

  it("opens the first recording without lines when nothing was open, or what was open is gone", () => {
    // Given: A-01 and V-02 have lines, V-01 is the first recording without
    expect(findDefaultSubjectSearch(SESSION_VIEW, null)).toEqual({ source: "v1" });
    expect(findDefaultSubjectSearch(SESSION_VIEW, { source: "gone" })).toEqual({ source: "v1" });
  });

  it("opens the first recording when every recording has lines", () => {
    const transcriptLines = getRecordings(SESSION_VIEW).map((recording) => ({
      ...SESSION_VIEW.transcriptLines[0]!,
      sourceId: recording.id,
    }));
    expect(findDefaultSubjectSearch({ ...SESSION_VIEW, transcriptLines }, null)).toEqual({ source: "a1" });
  });

  it("opens the first diary entry in a session without recordings", () => {
    const sources = SESSION_VIEW.sources.filter((source) => source.sourceKind === "diary");
    expect(findDefaultSubjectSearch({ ...SESSION_VIEW, sources }, null)).toEqual({ diaryEntry: "e2" });
  });

  it("opens nothing in a session without recordings and diary entries", () => {
    expect(findDefaultSubjectSearch({ ...SESSION_VIEW, sources: [], diaryEntries: [] }, null)).toBeNull();
  });
});
