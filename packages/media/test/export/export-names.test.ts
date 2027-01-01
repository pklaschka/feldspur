/**
 * The common name of the files of an export (`packages/media/src/export/export-names.ts`) when several sessions of a project
 * share date and title. MAXQDA tells documents apart by it.
 */
import { ProjectExportDefaults, ProjectStore, type FieldSession } from "@feldspur/core";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { getBaseName } from "../../src/export/export-names.ts";
import { createSessionTranscript } from "../../src/session-transcript/session-transcript.ts";

describe("sessions with the same date and title", () => {
  let store: ProjectStore;
  beforeEach(() => {
    store = ProjectStore.open(":memory:");
  });
  afterEach(() => store.close());

  const addSession = (title: string, date = "2026-09-14") => store.addSession({ title, date });
  const getName = ({ id }: FieldSession) => getBaseName(store, createSessionTranscript(store, id));
  /** Records an export of the session into this folder. */
  const saveExportIntoFolder = ({ id }: FieldSession, folderName: string) =>
    store.saveExportRecord({
      sessionId: id,
      exportedAt: "2026-09-20T10:00:00.000Z",
      folder: `/ausgabe/${folderName}`,
      files: [],
      durationMs: 0,
      exportSettings: ProjectExportDefaults.parse({}),
      fingerprint: { version: 1, content: "", originals: {} },
    });

  it("changes no name while date and title differ", () => {
    const sessions = [addSession("Wochenmarkt"), addSession("Wochenmarkt", "2026-09-15"), addSession("Flohmarkt")];
    expect(sessions.map(getName)).toEqual(["2026-09-14_Wochenmarkt", "2026-09-15_Wochenmarkt", "2026-09-14_Flohmarkt"]);
  });

  it("numbers them in the order they were created", () => {
    // Given: titles that differ only in what a file name leaves out, or in case
    const sessions = [addSession("Wochenmarkt"), addSession("Wochenmarkt?"), addSession("WOCHENMARKT")];
    // Then
    expect(sessions.map(getName)).toEqual([
      "2026-09-14_Wochenmarkt",
      "2026-09-14_Wochenmarkt-2",
      "2026-09-14_WOCHENMARKT-3",
    ]);
  });

  it("takes no name that another title has by itself", () => {
    // Given: a third session whose title already ends with the number
    const sessions = [addSession("Wochenmarkt"), addSession("Wochenmarkt"), addSession("Wochenmarkt 2")];
    // Then
    expect(sessions.map(getName)).toEqual([
      "2026-09-14_Wochenmarkt",
      "2026-09-14_Wochenmarkt-3",
      "2026-09-14_Wochenmarkt-2",
    ]);
  });

  it.each`
    folderName                                 | name
    ${"2026-09-14_Wochenmarkt-2"}              | ${"2026-09-14_Wochenmarkt-2"}
    ${"2026-09-14_Wochenmarkt-2 (2)"}          | ${"2026-09-14_Wochenmarkt-2"}
    ${"2026-09-14_Wochenmarkt-2_Episoden"}     | ${"2026-09-14_Wochenmarkt-2"}
    ${"2026-09-14_wochenmarkt-2_episoden (3)"} | ${"2026-09-14_Wochenmarkt-2"}
    ${"2026-09-14_Wochenmarkt"}                | ${"2026-09-14_Wochenmarkt"}
    ${"2026-09-14_Flohmarkt-2"}                | ${"2026-09-14_Wochenmarkt"}
    ${"Feldtag_2026-09-14_Wochenmarkt"}        | ${"2026-09-14_Wochenmarkt"}
  `("keeps the name of the last export after the other session is gone: $folderName", ({ folderName, name }) => {
    // Given: two sessions, the second one exported
    const first = addSession("Wochenmarkt");
    const second = addSession("Wochenmarkt");
    saveExportIntoFolder(second, folderName);
    // When
    store.deleteSession(first.id);
    // Then
    expect(getName(second)).toBe(name);
  });

  it("leaves an exported session its name when an earlier one is changed to the same title", () => {
    // Given
    const first = addSession("Flohmarkt");
    const second = addSession("Wochenmarkt");
    saveExportIntoFolder(second, "2026-09-14_Wochenmarkt");
    // When
    store.updateSession(first.id, { title: "Wochenmarkt" });
    // Then
    expect(getName(second)).toBe("2026-09-14_Wochenmarkt");
    expect(getName(first)).toBe("2026-09-14_Wochenmarkt-2");
  });
});
