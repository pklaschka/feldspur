/**
 * Which of the searched words the diary transcription sheet does not show, because they stand in the entry mode of the
 * entry that is not chosen (`rooms/transcription/diary/diaryEntryText/searchHitInOtherEntryMode.ts`).
 */
import { describe, expect, it } from "vite-plus/test";
import type { DiaryEntryDraft } from "../../../../../src/renderer/rooms/transcription/diary/diaryEntryText/diaryEntryDraft.ts";
import { findSearchHitInOtherEntryMode } from "../../../../../src/renderer/rooms/transcription/diary/diaryEntryText/searchHitInOtherEntryMode.ts";

const DRAFT: DiaryEntryDraft = {
  diaryEntryMode: "short",
  title: "Rundgang",
  shortText: "Am Kiosk gewartet",
  fullText: "Lange am Kiosk gewartet, dann zum Brunnen.",
};

describe("a search hit in an entry mode that is not chosen for the diary entry", () => {
  it.each`
    diaryEntryMode | searchQuery        | foundIn    | missingWords
    ${"short"}     | ${"kiosk"}         | ${null}    | ${undefined}
    ${"short"}     | ${"kiosk brunnen"} | ${"full"}  | ${"brunnen"}
    ${"short"}     | ${"rundgang"}      | ${null}    | ${undefined}
    ${"short"}     | ${"nirgends"}      | ${null}    | ${undefined}
    ${"full"}      | ${"kiosk brunnen"} | ${null}    | ${undefined}
    ${"scan"}      | ${"kiosk"}         | ${"short"} | ${"kiosk"}
    ${"scan"}      | ${"brunnen"}       | ${"full"}  | ${"brunnen"}
    ${"scan"}      | ${"  "}            | ${null}    | ${undefined}
  `(
    "“$searchQuery” with the entry mode “$diaryEntryMode” chosen: $foundIn",
    ({ diaryEntryMode, searchQuery, foundIn, missingWords }) => {
      const searchHit = findSearchHitInOtherEntryMode({ ...DRAFT, diaryEntryMode }, searchQuery);
      expect(searchHit?.diaryEntryTextMode ?? null).toBe(foundIn);
      expect(searchHit?.searchQuery).toBe(missingWords);
    },
  );

  it.each`
    diaryEntryMode | shortText                   | fullText                    | foundIn
    ${"short"}     | ${"Tür, Kiosk"}             | ${"Am Kiosk stand die Tür"} | ${null}
    ${"full"}      | ${"Tür, Kiosk"}             | ${"Am Kiosk stand die Tür"} | ${"short"}
    ${"scan"}      | ${"Am Kiosk stand die Tür"} | ${"Kiosk, Tür"}             | ${"full"}
    ${"scan"}      | ${"Tür, Kiosk"}             | ${"Kiosk, Tür"}             | ${"short"}
  `(
    "points from “$diaryEntryMode” to the entry mode where the words stand side by side: $foundIn",
    ({ diaryEntryMode, shortText, fullText, foundIn }) => {
      const searchHit = findSearchHitInOtherEntryMode({ ...DRAFT, diaryEntryMode, shortText, fullText }, "kiosk tür");
      expect(searchHit?.diaryEntryTextMode ?? null).toBe(foundIn);
      expect(searchHit?.searchQuery ?? "kiosk tür").toBe("kiosk tür");
    },
  );

  it("cuts a long text at whole words around the word found, in one line", () => {
    const fullText = `${"davor steht viel\n".repeat(20)}Brunnen${" danach noch mehr".repeat(20)}`;
    const { excerpt } = findSearchHitInOtherEntryMode({ ...DRAFT, fullText }, "brunnen")!;
    expect(excerpt).toMatch(/^… (davor|steht|viel) .* Brunnen danach .* (danach|noch|mehr) …$/);
    expect(excerpt.length).toBeLessThan(100);
  });
});
