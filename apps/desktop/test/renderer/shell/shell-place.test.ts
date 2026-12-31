// @vitest-environment happy-dom
/**
 * Places in a project and what the frame remembers (`apps/desktop/src/renderer/shell/frame/place.ts`) and how the UI writes a
 * calendar day (`apps/desktop/src/renderer/i18n/format.ts`).
 */
import { beforeEach, describe, expect, it } from "vite-plus/test";
import { formatDate } from "../../../src/renderer/i18n/index.ts";
import {
  findPlace,
  getStartPlace,
  getStoredRailWidth,
  toPlaceInProject,
} from "../../../src/renderer/shell/frame/place.ts";
import { createFieldSession } from "../../../src/renderer/gallery/fixtures/session-fixture.ts";
import type { LastPlace, ProjectInfo, RecentProject } from "../../../src/shared/api/index.ts";

const project: ProjectInfo = {
  path: "/tmp/Feldforschung.feldspur",
  name: "Feldforschung",
  sessions: [createFieldSession("s1", "Zoo", "2026-09-14")],
};

describe("place remembered per project", () => {
  beforeEach(() => localStorage.clear());

  it.each`
    address                               | place                             | scenario
    ${"/overview"}                        | ${{ to: "/overview" }}            | ${"the overview"}
    ${"/project/log"}                     | ${{ to: "/project/log" }}         | ${"a part of the project's settings"}
    ${"/project"}                         | ${{ to: "/project/dataset" }}     | ${"the page as remembered before its parts had addresses"}
    ${"/project/attic"}                   | ${null}                           | ${"a part that does not exist"}
    ${"/project/log/extra"}               | ${null}                           | ${"an address below a part"}
    ${"/session/s1/preview"}              | ${createSessionTarget("preview")} | ${"a room of a session"}
    ${"/session/s1/timeline/diary"}       | ${createTimelineTarget("diary")}  | ${"a task of the time axis"}
    ${"/session/s1/timeline"}             | ${createTimelineTarget("clocks")} | ${"the time axis as remembered before its tasks had addresses"}
    ${"/session/s1/timeline/attic"}       | ${null}                           | ${"a task that does not exist"}
    ${"/session/s1/preview/diary"}        | ${null}                           | ${"an address below a room without tasks"}
    ${"/session/s1/timeline/diary/extra"} | ${null}                           | ${"an address below a task"}
    ${"/session/s9/timeline"}             | ${null}                           | ${"a session that is not in the project"}
    ${"/session/s1/basement"}             | ${null}                           | ${"a room that does not exist"}
    ${"/session/s1"}                      | ${null}                           | ${"a session without a room"}
    ${"/"}                                | ${null}                           | ${"the start"}
  `("reads “$address” as $scenario", ({ address, place }) => {
    expect(findPlace(getAddress(address), project)).toEqual(place);
  });

  it.each`
    room               | place                                                     | scenario
    ${"transcription"} | ${createSessionTarget("transcription", { source: "v2" })} | ${"keeps the file it works on"}
    ${"preview"}       | ${createSessionTarget("preview")}                         | ${"leaves out the file marked inside it"}
  `("reads the room $room with “?source=” as a place that $scenario", ({ room, place }) => {
    expect(findPlace(getAddress(`/session/s1/${room}`, { source: "v2", at: 5000 }), project)).toEqual(place);
  });

  /** The recent list with the project's entry holding a place. */
  const getRecentWith = (lastPlace: LastPlace | null, path = project.path): RecentProject[] => [
    { path, name: "Feldforschung", openedAt: "", folder: "", missing: false, lastPlace },
  ];
  const SESSION_PLACE = {
    kind: "session",
    sessionId: "s1",
    room: "preview",
    sessionTitle: "Zoo",
    sessionPlainDateString: "2026-09-14",
  } as const;

  it("opens a project at the overview when nothing is remembered", () => {
    expect(getStartPlace(project, getRecentWith(null))).toEqual({ to: "/overview" });
    expect(getStartPlace(project, [])).toEqual({ to: "/overview" });
  });

  it.each`
    lastPlace                                                    | start
    ${SESSION_PLACE}                                             | ${createSessionTarget("preview")}
    ${{ kind: "project", projectPart: "backups" }}               | ${{ to: "/project/backups" }}
    ${{ kind: "overview" }}                                      | ${{ to: "/overview" }}
    ${{ ...SESSION_PLACE, room: "basement" }}                    | ${{ to: "/overview" }}
    ${{ kind: "project", projectPart: "attic" }}                 | ${{ to: "/overview" }}
    ${{ ...SESSION_PLACE, room: "timeline", task: "decisions" }} | ${createTimelineTarget("decisions")}
    ${{ ...SESSION_PLACE, room: "timeline" }}                    | ${createTimelineTarget("clocks")}
  `(
    "opens a project where work stopped ($lastPlace.kind), or at the overview if that place is not known",
    ({ lastPlace, start }) => {
      expect(getStartPlace(project, getRecentWith(lastPlace))).toEqual(start);
    },
  );

  it("falls back to the overview when the remembered session has been deleted", () => {
    expect(getStartPlace({ ...project, sessions: [] }, getRecentWith(SESSION_PLACE))).toEqual({ to: "/overview" });
  });

  it("takes each project's place from its own entry", () => {
    expect(getStartPlace(project, getRecentWith(SESSION_PLACE, "/tmp/Otter.feldspur"))).toEqual({ to: "/overview" });
  });

  it.each`
    address                         | place
    ${"/overview"}                  | ${{ kind: "overview" }}
    ${"/project/log"}               | ${{ kind: "project", projectPart: "log" }}
    ${"/session/s1/preview"}        | ${{ kind: "session", sessionId: "s1", room: "preview" }}
    ${"/session/s1/timeline/diary"} | ${{ kind: "session", sessionId: "s1", room: "timeline", task: "diary" }}
  `("reports “$address” to the main process as $place.kind", ({ address, place }) => {
    expect(toPlaceInProject(findPlace(getAddress(address), project)!)).toEqual(place);
  });

  it("reports the file the transcription works on, and opens the project there again", () => {
    // When
    const place = toPlaceInProject(findPlace(getAddress("/session/s1/transcription", { source: "v2" }), project)!);
    // Then
    expect(place).toEqual({ kind: "session", sessionId: "s1", room: "transcription", sourceId: "v2" });
    // When: the main process kept it with the file's label
    const keptPlace = { ...SESSION_PLACE, room: "transcription", sourceId: "v2", sourceLabel: "V-02" };
    const start = getStartPlace(project, getRecentWith(keptPlace));
    // Then
    expect(start).toEqual(createSessionTarget("transcription", { source: "v2" }));
  });
});

describe("place of a diary entry being typed up", () => {
  const diaryEntrySearch = { diaryEntry: "e1" };
  const keptPlace = { kind: "session", sessionId: "s1", room: "transcription", diaryEntryId: "e1" } as const;

  it("is reported with the entry, and the project opens there again", () => {
    const place = findPlace(getAddress("/session/s1/transcription", diaryEntrySearch), project)!;
    expect(place).toEqual(createSessionTarget("transcription", diaryEntrySearch));
    expect(toPlaceInProject(place)).toEqual(keptPlace);
    const lastPlace = { ...keptPlace, sessionTitle: "Zoo", sessionPlainDateString: "2026-09-14", sourceLabel: "T-02" };
    const recentProject = { path: project.path, name: "", openedAt: "", folder: "", missing: false, lastPlace };
    expect(getStartPlace(project, [recentProject])).toEqual(createSessionTarget("transcription", diaryEntrySearch));
  });
});

describe("width of the bar", () => {
  beforeEach(() => localStorage.clear());

  it.each`
    stored       | width  | scenario
    ${null}      | ${216} | ${"nothing remembered: as designed"}
    ${"240"}     | ${240} | ${"a remembered width"}
    ${"12"}      | ${176} | ${"narrower than the bar gets"}
    ${"4000"}    | ${360} | ${"wider than the bar gets"}
    ${"garbage"} | ${216} | ${"not a number"}
  `("is $width for “$stored”: $scenario", ({ stored, width }) => {
    if (stored !== null) localStorage.setItem("feldspur.railWidth", stored);
    expect(getStoredRailWidth()).toBe(width);
  });
});

describe("calendar day in the UI language", () => {
  it.each`
    locale  | text              | scenario
    ${"de"} | ${"14.09.2026"}   | ${"German: digits with dots"}
    ${"en"} | ${"14 Sept 2026"} | ${"English: day first, month as a word"}
  `("writes 2026-09-14 as “$text”: $scenario", ({ locale, text }) => {
    expect(formatDate("2026-09-14", locale)).toBe(text);
  });

  it("leaves text that is no calendar day as it is", () => {
    expect(formatDate("", "de")).toBe("");
    expect(formatDate("gestern", "de")).toBe("gestern");
  });
});

function createSessionTarget(room: string, search = {}) {
  return {
    to: "/session/$sessionId/$room",
    params: { sessionId: "s1", room },
    search,
  };
}
/** The place of a task of the room “Zeitachse” in session `s1`. */
function createTimelineTarget(task: string) {
  return {
    to: `/session/$sessionId/timeline/${task}`,
    params: { sessionId: "s1" },
    search: {},
  };
}
/** An address inside the frame, with the values after its `?`. */
function getAddress(pathname: string, search = {}) {
  return { pathname, search };
}
