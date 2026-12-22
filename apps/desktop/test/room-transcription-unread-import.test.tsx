// @vitest-environment happy-dom
/**
 * Room “Transkription”: the bar above the lines while imported ones are unread (`import/UnreadImportBar.tsx`): the
 * count, the way to the next unread line, and marking all of them.
 */
import { QueryClient } from "@tanstack/react-query";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import {
  createFakePlatform,
  PlatformProvider,
  resetRoomStores,
  type Platform,
} from "../src/renderer/platform/index.ts";
import { UnreadImportBar } from "../src/renderer/rooms/transcription/import/UnreadImportBar.tsx";
import { findNextUnreadImportLine } from "../src/renderer/rooms/transcription/import/unreadImport.ts";
import { transcription } from "../src/renderer/rooms/transcription/store.ts";
import type { TranscriptView } from "../src/shared/api.ts";
import { createSessionView, settle } from "./shell-app.tsx";
import { interact, mount } from "./ui-render.tsx";

/** A line of the recording V-02, named by its id. */
const createLine = (id: string, isUnreadImport: boolean): TranscriptView => ({
  id,
  sourceId: "v2",
  atMediaMs: 1000,
  plainDateTimeMs: null,
  speaker: "",
  text: id,
  isUnreadImport,
});

const LINES = [
  createLine("own", false),
  createLine("unread-1", true),
  createLine("read", false),
  createLine("unread-2", true),
];

describe("findNextUnreadImportLine", () => {
  it.each`
    editedLineId  | nextLineId
    ${null}       | ${"unread-1"}
    ${"own"}      | ${"unread-1"}
    ${"unread-1"} | ${"unread-2"}
    ${"read"}     | ${"unread-2"}
    ${"unread-2"} | ${"unread-1"}
    ${"gone"}     | ${"unread-1"}
  `("while $editedLineId is edited, $nextLineId comes next", ({ editedLineId, nextLineId }) => {
    expect(findNextUnreadImportLine(LINES, editedLineId)?.id).toBe(nextLineId);
  });

  it("finds none when only the edited line is unread", () => {
    expect(findNextUnreadImportLine([createLine("only", true)], "only")).toBeNull();
  });
});

describe("bar of the unread imported lines", () => {
  const mounted: (() => void)[] = [];
  afterEach(() => {
    while (mounted.length) mounted.pop()!();
    act(() => resetRoomStores());
  });

  async function showBar(lines: TranscriptView[], calls: Partial<Platform> = {}) {
    const onShowLine = vi.fn((_lineId: string) => {});
    const { host, unmount } = await mount(
      <PlatformProvider platform={createFakePlatform(calls)} queryClient={new QueryClient()}>
        <UnreadImportBar lines={lines} onShowLine={onShowLine} />
      </PlatformProvider>,
    );
    mounted.push(unmount);
    return { host, onShowLine };
  }
  const findButton = (host: Element, text: string) =>
    [...host.querySelectorAll("button")].find((button) => button.textContent === text)!;

  it("draws nothing once every line is read", async () => {
    const { host } = await showBar([createLine("own", false)]);
    expect(host.textContent).toBe("");
  });

  it("counts the unread lines and leads to the one after the edited line", async () => {
    // Given two unread lines, the first of them being edited
    transcription.send({ type: "editLine", lineId: "unread-1" });
    const { host, onShowLine } = await showBar(LINES);
    expect(host.textContent).toContain("2 importierte Zeilen noch nicht gelesen");
    // When “Zur nächsten” is pressed, then the second is asked for
    await interact(() => findButton(host, "Zur nächsten").click());
    expect(onShowLine).toHaveBeenCalledExactlyOnceWith("unread-2");
  });

  it("marks all unread lines in one call, and only those", async () => {
    const markTranscriptLinesRead = vi.fn(async (_lineIds: string[]) => createSessionView("s1"));
    const { host } = await showBar(LINES, { markTranscriptLinesRead });
    await act(async () => {
      findButton(host, "Alle als gelesen markieren").click();
      await settle();
    });
    expect(markTranscriptLinesRead).toHaveBeenCalledExactlyOnceWith(["unread-1", "unread-2"]);
  });
});
