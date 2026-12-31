/**
 * The strip of tiles above the diary transcription sheet
 * (`apps/desktop/src/renderer/rooms/transcription/diary/entryNavigation/diaryEntryTiles.ts`): which entries it shows, and their states.
 */
import { describe, expect, it } from "vite-plus/test";
import { DIARY_ENTRY_WITHOUT_SCAN } from "../../../../../src/renderer/gallery/fixtures/timeline-diary-fixture.ts";
import { TRANSCRIPTION_VIEW } from "../../../../../src/renderer/gallery/transcription/transcription-fixture.ts";
import { getDiaryEntryTiles } from "../../../../../src/renderer/rooms/transcription/diary/entryNavigation/diaryEntryTiles.ts";
import type { DiaryEntryView } from "../../../../../src/shared/api/index.ts";

describe("tiles of the diary entries", () => {
  it("shows the entries of the open scan by their number, each as far as it is typed up", () => {
    // Given T-02 with one entry as “Kurzform” and one that is preset to “Volltext” but not typed up
    const sessionView = withDiaryEntries(
      TRANSCRIPTION_VIEW.diaryEntries.map((diaryEntry) => {
        if (diaryEntry.label === "T-02 · 1") return { ...diaryEntry, diaryEntryMode: "short", isTranscribed: true };
        if (diaryEntry.label === "T-02 · 3") return { ...diaryEntry, diaryEntryMode: "full", isTranscribed: false };
        return diaryEntry;
      }),
    );
    // When the second one is open and “Nur Scan” was just chosen in it
    const tiles = getDiaryEntryTiles(sessionView, findDiaryEntry("T-02 · 2"), "scan");
    // Then the open one shows the choice, the others what is saved
    expect(tiles.map(({ tileLabel, tileState }) => [tileLabel, tileState])).toEqual([
      ["1", "short"],
      ["2", "scan"],
      ["3", "untranscribed"],
    ]);
  });

  it("shows the entries without a scan together, and context items by their label", () => {
    const sessionView = withDiaryEntries([...TRANSCRIPTION_VIEW.diaryEntries, DIARY_ENTRY_WITHOUT_SCAN]);
    const getOpenedTileLabels = (diaryEntry: DiaryEntryView) =>
      getDiaryEntryTiles(sessionView, diaryEntry, "full").map(({ diaryEntry: { label } }) => label);
    expect(getOpenedTileLabels(DIARY_ENTRY_WITHOUT_SCAN)).toEqual([DIARY_ENTRY_WITHOUT_SCAN.label]);
    expect(getOpenedTileLabels(findDiaryEntry("K 2"))).toEqual(["K 2", "K 1"]);
  });
});

function findDiaryEntry(label: string) {
  return TRANSCRIPTION_VIEW.diaryEntries.find((diaryEntry) => diaryEntry.label === label)!;
}
function withDiaryEntries(diaryEntries: DiaryEntryView[]) {
  return { ...TRANSCRIPTION_VIEW, diaryEntries };
}
