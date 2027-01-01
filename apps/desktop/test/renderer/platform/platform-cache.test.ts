// @vitest-environment happy-dom
/**
 * The TanStack Query cache of `platform` (`apps/desktop/src/renderer/platform/queries.ts`): what a step marks as out
 * of date, and what only lives in the cache and must survive it.
 */
import type { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vite-plus/test";
import {
  getCollectedQuery,
  createQueryClient,
  createMockPlatform,
  invalidateEnvelopes,
  getProjectQuery,
  getSessionPreviewQuery,
  getSessionViewQuery,
  setCollected,
  setProject,
  setResearchers,
  setSessionView,
} from "../../../src/renderer/platform/index.ts";
import type { SessionPreview } from "../../../src/shared/api/index.ts";
import { createFieldSession } from "../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { createSessionView } from "../shell/shell-app.tsx";

/** What the stand-in answers for a preview; all that matters here is that it is in the cache. */
const SESSION_PREVIEW: SessionPreview = {
  contentKey: "one",
  bodyHtml: "",
  montagePreview: {
    durationMs: 0,
    format: { height: 720, fps: 25, quality: "balanced" },
    header: { title: "", montageId: "", montageModeLabel: "", timeZone: "Europe/Berlin" },
    isDateUnknown: false,
    shots: [],
  },
  imageRefs: [],
  sessionTranscriptEntryOrigins: [],
  audioTrackIndexBySourceId: {},
};

describe("the cache after a change to the researchers", () => {
  it("asks for the sessions' views again but keeps how collecting ended", () => {
    // Given: a session's view and the note about its last collecting run
    const client = createQueryClient();
    const sessionViewKey = getSessionViewQuery(createMockPlatform(), "s1").queryKey;
    setSessionView(client, "s1", createSessionView("s1"));
    setCollected(client, "s1", { kind: "cancelled", read: 2, total: 5 });

    // When
    setResearchers(client, []);

    // Then: the view is out of date, the note is still there
    expect(client.getQueryState(sessionViewKey)?.isInvalidated).toBe(true);
    expect(client.getQueryState(getCollectedQuery("s1").queryKey)?.isInvalidated).toBe(false);
    expect(client.getQueryData(getCollectedQuery("s1").queryKey)).toEqual({ kind: "cancelled", read: 2, total: 5 });
  });
});

describe("the cache after a step that moves a session's date", () => {
  it("lists the session in the project with its new day, in the order of the days", () => {
    // Given: two sessions, the second on 21 September with a date that follows its material
    const client = createQueryClient();
    const first = createFieldSession("s1", "Zoo, erster Tag", "2026-09-14");
    const second = { ...createFieldSession("s2", "Zoo, zweiter Tag", "2026-09-21"), isDateFollowingMaterial: true };
    setProject(client, { path: "/Zoo.feldspur", name: "Zoo", sessions: [first, second] });

    // When: a step places a recording of the second session on 10 September
    const movedSession = { ...second, date: "2026-09-10" };
    setSessionView(client, "s2", createSessionView("s2", { session: movedSession }));

    // Then
    const project = client.getQueryData(getProjectQuery(createMockPlatform()).queryKey);
    expect(project?.sessions).toEqual([movedSession, first]);
  });
});

describe("inserting the view of a session", () => {
  it("runs `onShown` once the view is in the cache, and gives nothing to wait for without it", async () => {
    // Given
    const client = createQueryClient();
    const sessionViewKey = getSessionViewQuery(createMockPlatform(), "s1").queryKey;
    const sessionView = createSessionView("s1");
    // When, Then: a mutation that returns this call has nothing to wait for
    expect(setSessionView(client, "s1", createSessionView("s1"))).toBeUndefined();
    // When
    let sessionViewWhenShown: unknown;
    await setSessionView(client, "s1", sessionView, () => {
      sessionViewWhenShown = client.getQueryData(sessionViewKey);
    });
    // Then
    expect(sessionViewWhenShown).toEqual(sessionView);
  });
});

describe("the cached preview of a session", () => {
  it.each`
    step                                   | takeStep
    ${"a change of the session"}           | ${(client: QueryClient) => setSessionView(client, "s1", createSessionView("s1"))}
    ${"an audio analysis (new waveforms)"} | ${(client: QueryClient) => invalidateEnvelopes(client, "s1")}
  `("is out of date after $step, in real time and cut by episodes", async ({ takeStep }) => {
    // Given: both previews of the session and one of another session, and the note about its last collecting run
    const client = createQueryClient();
    const platform = createMockPlatform({ getSessionPreview: () => Promise.resolve(SESSION_PREVIEW) });
    const previewQueries = [
      getSessionPreviewQuery(platform, "s1", "realtime"),
      getSessionPreviewQuery(platform, "s1", "episodes"),
      getSessionPreviewQuery(platform, "s2", "realtime"),
    ];
    for (const previewQuery of previewQueries) await client.fetchQuery(previewQuery);
    setCollected(client, "s1", { kind: "cancelled", read: 2, total: 5 });

    // When
    (takeStep as (client: QueryClient) => void)(client);

    // Then: only the previews of that session; the last answer stays until the new one is there
    expect(previewQueries.map(({ queryKey }) => client.getQueryState(queryKey)?.isInvalidated)).toEqual([
      true,
      true,
      false,
    ]);
    expect(client.getQueryData(previewQueries[0]!.queryKey)).toEqual(SESSION_PREVIEW);
    expect(client.getQueryState(getCollectedQuery("s1").queryKey)?.isInvalidated).toBe(false);
  });
});
