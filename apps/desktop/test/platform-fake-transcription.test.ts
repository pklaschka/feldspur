/**
 * The stand-ins for the calls of the room “Transkription” (`renderer/platform/fakeTranscription.ts`), on which the
 * room's tests and the gallery rely: each answers with the session after the change, one building on the other.
 */
import { expect, it } from "vite-plus/test";
import { VIEW } from "../src/renderer/gallery/fixtures.ts";
import { createFakePlatform, createTranscriptionStandIns } from "../src/renderer/platform/index.ts";

it("answer with the session as it is after each change", async () => {
  const platform = createFakePlatform(createTranscriptionStandIns(async () => VIEW));
  const line = VIEW.transcript[0]!;
  const diaryEntry = VIEW.diaryEntries[0]!;

  // When: a line is split, then the halves lie apart in the recording and on the timeline
  const split = { firstText: "Drei Meter.", secondText: "Ja.", secondAtMediaMs: line.atMediaMs + 1_000 };
  const { sessionView, secondLineId } = await platform.splitTranscriptLine(line.id, split);
  expect(sessionView.transcript.find((shownLine) => shownLine.id === secondLineId)).toMatchObject({
    text: "Ja.",
    speaker: line.speaker,
    plainDateTimeMs: line.plainDateTimeMs! + 1_000,
  });

  // When: a transcript replaces them, then as many unread lines are there as the preview says
  const preview = await platform.previewTranscriptImport(line.sourceId);
  const importInput = { mode: "replace", path: preview!.path, speaker: "B1" } as const;
  const imported = await platform.importTranscript(line.sourceId, importInput);
  const importedLines = imported.sessionView.transcript.filter((shownLine) => shownLine.sourceId === line.sourceId);
  expect(importedLines).toHaveLength(preview!.lineCount);
  expect(importedLines.every((importedLine) => importedLine.isUnreadImport)).toBe(true);

  // When: one is read, then only that one loses its mark
  const readView = await platform.markTranscriptLinesRead([importedLines[0]!.id]);
  expect(readView.transcript.filter((shownLine) => shownLine.isUnreadImport)).toHaveLength(preview!.lineCount - 1);

  // And: the entry counts as typed up
  const transcribedDiaryView = await platform.setDiaryEntryTranscribed(diaryEntry.id, true);
  expect(transcribedDiaryView.diaryEntries.find((shownEntry) => shownEntry.id === diaryEntry.id)?.isTranscribed).toBe(
    true,
  );
});
