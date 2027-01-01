// @vitest-environment happy-dom
/**
 * The search (`apps/desktop/src/renderer/shell/search/search.ts`, `Search.tsx`): what can be found in a session, and the
 * dialog that searches one session or all of them and leads to the jump target of a hit.
 */
import { act } from "react";
import { createPlainDateTimeMs } from "@feldspur/core/time";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { setLocale } from "../../../src/renderer/i18n/index.ts";
import { indexSession, search, searchSessions, toJumpTargetSearch } from "../../../src/renderer/shell/search/search.ts";
import type { ProjectInfo, SessionView } from "../../../src/shared/api/index.ts";
import { createFieldSession } from "../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { createSourceView } from "../../../src/renderer/gallery/fixtures/material-fixture.ts";
import { click, closeApps, createSessionView, openApp, press, settle } from "./shell-app.tsx";
import { getHighlightedParts } from "../../../src/renderer/model/text.ts";

const WORDS = {
  language: "de",
  untyped: "(noch nicht abgetippt)",
  done: "erledigt",
  episode: (episodeNumber: number) => `Episode ${episodeNumber}`,
};

// Made-up example, no research data.
const sessionView = createSessionView("s2", {
  sources: [
    createSourceView({
      id: "a1",
      label: "A-01",
      sourceKind: "audio",
      deviceLabel: "Rekorder",
      fileName: "Marktplatz.wav",
      personName: "Kim",
      startPlainDateTimeMs: getPlainDateTimeMsAt(10, 0),
    }),
    createSourceView({
      id: "t1",
      label: "T-01",
      sourceKind: "diary",
      deviceLabel: "Tagebuch",
      fileName: "Heft.pdf",
      personName: "",
      startPlainDateTimeMs: null,
    }),
  ],
  transcriptLines: [
    {
      id: "l1",
      sourceId: "a1",
      atMediaMs: 5_000,
      plainDateTimeMs: getPlainDateTimeMsAt(10, 0, 5),
      speaker: "S1",
      text: "Wir treffen uns am Brunnen.",
      isUnreadImport: false,
    },
    {
      id: "l2",
      sourceId: "a1",
      atMediaMs: 65_000,
      plainDateTimeMs: getPlainDateTimeMsAt(10, 1, 5),
      speaker: "S2",
      text: "Die Straße ist gesperrt.",
      isUnreadImport: false,
    },
  ],
  sourceNotes: [
    { id: "n1", sourceId: "a1", fromMediaMs: 120_000, toMediaMs: null, text: "Hier noch abtippen", done: false },
  ],
  diaryEntries: [
    {
      id: "e1",
      diaryEntryNumberInSession: 2,
      shortText: "Gespräch über Brunnenfest",
      fullText: "",
      notedAtPlainTimeString: "10:30",
      lookbackRange: {
        startPlainDateTimeMs: getPlainDateTimeMsAt(10, 15),
        endPlainDateTimeMs: getPlainDateTimeMsAt(10, 30),
      },
      lookbackMinutes: null,
      diaryEntryMode: "short",
      frames: [{ sourceId: "t1", diaryPageNumber: 1, diaryPageLabel: "1", x: 0, y: 0, width: 1, height: 1 }],
      role: "timeline",
      title: "",
      contextMade: "",
      refs: [],
      contextPosition: null,
      diaryEntryKind: "timed",
      marginNoteOfDiaryEntryId: null,
      marginNoteIds: [],
      isEndConfirmed: false,
      isTranscribed: false,
      label: "T-01 · 2",
      continuation: null,
    },
  ],
  episodes: [
    {
      index: 1,
      startPlainDateTimeMs: getPlainDateTimeMsAt(10, 0),
      endPlainDateTimeMs: getPlainDateTimeMsAt(10, 30),
      sourceLabels: ["A-01"],
    },
  ],
});

describe("what a search finds", () => {
  // Given: a recording with two transcript lines, a note, a diary entry and an episode
  const items = indexSession(sessionView, WORDS);

  it("finds transcript and diary regardless of case, and names where each hit points", () => {
    const { hits } = search(items, "brunnen", 60);
    expect(hits.map((hit) => [hit.kind, hit.label])).toEqual([
      ["transcriptLine", "A-01"],
      ["diaryEntry", "T-01 · 2"],
    ]);
    expect(toJumpTargetSearch(hits[0]!)).toEqual({ source: "a1", at: 5_000 });
    // The entry itself, so typing opens on its page (also in the middle of a PDF)
    expect(toJumpTargetSearch(hits[1]!)).toEqual({ diaryEntry: "e1" });
  });

  it.each`
    query                   | count | scenario
    ${"STRASSE gesperrt"}   | ${1}  | ${"ß as ss, both words in one line"}
    ${"strasse brunnen"}    | ${0}  | ${"words in different lines"}
    ${"gespräch"}           | ${1}  | ${"with umlaut"}
    ${"gesprach"}           | ${1}  | ${"umlaut without dots"}
    ${"s2"}                 | ${1}  | ${"the speaker"}
    ${'"strasse"'}          | ${1}  | ${"a word in straight quotation marks"}
    ${"„Straße“ gesperrt!"} | ${1}  | ${"quotation marks and punctuation the text does not have"}
    ${"„"}                  | ${0}  | ${"only a quotation mark"}
    ${"  "}                 | ${0}  | ${"only white space"}
  `("“$query” gives $count hits: $scenario", ({ query, count }) => {
    expect(search(items, query, 60).hits).toHaveLength(count);
  });

  it("finds by time of day and by file name", () => {
    // The diary entry is found at the time it was noted.
    expect(search(items, "10:30", 60).hits.map((hit) => hit.kind)).toContain("diaryEntry");
    expect(search(items, "10:15", 60).hits.map((hit) => hit.kind)).not.toContain("diaryEntry");
    expect(search(items, "marktplatz", 60).hits.map((hit) => hit.kind)).toEqual(["source"]);
  });

  it.each`
    query         | clock           | found    | scenario
    ${"10:15"}    | ${[11, 10, 15]} | ${false} | ${"the same digits as minute and second"}
    ${"1:10"}     | ${[11, 10, 0]}  | ${false} | ${"an hour that only ends in the same digit"}
    ${"9:05"}     | ${[19, 5, 0]}   | ${false} | ${"an hour ten hours later"}
    ${"9:05"}     | ${[9, 5, 59]}   | ${true}  | ${"the last second of the minute, hour typed with one digit"}
    ${"09:05:30"} | ${[9, 5, 30]}   | ${true}  | ${"the very second"}
    ${"09:05:30"} | ${[9, 5, 31]}   | ${false} | ${"the next second"}
  `("a time of day “$query” finds a line at $clock: $found ($scenario)", ({ query, clock, found }) => {
    const [hh, mm, ss] = clock as [number, number, number];
    const index = indexSession(
      {
        ...sessionView,
        sourceNotes: [],
        diaryEntries: [],
        episodes: [],
        transcriptLines: [{ ...sessionView.transcriptLines[0]!, plainDateTimeMs: getPlainDateTimeMsAt(hh, mm, ss) }],
      },
      WORDS,
    );
    expect(search(index, query, 60).total).toBe(found ? 1 : 0);
  });

  it("finds an episode by any minute it runs through, and a time of day written in a text", () => {
    expect(search(items, "10:15", 60).hits.map((hit) => hit.kind)).toEqual(["episode"]);
    expect(search(indexLines("Treffpunkt um 23:59 am Tor"), "23:59", 60).total).toBe(1);
  });

  it("finds notes at their point in the recording and episodes by their number", () => {
    const [note] = search(items, "abtippen", 60).hits;
    expect(note).toMatchObject({ kind: "note", plainDateTimeMs: getPlainDateTimeMsAt(10, 2) });
    expect(toJumpTargetSearch(note!)).toEqual({ source: "a1", at: 120_000 });
    expect(toJumpTargetSearch(search(items, "episode 1", 60).hits[0]!)).toEqual({ episode: 1 });
  });

  it("builds the index of a view once and again when the language changes", () => {
    expect(indexSession(sessionView, { ...WORDS })).toBe(items);
    expect(indexSession(sessionView, { ...WORDS, language: "en" })).not.toBe(items);
  });

  it("counts all hits, even if only the first are returned", () => {
    const many = indexLines(...Array.from({ length: 5 }, (_, index) => `Eintrag ${index}`));
    expect(search(many, "eintrag", 3)).toMatchObject({ total: 5, hits: { length: 3 } });
  });

  it("keeps the hits of several sessions apart and shares the limit between them", () => {
    const one = indexLines("Brunnen eins", "Brunnen zwei");
    const found = searchSessions(
      [
        { id: "s1", index: one },
        { id: "s2", index: null },
        { id: "s3", index: indexLines("kein Treffer") },
        { id: "s4", index: one },
      ],
      "brunnen",
      3,
    );
    expect(found.total).toBe(4);
    expect(found.groups.map((group) => [group.sessionId, group.hits.length, group.total])).toEqual([
      ["s1", 2, 2],
      ["s4", 1, 2],
    ]);
  });

  it("marks the matches in the text", () => {
    expect(getHighlightedParts("Am Brunnen", "brunnen")).toEqual([
      { text: "Am ", hit: false },
      { text: "Brunnen", hit: true },
    ]);
  });

  it("marks a word without the quotation marks around it, however they were typed", () => {
    expect(getHighlightedParts("Der „Brunnen“ dort", '"brunnen"')).toEqual([
      { text: "Der „", hit: false },
      { text: "Brunnen", hit: true },
      { text: "“ dort", hit: false },
    ]);
  });

  it("marks the match behind an “ß” too, which is longer once its case is ignored", () => {
    expect(getHighlightedParts("Die Straße am Brunnen", "brunnen strasse")).toEqual([
      { text: "Die ", hit: false },
      { text: "Straße", hit: true },
      { text: " am ", hit: false },
      { text: "Brunnen", hit: true },
    ]);
  });
});

const project: ProjectInfo = {
  path: "/tmp/Feldforschung.feldspur",
  name: "Feldforschung",
  sessions: [
    createFieldSession("s1", "Markt, erster Tag", "2026-09-07"),
    createFieldSession("s2", "Markt, zweiter Tag", "2026-09-14"),
  ],
};
const otherSessionView: SessionView = {
  ...sessionView,
  session: { ...sessionView.session, id: "s1" },
  transcriptLines: [{ ...sessionView.transcriptLines[0]!, text: "Der Brunnen war letzte Woche trocken." }],
};

describe("search dialog", () => {
  beforeEach(() => setLocale("de"));
  afterEach(closeApps);

  /** Opens the dialog in an open app with Ctrl+K and gives what it takes to work in it. */
  const openDialog = async (host: HTMLElement) => {
    await press({ key: "k", code: "KeyK", ctrlKey: true });
    const dialog = host.querySelector<HTMLDialogElement>("dialog[data-bare]")!;
    const field = dialog.querySelector<HTMLInputElement>('[role="combobox"]')!;
    const type = async (text: string) => {
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, text);
        field.dispatchEvent(new Event("input", { bubbles: true }));
        await settle();
      });
    };
    const pressKey = async (init: KeyboardEventInit) => {
      await act(async () => {
        field.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, ...init }));
        await settle();
      });
    };
    const getOptions = () => [...dialog.querySelectorAll('[role="option"]')];
    return { dialog, field, type, key: pressKey, options: getOptions };
  };
  const openSearch = async (at: string, openSessionView = sessionView) => {
    const app = await openApp(at, project, {
      getSession: async (id) => (id === "s2" ? openSessionView : otherSessionView),
    });
    return { ...app, ...(await openDialog(app.host)) };
  };

  it("opens with Ctrl+K, also from the button in the header, and searches the open session first", async () => {
    const { dialog, host } = await openSearch("/session/s2/material");
    expect(dialog.open).toBe(true);
    expect(dialog.querySelector<HTMLInputElement>("input[type=radio]:checked")?.parentElement?.textContent).toBe(
      "Dieser Einsatz",
    );
    await act(async () => dialog.close());
    await click([...host.querySelectorAll("button")].find((button) => button.textContent?.startsWith("Suchen")));
    expect(dialog.open).toBe(true);
  });

  it("lists the hits of the open session and says how many there are", async () => {
    const { dialog, field, type, options } = await openSearch("/session/s2/material");
    await type("brunnen");
    expect(options().map((option) => option.textContent)).toEqual([
      "A-0110:00:05S1Wir treffen uns am Brunnen.",
      "T-01 · 210:30:00Gespräch über Brunnenfest",
    ]);
    expect(dialog.querySelector("output")?.textContent).toBe("2 Treffer.");
    expect(dialog.querySelector("mark")?.textContent).toBe("Brunnen");
    // Then: the field names the first hit as the active one
    expect(field.getAttribute("aria-activedescendant")).toBe(options()[0]!.id);
    expect(field.getAttribute("aria-expanded")).toBe("true");
  });

  it("shows a long text from shortly before the words found, so they are seen in its two lines", async () => {
    // Given
    const text = `${"Wir gehen weiter. ".repeat(12)}Hier steht der Brunnen, und er läuft.`;
    const { dialog, type, options } = await openSearch("/session/s2/material", {
      ...sessionView,
      transcriptLines: [{ ...sessionView.transcriptLines[0]!, text }],
      diaryEntries: [],
    });

    // When
    await type("brunnen");

    // Then
    expect(options()[0]!.textContent).toBe("A-0110:00:05S1… Wir gehen weiter. Hier steht der Brunnen, und er läuft.");
    expect(dialog.querySelector("mark")?.textContent).toBe("Brunnen");
  });

  it("searches all sessions when asked to, the open one first, each under its own heading", async () => {
    const { dialog, type, options } = await openSearch("/session/s2/material");
    await click(dialog.querySelectorAll("input[type=radio]")[1]);
    await type("brunnen");
    expect([...dialog.querySelectorAll('[role="group"]')].map((group) => group.firstElementChild?.textContent)).toEqual(
      ["14.09.2026 Markt, zweiter Tag2 Treffer", "07.09.2026 Markt, erster Tag2 Treffer"],
    );
    expect(options()).toHaveLength(4);
  });

  it("changes between the open session and all with Tab in the field, which keeps the focus", async () => {
    // Given
    const { dialog, field, type, key, options } = await openSearch("/session/s2/material");
    const getChosenScope = () =>
      dialog.querySelector<HTMLInputElement>("input[type=radio]:checked")?.parentElement?.textContent;
    await type("brunnen");

    // Then: the hint about the key describes the field to screen readers
    const searchScopeHint = document.getElementById(field.getAttribute("aria-describedby")!);
    expect(searchScopeHint?.textContent).toBe("Tab wechselt, wo gesucht wird");

    // When / Then
    await key({ key: "Tab", cancelable: true });
    expect(getChosenScope()).toBe("Alle Einsätze");
    expect(options()).toHaveLength(4);
    await key({ key: "Tab", cancelable: true });
    expect(getChosenScope()).toBe("Dieser Einsatz");

    // When: Shift+Tab, which leaves the field
    await key({ key: "Tab", shiftKey: true, cancelable: true });
    // Then
    expect(getChosenScope()).toBe("Dieser Einsatz");
  });

  it("leaves Tab to the browser where only all sessions can be searched", async () => {
    const { field } = await openSearch("/overview");
    const tabKeyDown = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    await act(async () => field.dispatchEvent(tabKeyDown));
    expect(tabKeyDown.defaultPrevented).toBe(false);
    expect(field.hasAttribute("aria-describedby")).toBe(false);
  });

  it("searches all sessions from the overview, where no session is open", async () => {
    const { dialog, host } = await openSearch("/overview");
    const [here, all] = [...dialog.querySelectorAll<HTMLInputElement>("input[type=radio]")];
    expect(here!.disabled).toBe(true);
    expect(all!.checked).toBe(true);
    expect(
      [...host.querySelectorAll("button")].some((button) =>
        button.textContent?.startsWith("In allen Einsätzen suchen"),
      ),
    ).toBe(true);
  });

  it("walks through the hits with the arrow keys and leads with Enter to the jump target in its room", async () => {
    const { dialog, field, type, key, options, history } = await openSearch("/session/s2/material");
    await type("brunnen");
    await key({ key: "ArrowDown" });
    await key({ key: "ArrowDown" });
    expect(field.getAttribute("aria-activedescendant")).toBe(options()[1]!.id);
    await key({ key: "ArrowUp" });
    expect(options()[0]!.getAttribute("aria-selected")).toBe("true");
    await key({ key: "Enter" });
    expect(history.location.pathname).toBe("/session/s2/transcription");
    expect(history.location.search).toBe("?source=a1&at=5000");
    // The room is told what was found where, to mark it.
    expect(history.location.state.searchMark).toEqual({
      foundIn: { kind: "transcriptLine", transcriptLineId: "l1" },
      searchQuery: "brunnen",
    });
    expect(dialog.open).toBe(false);
  });

  it("leads from the text of a diary entry to its transcription, where the word is to be marked", async () => {
    const { type, key, history } = await openSearch("/session/s2/material");
    await type("brunnenfest");
    await key({ key: "Enter" });
    expect(history.location.pathname).toBe("/session/s2/transcription");
    expect(history.location.search).toBe("?diaryEntry=e1");
    expect(history.location.state.searchMark).toEqual({
      foundIn: { kind: "diaryEntry", diaryEntryId: "e1" },
      searchQuery: "brunnenfest",
    });
  });

  it("opens the same hit a second time as a navigation of its own, so the room goes there again", async () => {
    const { host, type, key, history } = await openSearch("/session/s2/material");
    await type("marktplatz");
    await key({ key: "Enter", altKey: true });
    const firstKey = history.location.state.__TSR_key;
    // When: the search is opened again, with the same query
    const secondSearch = await openDialog(host);
    await secondSearch.type("marktplatz");
    await secondSearch.key({ key: "Enter", altKey: true });
    // Then: the address is the same, the entry in the history a new one
    expect(history.location.search).toBe(`?plainDateTimeMs=${10 * 60 * 60 * 1000}`);
    expect(history.location.state.__TSR_key).not.toBe(firstKey);
  });

  it("shows the hit in the preview with Alt+Enter, and a click leads to a hit in another session", async () => {
    const first = await openSearch("/session/s2/material");
    await first.type("marktplatz");
    await first.key({ key: "Enter", altKey: true });
    expect(first.history.location.pathname).toBe("/session/s2/preview");
    // Then: the preview gets the session time of the hit, 10:00, the only kind of place it knows
    expect(first.history.location.search).toBe(`?plainDateTimeMs=${10 * 60 * 60 * 1000}`);
    closeApps();
    const second = await openSearch("/overview");
    await second.type("trocken");
    await click(second.options()[0]);
    expect(second.history.location.pathname).toBe("/session/s1/transcription");
  });

  it.each`
    query          | at                        | said
    ${"Fütterung"} | ${"/session/s2/material"} | ${"Nichts gefunden für „Fütterung“."}
    ${"23:59"}     | ${"/session/s2/material"} | ${"Um 23:59 Uhr liegt in diesem Einsatz kein Eintrag."}
    ${"23:59"}     | ${"/overview"}            | ${"Um 23:59 Uhr liegt in keinem Einsatz ein Eintrag."}
  `("says for “$query” at $at what was searched: $said", async ({ query, at, said }) => {
    const { dialog, type, field } = await openSearch(at);
    await type(query);
    expect(dialog.querySelector("output")?.textContent).toBe(said);
    expect(dialog.textContent).toContain(
      at === "/overview" ? "Episoden aller 2 Einsätze." : "Episoden dieses Einsatzes.",
    );
    expect(field.getAttribute("aria-expanded")).toBe("false");
  });

  it("keeps one status region while the result changes, so a screen reader hears “nothing found” too", async () => {
    const { dialog, type } = await openSearch("/session/s2/material");
    // Given: the status says how many hits there are
    await type("brunnen");
    const status = dialog.querySelector("output");
    // When: the query no longer finds anything
    await type("brunnenx");
    // Then: the same element now says so
    expect(dialog.querySelector("output")).toBe(status);
    expect(status?.textContent).toBe("Nichts gefunden für „brunnenx“.");
  });

  it("starts fresh every time it opens", async () => {
    const { dialog, type } = await openSearch("/session/s2/material");
    await type("brunnen");
    await act(async () => dialog.close());
    await press({ key: "k", code: "KeyK", ctrlKey: true });
    expect(dialog.querySelector<HTMLInputElement>('[role="combobox"]')?.value).toBe("");
  });
});

/** A point in time on the made-up session day (1970-01-01, the day of `PlainDateTimeMs` 0). */
function getPlainDateTimeMsAt(hour: number, minute: number, second = 0) {
  return createPlainDateTimeMs(1970, 1, 1, hour, minute, second);
}

/** The index of a session whose transcript has exactly these lines. */
function indexLines(...texts: string[]) {
  return indexSession(
    {
      ...sessionView,
      sourceNotes: [],
      diaryEntries: [],
      episodes: [],
      transcriptLines: texts.map((text) => ({ ...sessionView.transcriptLines[0]!, text })),
    },
    WORDS,
  );
}
