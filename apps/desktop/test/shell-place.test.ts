// @vitest-environment happy-dom
/**
 * What the frame remembers (`apps/desktop/src/renderer/shell/place.ts`) and how the UI writes a calendar day
 * (`apps/desktop/src/renderer/i18n/format.ts`).
 */
import { beforeEach, describe, expect, it } from "vite-plus/test";
import { formatDate } from "../src/renderer/i18n/index.ts";
import { placeOf, rememberPlace, startPlace, getStoredRailWidth } from "../src/renderer/shell/place.ts";
import type { ProjectInfo } from "../src/shared/api.ts";

const project = {
  path: "/tmp/Feldforschung.feldspur",
  name: "Feldforschung",
  sessions: [{ id: "s1", title: "Zoo", date: "2026-09-14", place: "" }],
} as ProjectInfo;
const createSessionTarget = (room: string) => ({ to: "/session/$sessionId/$room", params: { sessionId: "s1", room } });

describe("place remembered per project", () => {
  beforeEach(() => localStorage.clear());

  it.each`
    address                   | place                              | scenario
    ${"/overview"}            | ${{ to: "/overview" }}             | ${"the overview"}
    ${"/project/log"}         | ${{ to: "/project/log" }}          | ${"a part of the project's settings"}
    ${"/project"}             | ${{ to: "/project/dataset" }}      | ${"the page as remembered before its parts had addresses"}
    ${"/project/attic"}       | ${null}                            | ${"a part that does not exist"}
    ${"/project/log/extra"}   | ${null}                            | ${"an address below a part"}
    ${"/session/s1/timeline"} | ${createSessionTarget("timeline")} | ${"a room of a session"}
    ${"/session/s9/timeline"} | ${null}                            | ${"a session that is not in the project"}
    ${"/session/s1/basement"} | ${null}                            | ${"a room that does not exist"}
    ${"/session/s1"}          | ${null}                            | ${"a session without a room"}
    ${"/"}                    | ${null}                            | ${"the start"}
  `("reads “$address” as $scenario", ({ address, place }) => {
    expect(placeOf(address, project)).toEqual(place);
  });

  it("opens a project at the overview when nothing is remembered", () => {
    expect(startPlace(project)).toEqual({ to: "/overview" });
  });

  it("opens a project where work stopped", () => {
    rememberPlace(project, "/session/s1/preview");
    expect(startPlace(project)).toEqual(createSessionTarget("preview"));
  });

  it("keeps the remembered place when the address names none", () => {
    rememberPlace(project, "/session/s1/preview");
    rememberPlace(project, "/session/gone/preview");
    expect(startPlace(project)).toEqual(createSessionTarget("preview"));
  });

  it("falls back to the overview when the remembered session has been deleted", () => {
    rememberPlace(project, "/session/s1/preview");
    expect(startPlace({ ...project, sessions: [] })).toEqual({ to: "/overview" });
  });

  it("remembers each project's place on its own", () => {
    rememberPlace(project, "/project/dataset");
    expect(startPlace({ ...project, path: "/tmp/Otter.feldspur" })).toEqual({ to: "/overview" });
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
