// @vitest-environment happy-dom
/**
 * The details of a file in the room “Material” (`apps/desktop/src/renderer/rooms/material/fileDialogs/FileDetails.tsx`): the ways
 * to them, what they say of a file with and without a time, a day or relatives, and what can be done from there.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { SessionView, SourceView } from "../../../../src/shared/api/index.ts";
import { NOTIFYING_STEP } from "../../../../src/shared/steps.ts";
import {
  PROJECT,
  SESSION_ID,
  SESSION_VIEW,
  VIEW_WITH_PHOTO_STACK,
} from "../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { getSessionPlainDateTimeMs } from "../../../../src/renderer/gallery/fixtures/material-fixture.ts";
import {
  VIEW_WITH_ENTERED_TIMES,
  VIEW_WITH_EVIDENCE,
} from "../../../../src/renderer/gallery/timeline/timeline-inspector.tsx";
import { toMilliseconds } from "@feldspur/core/time";
import { setLocale } from "../../../../src/renderer/i18n/index.ts";
import { resetRoomStores } from "../../../../src/renderer/platform/index.ts";
import { material } from "../../../../src/renderer/rooms/material/store.ts";
import {
  click,
  closeApps,
  getShowInFolderName,
  getToasts,
  openApp,
  press,
  settleAfter,
} from "../../shell/shell-app.tsx";
import { getFileFormatName } from "../../../../src/renderer/model/fileName.ts";

const ROOM = `/session/${SESSION_ID}/material`;

beforeEach(() => setLocale("de"));
afterEach(() => {
  closeApps();
  resetRoomStores();
});

describe("the ways to the details of a file", () => {
  it("opens them with a click on the short label, which does not choose the file", async () => {
    await openRoom();
    await openDetails("v2");
    expect(getOpenDialog().querySelector("h1")!.textContent).toBe("Details zu V-02");
    expect(material.get().chosenIds).toEqual([]);
  });

  it("opens them from the file's menu", async () => {
    await openRoom();
    await click(getFileRow("v2").querySelector('button[aria-haspopup="menu"]'));
    await click(
      [...getFileRow("v2").querySelectorAll('[role="menuitem"]')].find((entry) => entry.textContent === "Details…"),
    );
    expect(getOpenDialog().querySelector("h1")!.textContent).toBe("Details zu V-02");
  });

  it("keep the key F from the room: the chosen file is not in the lightbox over them", async () => {
    // Given: a chosen video, which F would open in the lightbox, and its details
    await openRoom();
    await click(getFileRow("v2").querySelector("td:nth-of-type(3)"));
    await openDetails("v2");
    // When
    await press({ key: "f", code: "KeyF" });
    // Then
    expect([...document.querySelectorAll("dialog[open] h1")].map((heading) => heading.textContent)).toEqual([
      "Details zu V-02",
    ]);
    // When: they are closed, then F applies
    await settleAfter(() => document.querySelector<HTMLDialogElement>("dialog[open]")!.close());
    await press({ key: "f", code: "KeyF" });
    expect(getOpenDialog().querySelector("h1")!.textContent).toContain("C0002.MP4");
  });

  it("still chooses the file with a click elsewhere in its row", async () => {
    await openRoom();
    await click(getFileRow("v2").querySelector("td:nth-of-type(3)"));
    expect(material.get().chosenIds).toEqual(["v2"]);
    expect(document.querySelector("dialog[open]")).toBeNull();
  });
});

describe("what the details of a file say", () => {
  it("names the file, its day and time, what they rest on, and the original", async () => {
    await openRoom({ getSession: async () => VIEW_WITH_EVIDENCE });
    await openDetails("v2");
    const facts = getFacts();
    expect(facts).toMatchObject({
      Name: "C0002.MP4",
      Art: "Video, MP4",
      Gerät: "Kamera Stativ, geführt von TB",
      Länge: "19:04 Min.",
      Auflösung: "3840 × 2160 Pixel",
      Datum: "14.09.2026",
      Zustand: "unverändert",
      Ort: `/Volumes/Feld/2026-09-14/C0002.MP4${getShowInFolderName()}`,
      Größe: "48 MB",
    });
    expect(facts.Uhrzeit).toContain("10:33:12 – 10:52:16");
    expect(facts.Uhrzeit).toContain("Die Uhrzeit steht in den Metadaten der Datei.");
    expect(facts.Zeitbelege).toContain("Gerät sagt 10:35:59, es geht 2:47 vor");
  });

  it("names both days of a recording that goes past midnight", async () => {
    await openRoom(
      withSource("v2", {
        startPlainDateTimeMs: getSessionPlainDateTimeMs(23, 50),
        endPlainDateTimeMs: getSessionPlainDateTimeMs(23, 50) + toMilliseconds({ minutes: 20 }),
      }),
    );
    await openDetails("v2");
    expect(getFacts().Datum).toBe("14.09.2026 – 15.09.2026");
  });

  it("says that a file has no time, and hands over to “Uhrzeit eintragen…”", async () => {
    await openRoom();
    await openDetails("f14");
    expect(getFacts().Datum).toBe("Noch unbekannt.");
    expect(getFacts().Uhrzeit).toContain("Noch ohne Uhrzeit.");
    // When
    await click(
      [...getOpenDialog().querySelectorAll("button")].find((button) => button.textContent === "Uhrzeit eintragen…"),
    );
    // Then: the dialog for the time takes the place of the details
    const openDialogs = [...document.querySelectorAll("dialog[open]")];
    expect(openDialogs.map((dialog) => dialog.querySelector("h1")!.textContent)).toEqual([
      "Uhrzeit für F-014 eintragen",
    ]);
  });

  it("names no day while nobody knows the session's: a time of day does not say it", async () => {
    await openRoom({
      getSession: async () => ({
        ...SESSION_VIEW,
        session: { ...SESSION_VIEW.session, isDateFollowingMaterial: true, isDateUnknown: true },
      }),
    });
    await openDetails("v2");
    expect(getFacts().Datum).toBe("Noch offen, bis eine Datei ein Datum hat oder du es in den Einsatzdaten einträgst.");
    expect(getFacts().Uhrzeit).toContain("10:33:12");
    expect(getOpenDialog().textContent).not.toContain("14.09.2026");
  });

  it("gives context the day of its session, and no time to enter for a diary page", async () => {
    await openRoom();
    await openDetails("t2");
    expect(getFacts().Datum).toBe("14.09.2026");
    expect(getFacts().Uhrzeit).toBe(
      "Kontext: Die Datei gilt für den ganzen Tag und steht ohne Uhrzeit vor der Zeitachse.",
    );
  });

  it.each`
    sourceId | linkName                      | linkedFile
    ${"v5"}  | ${"Setzt fort"}               | ${"V-04 C0003.MP4"}
    ${"v4"}  | ${"Fortgesetzt von"}          | ${"V-05 C0004.MP4"}
    ${"t1b"} | ${"Weiteres Bild zu"}         | ${"T-01 Heft_Seite_1.jpg"}
    ${"t1"}  | ${"Weitere Bilder der Seite"} | ${"T-01b Heft_Seite_1_Ausschnitt.jpg"}
    ${"f3"}  | ${"Im Stapel von"}            | ${"F-002 PXL_20260914_101212.jpg"}
    ${"f2"}  | ${"Weitere Fotos im Stapel"}  | ${"F-003 PXL_20260914_101213.jpg"}
  `("$sourceId: “$linkName” names $linkedFile", async ({ sourceId, linkName, linkedFile }) => {
    await openRoom({ getSession: async () => VIEW_WITH_PHOTO_STACK });
    if (!document.querySelector(`main #file-${sourceId}`)) await click(getUnfoldLink());
    await openDetails(sourceId);
    expect(getFacts()[linkName]).toBe(linkedFile);
  });

  it("reads the format off the last extension, and none off a name without one", () => {
    expect(getFileFormatName("Heft.Seite.1.jpg")).toBe("JPG");
    expect(getFileFormatName("Notizen")).toBeNull();
    expect(getFileFormatName(".hidden")).toBeNull();
  });
});

describe("what can be done in the details of a file", () => {
  it("switches a piece of time evidence off like the sidebar of the time axis", async () => {
    const setEvidenceEnabled = vi.fn(async (_evidenceId: string, _isEnabled: boolean) => VIEW_WITH_EVIDENCE);
    await openRoom({ getSession: async () => VIEW_WITH_EVIDENCE, setEvidenceEnabled });
    await openDetails("v2");
    await click(getOpenDialog().querySelector('input[role="switch"]'));
    expect(setEvidenceEnabled).toHaveBeenCalledExactlyOnceWith("ev-v2-metadata", false);
  });

  it("deletes a time entered by hand at once, and offers it for nothing read from the file", async () => {
    // Given: a video with two times by hand and its metadata
    const removeEvidence = vi.fn(async (_evidenceId: string) => VIEW_WITH_EVIDENCE);
    await openRoom({ getSession: async () => VIEW_WITH_ENTERED_TIMES, removeEvidence });
    await openDetails("v2");
    expect(getDeleteButtonNames()).toEqual(["Zeitbeleg 10:33:12 löschen", "Zeitbeleg 10:21:12 löschen"]);
    // When
    const deleteButton = getOpenDialog().querySelector<HTMLElement>('button[aria-label="Zeitbeleg 10:33:12 löschen"]')!;
    deleteButton.focus();
    await click(deleteButton);
    // Then: the details stay open and say what holds now, and the focus is still in the list
    expect(removeEvidence).toHaveBeenCalledExactlyOnceWith("ev-v2-manual-last");
    expect(getFacts().Uhrzeit).toContain("Die Uhrzeit steht in den Metadaten der Datei.");
    expect(document.activeElement!.querySelectorAll("li")).toHaveLength(2);
  });

  it("says that the clock is no longer synced when the deleted time had set it", async () => {
    // Given: the later of the two times by hand had set the clock of the video's device
    const setClockBasis = (sessionView: SessionView, offsetBasis: "manual" | "unknown"): SessionView => ({
      ...sessionView,
      devices: sessionView.devices.map((device) => (device.id === "tripod" ? { ...device, offsetBasis } : device)),
    });
    let undoStepLabel: string | null = null;
    await openRoom({
      getSession: async () => setClockBasis(VIEW_WITH_ENTERED_TIMES, "manual"),
      removeEvidence: async () => {
        undoStepLabel = `${NOTIFYING_STEP.timeEvidenceDeleted}: V-02, 10:33:12, Uhr von Kamera Stativ`;
        return setClockBasis(VIEW_WITH_EVIDENCE, "unknown");
      },
      getHistoryState: async () => ({ undo: undoStepLabel, redo: null, serial: undoStepLabel ? 1 : 0 }),
    });
    await openDetails("v2");
    // When
    await click(getOpenDialog().querySelector('button[aria-label="Zeitbeleg 10:33:12 löschen"]'));
    // The message waits until the details are closed.
    await settleAfter(() => (getOpenDialog() as HTMLDialogElement).close());
    // Then
    expect(getToasts()).toHaveLength(1);
    expect(getToasts()[0]).toContain("Zeitbeleg gelöscht: V-02, 10:33:12.");
    expect(getToasts()[0]).toContain("Damit entfällt auch der Abgleich für die Uhr von Kamera Stativ.");
  });

  it("lets the file of a missing original be chosen", async () => {
    const relinkOriginal = vi.fn(async (_sourceId: string) => null);
    await openRoom({ relinkOriginal });
    await openDetails("v4");
    await click(getOpenDialog().querySelector('button[aria-label="V-04: Datei wählen…"]'));
    expect(relinkOriginal).toHaveBeenCalledExactlyOnceWith("v4");
  });
});

function getDeleteButtonNames() {
  return [...getOpenDialog().querySelectorAll('button[aria-label^="Zeitbeleg "]')].map((button) =>
    button.getAttribute("aria-label"),
  );
}

function openRoom(calls: Parameters<typeof openApp>[2] = {}) {
  return openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW, ...calls });
}

/** The session with one of its files changed. */
function withSource(sourceId: string, change: Partial<SourceView>): { getSession: () => Promise<SessionView> } {
  const sources = SESSION_VIEW.sources.map((source) => (source.id === sourceId ? { ...source, ...change } : source));
  return { getSession: async () => ({ ...SESSION_VIEW, sources }) };
}

function openDetails(sourceId: string) {
  return click(getFileRow(sourceId).querySelector("th button"));
}

function getFileRow(sourceId: string) {
  return document.querySelector(`main #file-${sourceId}`)!;
}

/** The link that shows all photos of the first folded device. */
function getUnfoldLink() {
  return document.querySelector('main section p button[aria-expanded="false"]');
}

/** The facts in the open details: each name with its value as text. */
function getFacts(): Record<string, string> {
  return Object.fromEntries(
    [...getOpenDialog().querySelectorAll("dt")].map((factName) => [
      factName.textContent,
      factName.nextElementSibling!.textContent,
    ]),
  );
}

function getOpenDialog() {
  return document.querySelector("dialog[open]")!;
}
