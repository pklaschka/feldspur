// @vitest-environment happy-dom
/**
 * Room “Zeitachse”, the task “Zu entscheiden” (`apps/desktop/src/renderer/rooms/timeline/tasks/decisions`): the list of
 * decision points with its filters, the sidebar of a contradiction in its states, deciding with mouse and keys, and the
 * hint on the keys that shows once.
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { SessionView } from "../../../../src/shared/api/index.ts";
import { PROJECT, SESSION_ID } from "../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import {
  VIEW_DECIDED,
  VIEW_NOTHING_TO_DECIDE,
  VIEW_STALE,
  VIEW_TO_DECIDE,
  VIEW_WITH_GROUP,
} from "../../../../src/renderer/gallery/timeline/timeline-decisions-fixture.ts";
import type { Platform } from "../../../../src/renderer/platform/platform.ts";
import { getDecisionPoints } from "../../../../src/renderer/rooms/timeline/model/decisions/decisionPoints.ts";
import { playback } from "../../../../src/renderer/platform/playback.ts";
import { resetOneTimeHints } from "../../../../src/renderer/platform/index.ts";
import { resetRoomStores } from "../../../../src/renderer/platform/roomStore.ts";
import { click, closeApps, fire, openApp, press, settle, type } from "../../shell/shell-app.tsx";
import { standInForPlayersAndWebAudio } from "../../../stand-in-players.ts";

const TASK = `/session/${SESSION_ID}/timeline/decisions`;

describe("task “Zu entscheiden”", () => {
  beforeEach(() => {
    standInForPlayersAndWebAudio();
    localStorage.clear();
    resetOneTimeHints();
  });
  afterEach(() => {
    closeApps();
    resetRoomStores();
    playback.reset();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("lists the decision points with their marks and counts them on the tab and the filters", async () => {
    // When
    await openDecisionsTask("", VIEW_TO_DECIDE);

    // Then
    expect(getRows().map((row) => row.getAttribute("data-decision-point-id"))).toEqual(["v3", "f14", "camera"]);
    expect(getRow("v3").textContent).toContain("7:28 Min.");
    expect(getRow("v3").textContent).toContain("V-03 Metadaten und Dateiname nennen verschiedene Uhrzeiten");
    expect(getRow("f14").textContent).toContain("F-014 IMG_0234.jpg hat keine lesbare Uhrzeit");
    expect(getRow("camera").textContent).toContain("8 Fotos liegen unsicher, bis die Uhr von Fotos Gehege");
    expect(getList().textContent).toContain("Alle 2");
    expect(getList().textContent).toContain("Widerspruch 1");
    expect(getList().textContent).toContain("ohne Uhrzeit 1");
    expect(getList().textContent).toContain("Entschieden 3");
    const tab = [...getRoom().querySelectorAll('nav[aria-label="Aufgabe"] a')].find((link) =>
      link.textContent.startsWith("Zu entscheiden"),
    )!;
    expect(tab.textContent).toBe("Zu entscheiden2");
    expect(getInspector()).toBeNull();
  });

  it("shows only what a filter names and keeps the filter in the address", async () => {
    // Given
    const { history } = await openDecisionsTask("", VIEW_TO_DECIDE);

    // When
    await click(
      getChips()
        .find((chip) => chip.textContent.startsWith("Entschieden"))
        ?.querySelector("input"),
    );

    // Then
    expect(history.location.search).toContain("filter=decided");
    expect(getRows().map((row) => row.getAttribute("data-decision-point-id"))).toEqual(["f3", "f2", "f1"]);
    expect(getRow("f1").textContent).toContain("Lage von dir bestätigt");
    expect(getRow("f1").textContent).toContain("Begründung: „Am Schatten geprüft.“");
  });

  it("says so when nothing is left to decide", async () => {
    // When
    await openDecisionsTask("", VIEW_NOTHING_TO_DECIDE);

    // Then
    expect(getRows()).toEqual([]);
    expect(getList().textContent).toContain("Nichts mehr zu entscheiden.");
    expect(getButton(getRoom(), "Nächster Punkt")!.disabled).toBe(true);
  });

  it("opens a contradiction in the sidebar: both times, their distance, the probable cause and the choices", async () => {
    // Given
    const { history } = await openDecisionsTask("", VIEW_TO_DECIDE);

    // When
    await click(getButton(getRow("v3"), "Entscheiden"));

    // Then
    expect(history.location.search).toContain("source=v3");
    const inspector = getInspector()!;
    expect(inspector.querySelector("h2")!.textContent).toBe("Zwei Zeitbelege nennen verschiedene Uhrzeiten.");
    expect([...inspector.querySelectorAll("ul:first-of-type li")].map((mark) => mark.textContent)).toEqual([
      "Dateiname 10:24:12",
      "Metadaten 10:31:40",
    ]);
    expect(inspector.textContent).toContain("Abstand 7:28 Min. · das Video ist 7:28 Min. lang");
    expect(inspector.textContent).toContain(
      "Wahrscheinliche Ursache: Die Metadaten nennen das Ende der Aufnahme. 10:24:12 plus 7:28 Länge ergibt genau 10:31:40.",
    );
    expect(inspector.textContent).toContain("Gilt für 1 Video in diesem Einsatz");
    expect([...inspector.querySelectorAll("fieldset label")].map((label) => label.textContent)).toEqual([
      "Dateiname: Beginn 10:24:12dann bleibt V-03, wo es jetzt liegt",
      "Metadaten: Beginn 10:31:40dann rückt V-03 um 7:28 Min. nach hinten",
      "Keine der beidenUhrzeit von Hand eintragen oder Ansage markieren",
    ]);
    expect(
      inspector.querySelector<HTMLInputElement>("fieldset input:checked")!.closest("label")!.textContent,
    ).toContain("Dateiname");
    expect(getRow("v3").textContent).toContain("gerade geöffnet");
  });

  it("plays the axis from where the file of a contradiction lies with “Anhören”", async () => {
    // Given: the contradiction of a video is open
    await openDecisionsTask("?source=v3", VIEW_TO_DECIDE);
    const video = VIEW_TO_DECIDE.sources.find((source) => source.id === "v3")!;

    // When
    await click(getButton(getInspector()!, "Anhören"));

    // Then: the playhead runs from the file's start
    const startPlainDateTimeMs = video.startPlainDateTimeMs!;
    expect(playback.get().positionPlainDateTimeMs).toBeGreaterThanOrEqual(startPlainDateTimeMs);
    expect(playback.get().positionPlainDateTimeMs).toBeLessThan(startPlainDateTimeMs + 1000);
    expect(playback.get().playing).toBe(true);
  });

  it("Esc leaves the reason with its text for the sidebar, and only the next press closes it", async () => {
    // Given
    await openDecisionsTask("?source=v3", VIEW_TO_DECIDE);
    const reasonField = getInspector()!.querySelector("textarea")!;
    await type(reasonField, "Die Kamera stempelt am Ende.");

    // When
    await fire(
      reasonField,
      new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true }),
    );

    // Then
    expect(document.activeElement).toBe(getInspector());
    expect(getInspector()!.querySelector("textarea")!.value).toBe("Die Kamera stempelt am Ende.");

    // When, then
    await fire(
      getInspector()!,
      new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true }),
    );
    expect(getInspector()).toBeNull();
  });

  it("stores the decision with its reason and moves on to the next open decision point", async () => {
    // Given
    const decidePlacement = vi.fn(async () => VIEW_DECIDED);
    const { history } = await openDecisionsTask("?source=v3", VIEW_TO_DECIDE, { decidePlacement });
    const inspector = getInspector()!;
    await click(inspector.querySelectorAll("fieldset input")[1]);
    await type(inspector.querySelector("textarea")!, " Die Kamera stempelt am Ende. ");

    // When
    await click(getButton(inspector, "Entscheidung festhalten"));

    // Then
    expect(decidePlacement).toHaveBeenCalledWith({
      sourceId: "v3",
      evidenceId: "ev-v3-metadata",
      expectedStartPlainDateTimeMs: VIEW_TO_DECIDE.sources.find((source) => source.id === "v3")!.startPlainDateTimeMs,
      reason: "Die Kamera stempelt am Ende.",
    });
    expect(history.location.search).toContain("source=f14");
    expect(getInspector()).toBeNull();
    expect(getRows().map((row) => row.getAttribute("data-decision-point-id"))).toEqual(["f14", "camera"]);
    expect(document.activeElement?.closest("li")).toBe(getRow("f14"));
  });

  it("says so and puts the focus on the list when the last decision point is decided", async () => {
    // Given
    const decidePlacement = vi.fn(async () => VIEW_NOTHING_TO_DECIDE);
    const { history } = await openDecisionsTask("?source=v3", VIEW_TO_DECIDE, { decidePlacement });

    // When
    await click(getButton(getInspector()!, "Entscheidung festhalten"));

    // Then
    expect(history.location.search).not.toContain("source=");
    expect(getInspector()).toBeNull();
    expect(getList().textContent).toContain("Nichts mehr zu entscheiden.");
    expect(document.activeElement).toBe(getList());
  });

  it("keeps the decision point open and says what went wrong when the decision cannot be stored", async () => {
    // Given
    const decidePlacement = vi.fn(async () => Promise.reject(new Error("kaputt")));
    const { history } = await openDecisionsTask("?source=v3", VIEW_TO_DECIDE, { decidePlacement });

    // When
    await click(getButton(getInspector()!, "Entscheidung festhalten"));

    // Then
    expect(history.location.search).toContain("source=v3");
    expect(getInspector()!.querySelector('[role="alert"]')).not.toBeNull();
  });

  it("stores the decision with Mod+Enter, also from the reason field", async () => {
    // Given
    const decidePlacement = vi.fn(async () => VIEW_DECIDED);
    await openDecisionsTask("?source=v3", VIEW_TO_DECIDE, { decidePlacement });
    await act(async () => getInspector()!.querySelector("textarea")!.focus());

    // When
    await press({ key: "Enter", code: "Enter", ctrlKey: true });

    // Then
    expect(decidePlacement).toHaveBeenCalledWith(expect.objectContaining({ evidenceId: "ev-v3-filename", reason: "" }));
  });

  it("stores once while Mod+Enter is held down, so the next decision point is not settled as well, and again after letting go", async () => {
    // Given: the group is open; after its decision the contradiction of V-03 comes next
    const decideMany = vi.fn(async () => VIEW_WITH_GROUP);
    const decidePlacement = vi.fn(async () => VIEW_WITH_GROUP);
    const { history } = await openDecisionsTask("?source=g1", VIEW_WITH_GROUP, { decideMany, decidePlacement });

    // When: the key is held down, the keyboard repeats it
    await press({ key: "Enter", code: "Enter", ctrlKey: true });
    expect(history.location.search).toContain("source=v3");
    await press({ key: "Enter", code: "Enter", ctrlKey: true, repeat: true });
    await press({ key: "Enter", code: "Enter", ctrlKey: true, repeat: true });

    // Then: only the group is decided
    expect(decideMany).toHaveBeenCalledTimes(1);
    expect(decidePlacement).not.toHaveBeenCalled();

    // When: let go and pressed again
    await release({ key: "Enter", code: "Enter", ctrlKey: true });
    await release({ key: "Control", code: "ControlLeft" });
    await press({ key: "Enter", code: "Enter", ctrlKey: true });

    // Then
    expect(decidePlacement).toHaveBeenCalledTimes(1);
  });

  it("steps through the open decision points with N and back with Shift+N, all the way round", async () => {
    // Given
    const { history } = await openDecisionsTask("", VIEW_TO_DECIDE);

    // When
    await press({ key: "n", code: "KeyN" });

    // Then: the contradiction comes first, its sidebar takes the focus
    expect(history.location.search).toContain("source=v3");
    expect(document.activeElement).toBe(getInspector());

    // When
    await press({ key: "n", code: "KeyN" });

    // Then: a file without a time has no sidebar of its own, the focus goes to its row
    expect(history.location.search).toContain("source=f14");
    expect(document.activeElement?.closest("li")).toBe(getRow("f14"));

    // When: round to the first again, and back
    await press({ key: "n", code: "KeyN" });
    expect(history.location.search).toContain("source=v3");
    await press({ key: "N", code: "KeyN", shiftKey: true });

    // Then
    expect(history.location.search).toContain("source=f14");
  });

  it("offers “Uhrzeit eintragen” when none of the pieces of evidence applies", async () => {
    // Given
    await openDecisionsTask("?source=v3", VIEW_TO_DECIDE);
    const inspector = getInspector()!;

    // When
    await click(inspector.querySelector("fieldset label:last-of-type input"));
    await click(getButton(inspector, "Uhrzeit eintragen"));

    // Then
    expect(document.querySelector("dialog[open]")!.textContent).toContain("Uhrzeit für V-03 eintragen");
  });

  it("sets the probable cause right for the whole device", async () => {
    // Given
    const setDeviceStampMeaning = vi.fn(async () => VIEW_NOTHING_TO_DECIDE);
    await openDecisionsTask("?source=v3", VIEW_TO_DECIDE, { setDeviceStampMeaning });

    // When
    await click(getButton(getInspector()!, "Bei Handy Testperson A immer als Ende lesen"));

    // Then
    expect(setDeviceStampMeaning).toHaveBeenCalledWith("phone", "end");
    expect(getInspector()).toBeNull();
  });

  it("shows a decision with its reason and takes it back", async () => {
    // Given
    const removeEvidence = vi.fn(async () => VIEW_TO_DECIDE);
    await openDecisionsTask("?filter=decided&source=v3", VIEW_DECIDED, { removeEvidence });
    const inspector = getInspector()!;
    expect(inspector.querySelector("h2")!.textContent).toBe("Dateiname gilt: Beginn 10:24:12.");
    expect(inspector.textContent).toContain("Begründung: „Pixel schreibt das Aufnahmeende in die Metadaten.“");
    expect(inspector.querySelector("fieldset")).toBeNull();

    // When
    await click(getButton(inspector, "Entscheidung zurücknehmen"));

    // Then: the decision point is open again, in the same sidebar
    expect(removeEvidence).toHaveBeenCalledWith("checked-v3");
    expect(getInspector()!.querySelector("h2")!.textContent).toBe("Zwei Zeitbelege nennen verschiedene Uhrzeiten.");
    expect(document.activeElement).toBe(getInspector());
  });

  it("takes a decision back from its row and keeps the focus in the list", async () => {
    // Given
    const removeEvidence = vi.fn(async () => VIEW_TO_DECIDE);
    await openDecisionsTask("?filter=decided", VIEW_DECIDED, { removeEvidence });

    // When
    await click(getButton(getRow("v3"), "Zurücknehmen"));

    // Then
    expect(removeEvidence).toHaveBeenCalledWith("checked-v3");
    expect(document.activeElement).toBe(getList());
  });

  it("says what changed since a decision that needs a second look, and starts from that decision", async () => {
    // When
    await openDecisionsTask("?source=v3", VIEW_STALE);

    // Then
    const inspector = getInspector()!;
    expect(inspector.textContent).toContain("Neu prüfen");
    expect(inspector.textContent).toContain("hat sich etwas geändert:");
    expect(inspector.textContent).toContain("Neu: Angesagte Uhrzeit nennt Beginn 10:25:47.");
    expect(inspector.querySelector("textarea")!.value).toBe("Pixel schreibt das Aufnahmeende in die Metadaten.");
    expect(
      inspector.querySelector<HTMLInputElement>("fieldset input:checked")!.closest("label")!.textContent,
    ).toContain("Dateiname");
    expect(getRow("v3").textContent).toContain("Seit deiner Entscheidung hat sich ein Zeitbeleg geändert");
  });

  it("decides a group of similar contradictions for all its files at once", async () => {
    // Given
    const decideMany = vi.fn(async () => VIEW_TO_DECIDE);
    await openDecisionsTask("", VIEW_WITH_GROUP, { decideMany });
    expect(getRow("g1").textContent).toContain("40 Videos von Handy Testperson A");

    // When
    await click(getButton(getRow("g1"), "Für alle 40 entscheiden"));
    const inspector = getInspector()!;
    expect(inspector.textContent).toContain("Dasselbe bei 39 Videos mehr von Handy Testperson A.");
    await click(getButton(inspector, "Entscheidung festhalten"));

    // Then
    expect(decideMany).toHaveBeenCalledWith({
      sourceIds: VIEW_WITH_GROUP.conflictGroups[0]!.sourceIds,
      evidenceKind: "filename",
      reason: "",
    });
  });

  it("falls back to the file's sidebar when its decision point vanishes while it is open, as after undo in the header", async () => {
    // Given: the contradiction of V-03 is open; undoing the last step settles it
    const undo = vi.fn(async () => ({
      label: "Beleg geändert",
      project: PROJECT,
      sessionView: VIEW_NOTHING_TO_DECIDE,
      historyTarget: null,
    }));
    const { history } = await openDecisionsTask("?source=v3", VIEW_TO_DECIDE, {
      getHistoryState: async () => ({ undo: "Beleg geändert", redo: null, serial: 1 }),
      undo,
    });
    expect(getInspector()).not.toBeNull();

    // When
    await press({ key: "z", code: "KeyZ", ctrlKey: true });

    // Then: the file stays selected and shows its usual sidebar; the list says nothing is left
    expect(undo).toHaveBeenCalledWith(SESSION_ID);
    expect(getInspector()).toBeNull();
    expect(getRoom().querySelector('aside[aria-label="Ausgewählte Datei"]')!.textContent).toContain("V-03");
    expect(history.location.search).toContain("source=v3");
    expect(getRows()).toEqual([]);
  });

  it("settles a file without a time in its row: enter a time or keep it as context", async () => {
    // Given
    const setContext = vi.fn(async () => VIEW_NOTHING_TO_DECIDE);
    await openDecisionsTask("", VIEW_TO_DECIDE, { setContext });

    // When
    await click(getButton(getRow("f14"), "Uhrzeit eintragen"));

    // Then
    expect(document.querySelector("dialog[open]")!.textContent).toContain("Uhrzeit für F-014 eintragen");

    // When
    await click(getButton(document.querySelector("dialog[open]")!, "Abbrechen"));
    await click(getButton(getRow("f14"), "Als Kontext führen"));

    // Then
    expect(setContext).toHaveBeenCalledWith("source:f14", true);
  });

  it("leads from what waits for a clock to “Uhren”", async () => {
    // Given
    const { history } = await openDecisionsTask("", VIEW_TO_DECIDE);

    // When
    await click(getButton(getRow("camera"), "Zu den Uhren"));

    // Then
    expect(history.location.pathname).toBe(`/session/${SESSION_ID}/timeline/clocks`);
  });

  it("confirms uncertain places one after another with Mod+Enter and “Lage passt”, each moving on (L-01)", async () => {
    // Given: the camera's clock is synced, so its photos are uncertain places of their own
    const withSyncedCamera = (sessionView: SessionView): SessionView => ({
      ...sessionView,
      devices: sessionView.devices.map((device) => (device.id === "camera" ? { ...device, offsetMs: 0 } : device)),
    });
    const uncertainPlacementSourceIds = getUncertainPlacementSourceIds(withSyncedCamera(VIEW_TO_DECIDE));
    expect(uncertainPlacementSourceIds.length).toBeGreaterThan(2);
    const [firstId, secondId, thirdId] = uncertainPlacementSourceIds as [string, string, string];
    const withConfirmed = (...sourceIds: string[]) =>
      withSyncedCamera({
        ...VIEW_TO_DECIDE,
        sources: VIEW_TO_DECIDE.sources.map((source) =>
          sourceIds.includes(source.id) ? { ...source, placementStatus: "ok" } : source,
        ),
      });
    const confirmPlacement = vi
      .fn()
      .mockResolvedValueOnce(withConfirmed(firstId))
      .mockResolvedValueOnce(withConfirmed(firstId, secondId));
    const { history } = await openDecisionsTask(`?source=${firstId}`, withSyncedCamera(VIEW_TO_DECIDE), {
      confirmPlacement,
    });

    // When
    await press({ key: "Enter", code: "Enter", ctrlKey: true });

    // Then: the place is confirmed as it lies, and the next uncertain place is open
    const firstStart = VIEW_TO_DECIDE.sources.find((source) => source.id === firstId)!.startPlainDateTimeMs;
    expect(confirmPlacement).toHaveBeenLastCalledWith(firstId, firstStart);
    expect(history.location.search).toContain(`source=${secondId}`);

    // When: the next one is confirmed with the mouse, in its row
    await click(getButton(getRow(secondId), "Lage passt"));

    // Then
    expect(confirmPlacement).toHaveBeenCalledTimes(2);
    expect(history.location.search).toContain(`source=${thirdId}`);
  });

  it("takes a device's clock as right from the row of what waits for it, which settles its files (L-06)", async () => {
    // Given
    const setDeviceOffset = vi.fn(async () => VIEW_NOTHING_TO_DECIDE);
    await openDecisionsTask("", VIEW_TO_DECIDE, { setDeviceOffset });

    // When
    await click(getButton(getRow("camera"), "Uhr von"));

    // Then
    expect(setDeviceOffset).toHaveBeenCalledWith("camera", 0);
    expect(getList().querySelector('li[data-decision-point-id="camera"]')).toBeNull();
  });

  it("shows the hint on the keys once, after three decisions with the mouse, and never again after “Verstanden”", async () => {
    // Given
    const decidePlacement = vi.fn(async () => VIEW_TO_DECIDE);
    await openDecisionsTask("?source=v3", VIEW_TO_DECIDE, { decidePlacement });
    const hint = () => getList().querySelector('[role="status"]')!;

    // When: two decisions with the mouse
    await clickWithMouse(getButton(getInspector()!, "Entscheidung festhalten"));
    await click(getButton(getRow("v3"), "Entscheiden"));
    await clickWithMouse(getButton(getInspector()!, "Entscheidung festhalten"));
    await click(getButton(getRow("v3"), "Entscheiden"));

    // Then
    expect(hint().textContent).toBe("");

    // When: the third
    await clickWithMouse(getButton(getInspector()!, "Entscheidung festhalten"));

    // Then
    expect(hint().textContent).toContain("Schneller geht es mit der Tastatur");

    // When
    await click(getButton(hint(), "Verstanden"));

    // Then
    expect(hint().textContent).toBe("");
    expect(JSON.parse(localStorage.getItem("feldspur.hint.decisions-keys")!)).toEqual({
      occasionCount: 3,
      isDismissed: true,
    });
  });
});

function getRows() {
  return [...getList().querySelectorAll("li[data-decision-point-id]")];
}

function getList() {
  return getRoom().querySelector('section[aria-label="Punkte zu entscheiden"]')!;
}

function getRoom() {
  return document.querySelector("main")!;
}

function getRow(decisionPointId: string) {
  return getList().querySelector(`li[data-decision-point-id="${decisionPointId}"]`)!;
}
function getInspector() {
  return getRoom().querySelector('aside[aria-label="Geöffneter Punkt"]');
}
function getButton(within: Element, text: string) {
  return [...within.querySelectorAll("button")].find((button) => button.textContent.startsWith(text));
}
function getChips() {
  return [...getList().querySelectorAll('[role="radiogroup"] label, fieldset label')];
}
function getUncertainPlacementSourceIds(sessionView: SessionView) {
  return getDecisionPoints(sessionView)
    .filter((decisionPoint) => decisionPoint.kind === "uncertain")
    .map((decisionPoint) => decisionPoint.id);
}
function openDecisionsTask(search: string, sessionView: SessionView, calls: Partial<Platform> = {}) {
  return openApp(`${TASK}${search}`, PROJECT, { getSession: async () => sessionView, ...calls });
}

/** Lets a key go, as the browser reports it. */
async function release(init: KeyboardEventInit): Promise<void> {
  await act(async () => {
    document.dispatchEvent(new KeyboardEvent("keyup", { bubbles: true, ...init }));
    await settle();
  });
}

/** A mouse click as the browser reports it: `detail` counts the clicks, a key press on a button gives 0. */
async function clickWithMouse(element: Element | null | undefined): Promise<void> {
  await act(async () => {
    element!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }));
    await settle();
    await settle();
  });
}
