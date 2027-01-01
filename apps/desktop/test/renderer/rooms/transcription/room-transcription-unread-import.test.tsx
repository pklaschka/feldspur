// @vitest-environment happy-dom
/**
 * Room “Transkription”: the bar above the lines while imported ones are unread (`import/UnreadImportBar.tsx`): the
 * count, the way to the next unread line, and marking all of them.
 */
import { QueryClient } from "@tanstack/react-query";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { createMockPlatform } from "../../../../src/renderer/platform/mocks/mock.ts";
import { PlatformProvider } from "../../../../src/renderer/platform/context.tsx";
import { resetRoomStores } from "../../../../src/renderer/platform/roomStore.ts";
import type { Platform } from "../../../../src/renderer/platform/platform.ts";
import { UnreadImportBar } from "../../../../src/renderer/rooms/transcription/import/UnreadImportBar.tsx";
import { findNextUnreadImportTranscriptLine } from "../../../../src/renderer/rooms/transcription/model/unreadImport.ts";
import { transcription } from "../../../../src/renderer/rooms/transcription/store.ts";
import type { TranscriptLineView } from "../../../../src/shared/api/index.ts";
import { createSessionView, settle } from "../../shell/shell-app.tsx";
import { interact, mount } from "../../ui/ui-render.tsx";

const TRANSCRIPT_LINES = [
  createTranscriptLine("own", false),
  createTranscriptLine("unread-1", true),
  createTranscriptLine("read", false),
  createTranscriptLine("unread-2", true),
];

describe("findNextUnreadImportTranscriptLine", () => {
  it.each`
    editedTranscriptLineId | nextTranscriptLineId
    ${null}                | ${"unread-1"}
    ${"own"}               | ${"unread-1"}
    ${"unread-1"}          | ${"unread-2"}
    ${"read"}              | ${"unread-2"}
    ${"unread-2"}          | ${"unread-1"}
    ${"gone"}              | ${"unread-1"}
  `(
    "while $editedTranscriptLineId is edited, $nextTranscriptLineId comes next",
    ({ editedTranscriptLineId, nextTranscriptLineId }) => {
      expect(findNextUnreadImportTranscriptLine(TRANSCRIPT_LINES, editedTranscriptLineId)?.id).toBe(
        nextTranscriptLineId,
      );
    },
  );

  it("finds none when only the edited line is unread", () => {
    expect(findNextUnreadImportTranscriptLine([createTranscriptLine("only", true)], "only")).toBeNull();
  });
});

describe("bar of the unread imported lines", () => {
  const mounted: (() => void)[] = [];
  afterEach(() => {
    while (mounted.length) mounted.pop()!();
    act(() => resetRoomStores());
  });

  async function showBar(transcriptLines: TranscriptLineView[], calls: Partial<Platform> = {}) {
    const onShowTranscriptLine = vi.fn((_transcriptLineId: string) => {});
    const { host, unmount } = await mount(
      <PlatformProvider platform={createMockPlatform(calls)} queryClient={new QueryClient()}>
        <UnreadImportBar transcriptLines={transcriptLines} onShowTranscriptLine={onShowTranscriptLine} />
      </PlatformProvider>,
    );
    mounted.push(unmount);
    return { host, onShowTranscriptLine };
  }
  const findButton = (host: Element, text: string) =>
    [...host.querySelectorAll("button")].find((button) => button.textContent === text)!;

  it("draws nothing once every line is read", async () => {
    const { host } = await showBar([createTranscriptLine("own", false)]);
    expect(host.textContent).toBe("");
  });

  it("counts the unread lines and leads to the one after the edited line", async () => {
    // Given two unread lines, the first of them being edited
    transcription.send({ type: "editTranscriptLine", transcriptLineId: "unread-1" });
    const { host, onShowTranscriptLine } = await showBar(TRANSCRIPT_LINES);
    expect(host.textContent).toContain("2 importierte Zeilen noch nicht gelesen");
    // When “Zur nächsten” is pressed, then the second is asked for
    await interact(() => findButton(host, "Zur nächsten").click());
    expect(onShowTranscriptLine).toHaveBeenCalledExactlyOnceWith("unread-2");
  });

  it("marks all unread lines in one call, and only those", async () => {
    const markTranscriptLinesRead = vi.fn(async (_transcriptLineIds: string[]) => createSessionView("s1"));
    const { host } = await showBar(TRANSCRIPT_LINES, { markTranscriptLinesRead });
    await act(async () => {
      findButton(host, "Alle als gelesen markieren").click();
      await settle();
    });
    expect(markTranscriptLinesRead).toHaveBeenCalledExactlyOnceWith(["unread-1", "unread-2"]);
  });
});

/** A line of the recording V-02, named by its id. */
function createTranscriptLine(id: string, isUnreadImport: boolean): TranscriptLineView {
  return {
    id,
    sourceId: "v2",
    atMediaMs: 1000,
    plainDateTimeMs: null,
    speaker: "",
    text: id,
    isUnreadImport,
  };
}
