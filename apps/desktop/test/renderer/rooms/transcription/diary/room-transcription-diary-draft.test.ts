/**
 * The draft of the diary transcription sheet (`diaryEntryDraft.ts`): which form an entry opens with, what is sent to
 * bring the project to the draft, and when going on leaves an entry typed up.
 */
import { describe, expect, it } from "vite-plus/test";
import { DIARY_ENTRY_ON_IMAGE } from "../../../../../src/renderer/gallery/fixtures/timeline-diary-fixture.ts";
import {
  getDiaryEntryPatch,
  getShownDiaryEntryMode,
  isTranscribedAfterSaving,
  type DiaryEntryDraft,
} from "../../../../../src/renderer/rooms/transcription/diary/diaryEntryText/diaryEntryDraft.ts";
import type { DiaryEntryMode } from "../../../../../src/shared/api/index.ts";

const SAVED: DiaryEntryDraft = { diaryEntryMode: "scan", shortText: "", fullText: "", title: "" };

describe("the entry mode a diary entry opens with", () => {
  it.each`
    isTranscribed | diaryEntryMode | shortText | fullText  | shownDiaryEntryMode
    ${false}      | ${"scan"}      | ${""}     | ${""}     | ${"full"}
    ${true}       | ${"scan"}      | ${""}     | ${""}     | ${"scan"}
    ${false}      | ${"scan"}      | ${""}     | ${"Text"} | ${"scan"}
    ${false}      | ${"short"}     | ${""}     | ${""}     | ${"short"}
    ${true}       | ${"full"}      | ${""}     | ${"Text"} | ${"full"}
  `(
    "typed up: $isTranscribed, saved as $diaryEntryMode with “$shortText”/“$fullText” opens as $shownDiaryEntryMode",
    ({
      shownDiaryEntryMode,
      ...fields
    }: {
      shownDiaryEntryMode: DiaryEntryMode;
      isTranscribed: boolean;
      diaryEntryMode: DiaryEntryMode;
    }) => {
      expect(getShownDiaryEntryMode({ ...DIARY_ENTRY_ON_IMAGE, ...fields })).toBe(shownDiaryEntryMode);
    },
  );
});

describe("the change that saves a draft", () => {
  it("sends nothing when the project already holds the draft", () => {
    expect(getDiaryEntryPatch(SAVED, SAVED, false, false)).toBeNull();
  });

  it("sends nothing for the entry mode an untouched entry is merely shown with", () => {
    expect(getDiaryEntryPatch({ ...SAVED, diaryEntryMode: "full" }, SAVED, false, false)).toBeNull();
  });

  it("sends a changed text together with its entry mode", () => {
    expect(getDiaryEntryPatch({ ...SAVED, diaryEntryMode: "full", fullText: "Text" }, SAVED, false, false)).toEqual({
      diaryEntryMode: "full",
      fullText: "Text",
    });
  });

  it("sends an entry mode chosen by a click", () => {
    expect(getDiaryEntryPatch({ ...SAVED, diaryEntryMode: "short" }, SAVED, true, false)).toEqual({
      diaryEntryMode: "short",
    });
  });

  it("sends “Nur Scan” chosen by a click even where the project says so already, until the entry is typed up", () => {
    expect(getDiaryEntryPatch(SAVED, SAVED, true, false)).toEqual({ diaryEntryMode: "scan" });
    expect(getDiaryEntryPatch(SAVED, SAVED, true, true)).toBeNull();
  });

  it("sends a changed title alone, without the entry mode", () => {
    expect(getDiaryEntryPatch({ ...SAVED, title: "Lageplan" }, SAVED, false, true)).toEqual({ title: "Lageplan" });
  });
});

describe("whether going on leaves an entry typed up", () => {
  it.each`
    isTranscribed | diaryEntryMode | fullText  | isTranscribedAfterwards
    ${true}       | ${"full"}      | ${""}     | ${true}
    ${true}       | ${"short"}     | ${""}     | ${false}
    ${false}      | ${"full"}      | ${""}     | ${false}
    ${false}      | ${"full"}      | ${"   "}  | ${false}
    ${false}      | ${"full"}      | ${"Text"} | ${true}
    ${false}      | ${"short"}     | ${"Text"} | ${false}
    ${false}      | ${"scan"}      | ${""}     | ${true}
  `(
    "typed up before: $isTranscribed, $diaryEntryMode with full text “$fullText” gives $isTranscribedAfterwards",
    ({ isTranscribed, diaryEntryMode, fullText, isTranscribedAfterwards }) => {
      expect(
        isTranscribedAfterSaving({ ...SAVED, diaryEntryMode, fullText }, { diaryEntryMode: "full", isTranscribed }),
      ).toBe(isTranscribedAfterwards);
    },
  );
});
