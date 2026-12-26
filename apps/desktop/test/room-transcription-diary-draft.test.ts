/**
 * The draft of the diary transcription sheet (`diaryEntryDraft.ts`): which form an entry opens with, what is sent to
 * bring the project to the draft, and when going on leaves an entry typed up.
 */
import { describe, expect, it } from "vite-plus/test";
import { DIARY_ENTRY_ON_IMAGE } from "../src/renderer/gallery/timeline-diary-fixture.ts";
import {
  getDiaryPatch,
  getShownDiaryMode,
  isTranscribedAfterSaving,
  type DiaryEntryDraft,
} from "../src/renderer/rooms/transcription/diary/diaryEntryDraft.ts";
import type { DiaryMode } from "../src/shared/api.ts";

const SAVED: DiaryEntryDraft = { diaryMode: "scan", shortText: "", fullText: "", title: "" };

describe("the form a diary entry opens with", () => {
  it.each`
    isTranscribed | diaryMode  | shortText | fullText  | shownMode
    ${false}      | ${"scan"}  | ${""}     | ${""}     | ${"full"}
    ${true}       | ${"scan"}  | ${""}     | ${""}     | ${"scan"}
    ${false}      | ${"scan"}  | ${""}     | ${"Text"} | ${"scan"}
    ${false}      | ${"short"} | ${""}     | ${""}     | ${"short"}
    ${true}       | ${"full"}  | ${""}     | ${"Text"} | ${"full"}
  `(
    "typed up: $isTranscribed, saved as $diaryMode with “$shortText”/“$fullText” opens as $shownMode",
    ({ shownMode, ...fields }: { shownMode: DiaryMode; isTranscribed: boolean; diaryMode: DiaryMode }) => {
      expect(getShownDiaryMode({ ...DIARY_ENTRY_ON_IMAGE, ...fields })).toBe(shownMode);
    },
  );
});

describe("the change that saves a draft", () => {
  it("sends nothing when the project already holds the draft", () => {
    expect(getDiaryPatch(SAVED, SAVED, false, false)).toBeNull();
  });

  it("sends nothing for the form an untouched entry is merely shown with", () => {
    expect(getDiaryPatch({ ...SAVED, diaryMode: "full" }, SAVED, false, false)).toBeNull();
  });

  it("sends a changed text together with its form", () => {
    expect(getDiaryPatch({ ...SAVED, diaryMode: "full", fullText: "Text" }, SAVED, false, false)).toEqual({
      diaryMode: "full",
      fullText: "Text",
    });
  });

  it("sends a form chosen by a click", () => {
    expect(getDiaryPatch({ ...SAVED, diaryMode: "short" }, SAVED, true, false)).toEqual({ diaryMode: "short" });
  });

  it("sends “Nur Scan” chosen by a click even where the project says so already, until the entry is typed up", () => {
    expect(getDiaryPatch(SAVED, SAVED, true, false)).toEqual({ diaryMode: "scan" });
    expect(getDiaryPatch(SAVED, SAVED, true, true)).toBeNull();
  });

  it("sends a changed title alone, without the form", () => {
    expect(getDiaryPatch({ ...SAVED, title: "Lageplan" }, SAVED, false, true)).toEqual({ title: "Lageplan" });
  });
});

describe("whether going on leaves an entry typed up", () => {
  it.each`
    isTranscribed | mode       | fullText  | isTranscribedAfterwards
    ${true}       | ${"full"}  | ${""}     | ${true}
    ${true}       | ${"short"} | ${""}     | ${false}
    ${false}      | ${"full"}  | ${""}     | ${false}
    ${false}      | ${"full"}  | ${"   "}  | ${false}
    ${false}      | ${"full"}  | ${"Text"} | ${true}
    ${false}      | ${"short"} | ${"Text"} | ${false}
    ${false}      | ${"scan"}  | ${""}     | ${true}
  `(
    "typed up before: $isTranscribed, $mode with full text “$fullText” gives $isTranscribedAfterwards",
    ({ isTranscribed, mode, fullText, isTranscribedAfterwards }) => {
      expect(
        isTranscribedAfterSaving({ ...SAVED, diaryMode: mode, fullText }, { diaryMode: "full", isTranscribed }),
      ).toBe(isTranscribedAfterwards);
    },
  );
});
