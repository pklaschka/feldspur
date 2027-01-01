// @vitest-environment happy-dom
/**
 * Undo and redo in the shell (`apps/desktop/src/renderer/shell/History.tsx`, `history.ts`): the two buttons in the
 * header, their keys, and the messages that follow a step.
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { setLocale } from "../../../src/renderer/i18n/index.ts";
import type { Platform } from "../../../src/renderer/platform/index.ts";
import {
  DIARY_VIEW_WITH_DIARY_ENTRY_WITHOUT_SCAN,
  DIARY_ENTRY_ON_IMAGE,
  DIARY_ENTRY_WITHOUT_SCAN,
} from "../../../src/renderer/gallery/fixtures/timeline-diary-fixture.ts";
import { showsUndoMessage, findShownPlace } from "../../../src/renderer/shell/history.ts";
import type { DiaryEntryView, HistoryResult, ProjectInfo } from "../../../src/shared/api/index.ts";
import { createFieldSession } from "../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { createSourceView } from "../../../src/renderer/gallery/fixtures/material-fixture.ts";
import { click, closeApps, createSessionView, openApp, press, getToasts } from "./shell-app.tsx";

// happy-dom cannot run pdf.js: every PDF page of the task “Tagebuch” fails to draw and says so in its place.
vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: {},
  getDocument: () => ({ promise: Promise.reject(new TypeError("no pdf.js in tests")) }),
}));

const project: ProjectInfo = {
  path: "/tmp/Feldforschung.feldspur",
  name: "Feldforschung",
  sessions: [createFieldSession("s1", "Zoo, erster Tag", "2026-09-14")],
};
const sessionView = createSessionView("s1", {
  sources: [createSourceView({ id: "a1", label: "A-01", sourceKind: "audio", fileName: "ZOOM0001.WAV" })],
});

describe("undo and redo in the header", () => {
  beforeEach(() => setLocale("de"));
  afterEach(closeApps);

  it("greys out both buttons while there is nothing to undo or redo", async () => {
    const { host } = await openShell("/overview", { getHistoryState: async () => createState(null) });
    expect(getButton(host, "Rückgängig").disabled).toBe(true);
    expect(getButton(host, "Wiederholen").disabled).toBe(true);
  });

  it("names on each button the step it would take back or do again", async () => {
    const { host } = await openShell("/overview", {
      getHistoryState: async () => createState("Quelle entfernt: A-01", "Anker gesetzt"),
    });
    expect(getButton(host, "Rückgängig").getAttribute("aria-description")).toBe("Quelle entfernt: A-01");
    expect(getButton(host, "Wiederholen").getAttribute("aria-description")).toBe("Anker gesetzt");
    expect(getButton(host, "Rückgängig").disabled).toBe(false);
  });

  it("undoes with Ctrl+Z in the open session, shows the new state and says what was undone", async () => {
    const renamed = { ...project, sessions: [{ ...project.sessions[0]!, title: "Zoo" }] };
    const undo = vi.fn(async () => createHistoryResult("Einsatzdaten geändert", { project: renamed }));
    const { host } = await openShell("/session/s1/material", {
      getHistoryState: async () => createState("Einsatzdaten geändert"),
      undo,
    });
    await press({ key: "z", code: "KeyZ", ctrlKey: true });
    expect(undo).toHaveBeenCalledWith("s1");
    expect(host.querySelector("main")?.previousElementSibling?.querySelector("h1")?.textContent).toBe("Zoo");
    expect(getToasts()).toEqual(["Rückgängig gemacht: Einsatzdaten geändertWiederholen"]);
  });

  it("does the step again from the message, and offers to undo it once more", async () => {
    const redo = vi.fn(async () => createHistoryResult("Einsatzdaten geändert"));
    const { host } = await openShell("/overview", {
      getHistoryState: async () => createState("Einsatzdaten geändert"),
      undo: async () => createHistoryResult("Einsatzdaten geändert"),
      redo,
    });
    await click(getButton(host, "Rückgängig"));
    await click(getToastButton("Wiederholen"));
    // Then: outside a session the main process is asked without one
    expect(redo).toHaveBeenCalledWith(null);
    expect(getToasts()).toEqual(["Wiederholt: Einsatzdaten geändertRückgängig"]);
  });

  it("leads with “Zeigen” to the jump target that changed, in the room where it is looked at", async () => {
    const { host, history } = await openShell("/session/s1/material", {
      getHistoryState: async () => createState("Notiz gelöscht"),
      undo: async () =>
        createHistoryResult("Notiz gelöscht", {
          sessionView,
          historyTarget: { kind: "note", sourceId: "a1", atMediaMs: 61_000 },
        }),
    });
    await click(getButton(host, "Rückgängig"));
    await click(getToastButton("Zeigen"));
    expect(history.location.pathname).toBe("/session/s1/transcription");
    expect(history.location.search).toBe("?source=a1&at=61000");
  });

  it("leads with “Zeigen” to a diary entry in the task “Tagebuch” of the time axis", async () => {
    const { host, history } = await openShell("/session/s1/material", {
      getHistoryState: async () => createState("Tagebucheintrag geändert"),
      undo: async () =>
        createHistoryResult("Tagebucheintrag geändert", {
          sessionView: { ...sessionView, diaryEntries: [{ ...DIARY_ENTRY_ON_IMAGE, id: "e1" }] },
          historyTarget: { kind: "diaryEntry", diaryEntryId: "e1", sourceId: "a1" },
        }),
    });
    await click(getButton(host, "Rückgängig"));
    await click(getToastButton("Zeigen"));
    expect(history.location.pathname).toBe("/session/s1/timeline/diary");
    expect(history.location.search).toBe("?diaryEntry=e1");
  });

  it("leads with “Zeigen” after a change of a scan page to that scan page in the task “Tagebuch”", async () => {
    const { sourceId, scanPageIndex } = DIARY_VIEW_WITH_DIARY_ENTRY_WITHOUT_SCAN.scanPages[1]!;
    const { host, history } = await openShell("/session/s1/material", {
      getHistoryState: async () => createState("Scanseite gedreht"),
      undo: async () =>
        createHistoryResult("Scanseite gedreht", {
          sessionView: { ...DIARY_VIEW_WITH_DIARY_ENTRY_WITHOUT_SCAN, session: sessionView.session },
          historyTarget: { kind: "scanPage", sourceId, scanPageIndex },
        }),
    });
    await click(getButton(host, "Rückgängig"));
    await click(getToastButton("Zeigen"));
    expect(history.location.pathname).toBe("/session/s1/timeline/diary");
    expect(history.location.search).toBe(`?scan=${sourceId}&scanPageIndex=${scanPageIndex}`);
  });

  it("offers no “Zeigen” when the jump target is in another session", async () => {
    const { host } = await openShell("/session/s1/material", {
      getHistoryState: async () => createState("Notiz gelöscht"),
      undo: async () =>
        createHistoryResult("Notiz gelöscht", { sessionView, historyTarget: { kind: "note", sourceId: "elsewhere" } }),
    });
    await click(getButton(host, "Rückgängig"));
    expect(getToasts()).toEqual(["Rückgängig gemacht: Notiz gelöschtWiederholen"]);
  });

  it("leaves Ctrl+Z to a text field, where it takes back typing", async () => {
    const undo = vi.fn(async () => createHistoryResult("Quelle entfernt"));
    const { host } = await openShell("/overview", {
      getHistoryState: async () => createState("Quelle entfernt"),
      undo,
    });
    const field = host.appendChild(document.createElement("input"));
    field.focus();
    await act(async () => {
      field.dispatchEvent(new KeyboardEvent("keydown", { key: "z", code: "KeyZ", ctrlKey: true, bubbles: true }));
    });
    expect(undo).not.toHaveBeenCalled();
  });

  it("says why when a step cannot be undone right now", async () => {
    const { host } = await openShell("/overview", {
      getHistoryState: async () => createState("Quelle entfernt"),
      undo: () => Promise.reject(new Error("kaputt")),
    });
    await click(getButton(host, "Rückgängig"));
    expect(getToasts()).toHaveLength(1);
    expect(getToasts()[0]).not.toContain("Wiederholen");
  });
});

describe("message after a step that replaces asking beforehand", () => {
  beforeEach(() => setLocale("de"));
  afterEach(closeApps);

  /**
   * Opens the app and then makes a change (here: opening the same project again), after which the history is `after`.
   */
  async function change(
    after: ReturnType<typeof createState>,
    undo = vi.fn(async () => createHistoryResult(after.undo)),
  ) {
    let now = createState(null, null, 1);
    const { host } = await openShell("/overview", {
      getHistoryState: async () => now,
      openProject: async () => project,
      undo,
    });
    now = after;
    await click(
      [...host.querySelectorAll('[role="menuitem"]')].find((menuItem) =>
        menuItem.textContent.startsWith("Projekt öffnen…"),
      ),
    );
    return { host, undo };
  }

  it("appears with “Rückgängig” after such a step", async () => {
    const { undo } = await change(createState("Quelle entfernt: A-01", null, 2));
    expect(getToasts()).toEqual(["Quelle entfernt: A-01Rückgängig"]);
    await click(getToastButton("Rückgängig"));
    expect(undo).toHaveBeenCalled();
  });

  it("does not appear after a step that never asked", async () => {
    await change(createState("Einsatzdaten geändert", null, 2));
    expect(getToasts()).toEqual([]);
  });

  it("goes when the next step is done, because its “Rückgängig” would take that one back", async () => {
    // Given: a message about a step
    let now = createState(null, null, 1);
    const { host } = await openShell("/overview", {
      getHistoryState: async () => now,
      openProject: async () => project,
    });
    const makeStep = async (after: typeof now) => {
      now = after;
      await click(
        [...host.querySelectorAll('[role="menuitem"]')].find((menuItem) =>
          menuItem.textContent.startsWith("Projekt öffnen…"),
        ),
      );
    };
    await makeStep(createState("Quelle entfernt: A-01", null, 2));
    expect(getToasts()).toEqual(["Quelle entfernt: A-01Rückgängig"]);
    // When: a step without a message of its own follows, Then
    await makeStep(createState("Einsatzdaten geändert", null, 3));
    expect(getToasts()).toEqual([]);
    // When: another such step, and then the history is emptied, Then
    await makeStep(createState("Notiz gelöscht", null, 4));
    expect(getToasts()).toEqual(["Notiz gelöschtRückgängig"]);
    await makeStep(createState(null, null, 4));
    expect(getToasts()).toEqual([]);
  });

  it("gives way to the message about undo, so that only the newest step can be taken back or repeated", async () => {
    const { host } = await change(createState("Quelle entfernt: A-01", null, 2));
    await click(getButton(host, "Rückgängig"));
    expect(getToasts()).toEqual(["Rückgängig gemacht: Quelle entfernt: A-01Wiederholen"]);
  });

  it("does not appear when the history only changed without a new step", async () => {
    await change(createState("Quelle entfernt", null, 1));
    expect(getToasts()).toEqual([]);
  });
});

describe("history without React", () => {
  it.each`
    label                      | expected | scenario
    ${"Quelle entfernt"}       | ${true}  | ${"a step that used to ask"}
    ${"Lage bestätigt: F-003"} | ${true}  | ${"with an addition after the colon"}
    ${"Einsatzdaten geändert"} | ${false} | ${"an ordinary step"}
  `("“$label” announces itself: $expected ($scenario)", ({ label, expected }) => {
    expect(showsUndoMessage(label)).toBe(expected);
  });

  it.each`
    kind                | room
    ${"transcriptLine"} | ${"transcription"}
    ${"note"}           | ${"transcription"}
    ${"source"}         | ${"material"}
  `("shows a change of kind “$kind” in the room “$room”", ({ kind, room }) => {
    expect(findShownPlace({ kind, sourceId: "a1" }, sessionView)).toEqual({ room, search: { source: "a1" } });
  });

  it.each`
    scenario            | diaryEntry                  | sourceId
    ${"on a scan"}      | ${DIARY_ENTRY_ON_IMAGE}     | ${DIARY_ENTRY_ON_IMAGE.frames[0]!.sourceId}
    ${"without a scan"} | ${DIARY_ENTRY_WITHOUT_SCAN} | ${null}
  `(
    "shows a changed diary entry $scenario in the task “Tagebuch” of the time axis, named as the search names it",
    ({ diaryEntry, sourceId }: { diaryEntry: DiaryEntryView; sourceId: string | null }) => {
      const diaryEntryId = diaryEntry.id;
      expect(
        findShownPlace({ kind: "diaryEntry", diaryEntryId, sourceId }, DIARY_VIEW_WITH_DIARY_ENTRY_WITHOUT_SCAN),
      ).toEqual({
        room: "timeline",
        task: "diary",
        search: { diaryEntry: diaryEntryId },
      });
    },
  );

  it("shows a changed scan page in the task “Tagebuch” at that scan page, and none that is no longer there", () => {
    const scanPage = DIARY_VIEW_WITH_DIARY_ENTRY_WITHOUT_SCAN.scanPages[1]!;
    const { sourceId, scanPageIndex } = scanPage;
    expect(
      findShownPlace({ kind: "scanPage", sourceId, scanPageIndex }, DIARY_VIEW_WITH_DIARY_ENTRY_WITHOUT_SCAN),
    ).toEqual({
      room: "timeline",
      task: "diary",
      search: { scan: sourceId, scanPageIndex },
    });
    expect(
      findShownPlace({ kind: "scanPage", sourceId, scanPageIndex: 99 }, DIARY_VIEW_WITH_DIARY_ENTRY_WITHOUT_SCAN),
    ).toBeNull();
  });

  it("shows a changed decision at its point in the task “Zu entscheiden”, and none for a file no longer there", () => {
    expect(findShownPlace({ kind: "decision", sourceId: "a1" }, sessionView)).toEqual({
      room: "timeline",
      task: "decisions",
      search: { source: "a1" },
    });
    expect(findShownPlace({ kind: "decision", sourceId: "b7" }, sessionView)).toBeNull();
  });

  it("shows no diary entry that the step took away", () => {
    expect(
      findShownPlace(
        { kind: "diaryEntry", diaryEntryId: "gone", sourceId: null },
        DIARY_VIEW_WITH_DIARY_ENTRY_WITHOUT_SCAN,
      ),
    ).toBeNull();
  });

  it("gives no place without a target, without an open session or for a source elsewhere", () => {
    expect(findShownPlace(null, sessionView)).toBeNull();
    expect(findShownPlace({ kind: "source", sourceId: "a1" }, null)).toBeNull();
    expect(findShownPlace({ kind: "source", sourceId: "b7" }, sessionView)).toBeNull();
  });
});

function createState(undo: string | null, redo: string | null = null, serial = 1) {
  return { undo, redo, serial };
}
function createHistoryResult(label: string | null, more: Partial<HistoryResult> = {}): HistoryResult {
  return {
    label,
    project,
    sessionView: null,
    historyTarget: null,
    ...more,
  };
}
function getButton(host: Element, name: string) {
  return host.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!;
}
function getToastButton(name: string) {
  return [...document.querySelectorAll<HTMLElement>("[data-toast] button")].find(
    (button) => button.textContent === name,
  );
}
function openShell(at: string, calls: Partial<Platform>) {
  return openApp(at, project, calls);
}
