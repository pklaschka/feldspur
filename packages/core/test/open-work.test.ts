/**
 * What counts as open on the time axis (`packages/core/src/open-work.ts`).
 */
import { describe, expect, it } from "vite-plus/test";
import { findOpenTimeWorkKind, hasOpenWorkOnScanPage } from "../src/open-work.ts";

describe("what is open about the time of a file", () => {
  const CERTAIN_FILE = {
    sourceKind: "photo",
    mainImageId: null,
    placementStatus: "ok",
    conflictState: "none",
    followsUnsyncedClock: false,
  } as const;

  it.each`
    situation                                      | file                                                                               | openTimeWorkKind
    ${"a certain place"}                           | ${{}}                                                                              | ${null}
    ${"no time"}                                   | ${{ placementStatus: "unplaced" }}                                                 | ${"untimed"}
    ${"context, deliberately without a time"}      | ${{ placementStatus: "context" }}                                                  | ${null}
    ${"an uncertain place"}                        | ${{ placementStatus: "check" }}                                                    | ${"uncertain"}
    ${"an uncertain place by an unsynced clock"}   | ${{ placementStatus: "check", followsUnsyncedClock: true }}                        | ${"waitsForClock"}
    ${"a certain place by an unsynced clock"}      | ${{ followsUnsyncedClock: true }}                                                  | ${null}
    ${"a contradiction"}                           | ${{ placementStatus: "check", conflictState: "open" }}                             | ${"conflict"}
    ${"a contradiction at a clock"}                | ${{ conflictState: "open", followsUnsyncedClock: true, placementStatus: "check" }} | ${"conflict"}
    ${"a contradiction, new since the decision"}   | ${{ placementStatus: "check", conflictState: "stale" }}                            | ${"conflict"}
    ${"a decided contradiction"}                   | ${{ conflictState: "decided" }}                                                    | ${null}
    ${"a diary scan without a time"}               | ${{ sourceKind: "diary", placementStatus: "unplaced" }}                            | ${null}
    ${"a further image of a stack without a time"} | ${{ mainImageId: "photo-1", placementStatus: "unplaced" }}                         | ${null}
  `("$situation: $openTimeWorkKind", ({ file, openTimeWorkKind }) => {
    expect(findOpenTimeWorkKind({ ...CERTAIN_FILE, ...file })).toBe(openTimeWorkKind);
  });
});

describe("a scan page not yet sorted", () => {
  it.each`
    situation                                      | hasNoDiaryEntry | diaryEntries                                                                       | isOpen
    ${"nothing on it"}                             | ${false}        | ${[]}                                                                              | ${true}
    ${"marked as empty"}                           | ${true}         | ${[]}                                                                              | ${false}
    ${"an entry that has all it needs"}            | ${false}        | ${[{ beginsHere: true, lacksTime: false }]}                                        | ${false}
    ${"an entry begins on it without its time"}    | ${false}        | ${[{ beginsHere: true, lacksTime: false }, { beginsHere: true, lacksTime: true }]} | ${true}
    ${"an entry without its time began before it"} | ${false}        | ${[{ beginsHere: false, lacksTime: true }]}                                        | ${false}
  `("$situation: open $isOpen", ({ hasNoDiaryEntry, diaryEntries, isOpen }) => {
    expect(hasOpenWorkOnScanPage(hasNoDiaryEntry, diaryEntries)).toBe(isOpen);
  });
});
