/**
 * The list “Zuletzt geöffnet” (`apps/desktop/src/main/recent.ts`): the place where work stopped in each project, as the
 * start page names it without opening the project.
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectStore } from "@feldspur/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

let userData = "";
vi.mock("electron", () => ({ app: { getPath: () => userData, addRecentDocument: () => {} } }));
const { getRecentProjects, refreshLastPlace, rememberLastPlace, rememberProject, forgetProject } =
  await import("../src/main/recent.ts");

let store: ProjectStore;
beforeEach(() => {
  userData = mkdtempSync(join(tmpdir(), "feldspur-recent-"));
  store = ProjectStore.create(join(userData, "Zoo.feldspur"), { name: "Zoo" });
  rememberProject(store.path, "Zoo");
});
afterEach(() => {
  store.close();
  rmSync(userData, { recursive: true, force: true });
});

const addSession = (title: string) => store.addSession({ title, date: "2026-09-14", place: "", extra: {} });
const getLastPlace = () => getRecentProjects().find((entry) => entry.path === store.path)?.lastPlace;

describe("where work stopped", () => {
  it("is not known for a project just opened", () => {
    expect(getLastPlace()).toBeNull();
  });

  it("keeps a session's place with its name and day from the project, and keeps it when the project opens again", () => {
    // Given
    const session = addSession("Wochenmarkt");
    // When
    const recent = rememberLastPlace(store, { kind: "session", sessionId: session.id, room: "timeline" });
    rememberProject(store.path, "Zoo");
    // Then
    const expected = {
      kind: "session",
      sessionId: session.id,
      room: "timeline",
      sessionTitle: "Wochenmarkt",
      sessionPlainDateString: "2026-09-14",
    };
    expect(recent[0]?.lastPlace).toEqual(expected);
    expect(getLastPlace()).toEqual(expected);
  });

  it.each`
    place                                                       | scenario
    ${{ kind: "session", sessionId: "gone", room: "timeline" }} | ${"a session not in the project"}
    ${{ kind: "attic" }}                                        | ${"something that is no place"}
  `("keeps the place it had when the UI reports $scenario", ({ place }) => {
    rememberLastPlace(store, { kind: "overview" });
    rememberLastPlace(store, place);
    expect(getLastPlace()).toEqual({ kind: "overview" });
  });

  it("names the session as it is when the project closes, and forgets a place whose session was deleted", () => {
    // Given
    const session = addSession("Wochenmarkt");
    rememberLastPlace(store, { kind: "session", sessionId: session.id, room: "material" });
    // When: renamed, then the project closes
    store.updateSession(session.id, { title: "Flohmarkt" });
    refreshLastPlace(store);
    // Then
    expect(getLastPlace()).toEqual(expect.objectContaining({ sessionTitle: "Flohmarkt" }));
    // When: deleted, then the project closes
    store.deleteSession(session.id);
    refreshLastPlace(store);
    // Then
    expect(getLastPlace()).toBeNull();
  });

  it("goes with the entry, and a list from an older version reads without places", () => {
    rememberLastPlace(store, { kind: "project", part: "log" });
    expect(forgetProject(store.path)).toEqual([]);
    writeFileSync(
      join(userData, "zuletzt-geoeffnet.json"),
      JSON.stringify([{ path: "/a.feldspur", name: "A", openedAt: "" }]),
    );
    expect(getRecentProjects()).toEqual([expect.objectContaining({ path: "/a.feldspur", lastPlace: null })]);
  });

  it("is dropped with a damaged list, which reads as empty and is written anew on the next open", () => {
    // Given: a list that is no JSON
    writeFileSync(join(userData, "zuletzt-geoeffnet.json"), "{ kaputt");

    // When
    const recentProjects = getRecentProjects();
    rememberProject(store.path, "Zoo");

    // Then
    expect(recentProjects).toEqual([]);
    expect(getRecentProjects()).toEqual([expect.objectContaining({ path: store.path, lastPlace: null })]);
  });
});
