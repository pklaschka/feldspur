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
  getSessionViewQuery,
  setCollected,
  setResearchers,
  setSessionView,
} from "../src/renderer/platform/index.ts";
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
