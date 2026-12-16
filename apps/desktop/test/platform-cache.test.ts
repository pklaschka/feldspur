// @vitest-environment happy-dom
/**
 * The TanStack Query cache of `platform` (`apps/desktop/src/renderer/platform/queries.ts`): what a step marks as out
 * of date, and what only lives in the cache and must survive it.
 */
import { describe, expect, it } from "vite-plus/test";
import {
  getCollectedQuery,
  createQueryClient,
  createFakePlatform,
  getProjectQuery,
  getSessionViewQuery,
  setCollected,
  setProject,
  setResearchers,
  setSessionView,
} from "../src/renderer/platform/index.ts";
import { createProjectSession } from "../src/renderer/gallery/fixtures.ts";
import { createSessionView } from "./shell-app.tsx";

describe("the cache after a change to the researchers", () => {
  it("asks for the sessions' views again but keeps how collecting ended", () => {
    // Given: a session's view and the note about its last collecting run
    const client = createQueryClient();
    const sessionViewKey = getSessionViewQuery(createFakePlatform(), "s1").queryKey;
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
    const first = createProjectSession("s1", "Zoo, erster Tag", "2026-09-14");
    const second = { ...createProjectSession("s2", "Zoo, zweiter Tag", "2026-09-21"), isDateFollowingMaterial: true };
    setProject(client, { path: "/Zoo.feldspur", name: "Zoo", sessions: [first, second] });

    // When: a step places a recording of the second session on 10 September
    const movedSession = { ...second, date: "2026-09-10" };
    setSessionView(client, "s2", createSessionView("s2", { session: movedSession }));

    // Then
    const project = client.getQueryData(getProjectQuery(createFakePlatform()).queryKey);
    expect(project?.sessions).toEqual([movedSession, first]);
  });
});
