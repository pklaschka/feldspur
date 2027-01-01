/**
 * The stand-ins for the calls of the room “Transkription” (`renderer/platform/mocks/mockTranscription.ts`), on which the
 * room's tests and the gallery rely: each answers with the session after the change, one building on the other.
 */
import { expect, it } from "vite-plus/test";
import { SESSION_VIEW } from "../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { createMockPlatform, createTranscriptionStandIns } from "../../../src/renderer/platform/index.ts";

it("answer with the session as it is after each change", async () => {
  const platform = createMockPlatform(createTranscriptionStandIns(async () => SESSION_VIEW));
  const transcriptLine = SESSION_VIEW.transcriptLines[0]!;
  const diaryEntry = SESSION_VIEW.diaryEntries[0]!;

  // When: a line is split, then the halves are apart in the recording and on the timeline
  const split = { firstText: "Drei Meter.", secondText: "Ja.", secondAtMediaMs: transcriptLine.atMediaMs + 1_000 };
  const { sessionView, secondTranscriptLineId } = await platform.splitTranscriptLine(transcriptLine.id, split);
  expect(
    sessionView.transcriptLines.find((shownTranscriptLine) => shownTranscriptLine.id === secondTranscriptLineId),
  ).toMatchObject({
    text: "Ja.",
    speaker: transcriptLine.speaker,
    plainDateTimeMs: transcriptLine.plainDateTimeMs! + 1_000,
  });

  // When: a transcript replaces them, then as many unread lines are there as the preview says
  const preview = await platform.previewRecordingTranscriptImport(transcriptLine.sourceId);
  const importInput = { importMode: "replace", path: preview!.path, speaker: "B1" } as const;
  const imported = await platform.importRecordingTranscript(transcriptLine.sourceId, importInput);
  const importedTranscriptLines = imported.sessionView.transcriptLines.filter(
    (shownTranscriptLine) => shownTranscriptLine.sourceId === transcriptLine.sourceId,
  );
  expect(importedTranscriptLines).toHaveLength(preview!.transcriptLineCount);
  expect(importedTranscriptLines.every((importedTranscriptLine) => importedTranscriptLine.isUnreadImport)).toBe(true);

  // When: one is read, then only that one loses its mark
  const readView = await platform.markTranscriptLinesRead([importedTranscriptLines[0]!.id]);
  expect(readView.transcriptLines.filter((shownTranscriptLine) => shownTranscriptLine.isUnreadImport)).toHaveLength(
    preview!.transcriptLineCount - 1,
  );

  // And: the entry counts as typed up
  const transcribedDiaryView = await platform.setDiaryEntryTranscribed(diaryEntry.id, true);
  expect(transcribedDiaryView.diaryEntries.find((shownEntry) => shownEntry.id === diaryEntry.id)?.isTranscribed).toBe(
    true,
  );
});
