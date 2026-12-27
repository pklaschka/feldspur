/**
 * Which of the searched words the diary transcription sheet does not show, because they stand in the form of the entry
 * that is not chosen (`rooms/transcription/diary/searchHitInOtherForm.ts`).
 */
import { describe, expect, it } from "vite-plus/test";
import type { DiaryEntryDraft } from "../src/renderer/rooms/transcription/diary/diaryEntryDraft.ts";
import { findSearchHitInOtherForm } from "../src/renderer/rooms/transcription/diary/searchHitInOtherForm.ts";

const DRAFT: DiaryEntryDraft = {
  diaryEntryMode: "short",
  title: "Rundgang",
  shortText: "Am Kiosk gewartet",
  fullText: "Lange am Kiosk gewartet, dann zum Brunnen.",
};

describe("a search hit in the form of a diary entry that is not chosen", () => {
  it.each`
    diaryEntryMode | searchedText       | foundIn    | missingWords
    ${"short"}     | ${"kiosk"}         | ${null}    | ${undefined}
    ${"short"}     | ${"kiosk brunnen"} | ${"full"}  | ${"brunnen"}
    ${"short"}     | ${"rundgang"}      | ${null}    | ${undefined}
    ${"short"}     | ${"nirgends"}      | ${null}    | ${undefined}
    ${"full"}      | ${"kiosk brunnen"} | ${null}    | ${undefined}
    ${"scan"}      | ${"kiosk"}         | ${"short"} | ${"kiosk"}
    ${"scan"}      | ${"brunnen"}       | ${"full"}  | ${"brunnen"}
    ${"scan"}      | ${"  "}            | ${null}    | ${undefined}
  `(
    "“$searchedText” with the form “$diaryEntryMode” chosen: $foundIn",
    ({ diaryEntryMode, searchedText, foundIn, missingWords }) => {
      const searchHit = findSearchHitInOtherForm({ ...DRAFT, diaryEntryMode }, searchedText);
      expect(searchHit?.diaryEntryTextMode ?? null).toBe(foundIn);
      expect(searchHit?.searchedText).toBe(missingWords);
    },
  );

  it("cuts a long text at whole words around the word found, in one line", () => {
    const fullText = `${"davor steht viel\n".repeat(20)}Brunnen${" danach noch mehr".repeat(20)}`;
    const { excerpt } = findSearchHitInOtherForm({ ...DRAFT, fullText }, "brunnen")!;
    expect(excerpt).toMatch(/^… (davor|steht|viel) .* Brunnen danach .* (danach|noch|mehr) …$/);
    expect(excerpt.length).toBeLessThan(100);
  });
});
