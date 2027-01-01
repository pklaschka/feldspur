/**
 * The list “Zuletzt geöffnet” (`apps/desktop/src/main/project/recent.ts`): the place where work stopped in each project, as the
 * start page names it without opening the project.
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectStore } from "@feldspur/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

let userData = "";
let store: ProjectStore;

vi.mock("electron", () => ({ app: { getPath: () => userData, addRecentDocument: () => {} } }));
const { getRecentProjects, refreshLastPlace, rememberLastPlace, rememberProject, forgetProject } =
  await import("../../../src/main/project/recent.ts");

beforeEach(() => {
  userData = mkdtempSync(join(tmpdir(), "feldspur-recent-"));
  store = ProjectStore.create(join(userData, "Zoo.feldspur"), { projectName: "Zoo" });
  rememberProject(store.path, "Zoo");
});
afterEach(() => {
  store.close();
  rmSync(userData, { recursive: true, force: true });
});

describe("where work stopped", () => {
  it("is not known for a project just opened", () => {
    expect(getLastPlace()).toBeNull();
  });

  it("keeps a session's place with its name and day from the project, and keeps it when the project opens again", () => {
    // Given
    const session = addSession("Wochenmarkt");
    // When
    const recent = rememberLastPlace(store, store.path, { kind: "session", sessionId: session.id, room: "timeline" });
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

  it("keeps the file open in a room with its short label, and leaves out a file that is not in the session", () => {
    // Given
    const session = addSession("Wochenmarkt");
    const video = addVideo(session.id);
    // When
    rememberLastPlace(store, store.path, {
      kind: "session",
      sessionId: session.id,
      room: "transcription",
      sourceId: video.id,
    });
    // Then
    expect(getLastPlace()).toEqual(expect.objectContaining({ sourceId: video.id, sourceLabel: video.label }));
    // When: a file that is gone
    rememberLastPlace(store, store.path, {
      kind: "session",
      sessionId: session.id,
      room: "transcription",
      sourceId: "gone",
    });
    // Then: the room stays, without a file
    expect(getLastPlace()).toEqual(expect.not.objectContaining({ sourceLabel: expect.anything() }));
    expect(getLastPlace()).toEqual(expect.objectContaining({ room: "transcription" }));
  });

  it("keeps the diary entry typed up with the short label of its scan, and forgets one that was deleted", () => {
    const session = addSession("Wochenmarkt");
    const scan = addVideo(session.id);
    const diaryEntry = store.addDiaryEntry({
      sessionId: session.id,
      frames: [{ sourceId: scan.id, scanPageIndex: 0, x: 0, y: 0, width: 1, height: 1 }],
      notedAtPlainDateTimeMs: null,
    });
    const place = {
      kind: "session",
      sessionId: session.id,
      room: "transcription",
      diaryEntryId: diaryEntry.id,
    } as const;
    rememberLastPlace(store, store.path, place);
    expect(getLastPlace()).toEqual(expect.objectContaining({ ...place, sourceLabel: scan.label }));
    expect(getLastPlace()).not.toHaveProperty("sourceId");
    // When the entry is deleted and the project closes
    store.deleteDiaryEntry(diaryEntry.id);
    refreshLastPlace(store);
    expect(getLastPlace()).not.toHaveProperty("diaryEntryId");
    expect(getLastPlace()).toEqual(expect.objectContaining({ room: "transcription" }));
  });

  it("keeps the task of the timeline the work stopped in", () => {
    // Given
    const session = addSession("Wochenmarkt");
    // When
    rememberLastPlace(store, store.path, { kind: "session", sessionId: session.id, room: "timeline", task: "diary" });
    rememberProject(store.path, "Zoo");
    // Then
    expect(getLastPlace()).toEqual(expect.objectContaining({ room: "timeline", task: "diary" }));
  });

  it.each`
    place                                                       | scenario
    ${{ kind: "session", sessionId: "gone", room: "timeline" }} | ${"a session not in the project"}
    ${{ kind: "attic" }}                                        | ${"something that is no place"}
  `("keeps the place it had when the UI reports $scenario", ({ place }) => {
    rememberLastPlace(store, store.path, { kind: "overview" });
    rememberLastPlace(store, store.path, place);
    expect(getLastPlace()).toEqual({ kind: "overview" });
  });

  it("ignores a place reported for another project, as a report still on its way when the project switches", () => {
    // Given
    rememberLastPlace(store, store.path, { kind: "overview" });
    // When
    rememberLastPlace(store, join(userData, "Vorher.feldspur"), { kind: "project", projectPart: "log" });
    // Then
    expect(getLastPlace()).toEqual({ kind: "overview" });
  });

  it("names the session as it is when the project closes, and forgets a place whose session was deleted", () => {
    // Given
    const session = addSession("Wochenmarkt");
    rememberLastPlace(store, store.path, { kind: "session", sessionId: session.id, room: "material" });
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

  it("goes with the entry when the entry is taken off the list", () => {
    // Given
    rememberLastPlace(store, store.path, { kind: "project", projectPart: "log" });
    // When
    const recent = forgetProject(store.path);
    // Then
    expect(recent).toEqual([]);
  });

  it("reads a list from an older version without places", () => {
    // Given
    writeFileSync(
      join(userData, "zuletzt-geoeffnet.json"),
      JSON.stringify([{ path: "/a.feldspur", name: "A", openedAt: "" }]),
    );
    // When: the list is read, then the entry has no place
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

function addSession(title: string) {
  return store.addSession({ title, date: "2026-09-14", place: "", extra: {} });
}
/** A made-up video of the session, labelled “V-01”. */
function addVideo(sessionId: string) {
  const device = store.addDevice({ sessionId, label: "Kamera" });
  return store.addSource({
    sessionId,
    deviceId: device.id,
    originalPath: "/x/C0001.MP4",
    sizeBytes: 1,
    metadata: {},
    sourceKind: "video",
    fileName: "C0001.MP4",
    sha256: "1".padStart(64, "0"),
    durationMs: 60_000,
  });
}
function getLastPlace() {
  return getRecentProjects().find((entry) => entry.path === store.path)?.lastPlace;
}
