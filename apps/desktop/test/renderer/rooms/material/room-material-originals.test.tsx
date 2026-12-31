// @vitest-environment happy-dom
/**
 * The originals in the room “Material” (`apps/desktop/src/renderer/rooms/material`): the note while some are not at
 * their place, checking all of them again, searching a folder, choosing the file for one, and the reasons in words.
 */
import { FeldspurError } from "@feldspur/core/errors";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { Mismatch, FileCheckRun, OriginalsSearchResult, SessionView } from "../../../../src/shared/api/index.ts";
import { getMismatchText } from "../../../../src/renderer/errors/index.ts";
import { PROJECT, SESSION_ID, SESSION_VIEW } from "../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { setLocale } from "../../../../src/renderer/i18n/index.ts";
import { i18n } from "../../../../src/renderer/i18n/locale.ts";
import { resetRoomStores, type Platform } from "../../../../src/renderer/platform/index.ts";
import { click, closeApps, openApp, settle, getToasts } from "../../shell/shell-app.tsx";

const sessionView = SESSION_VIEW;
const ROOM = `/session/${SESSION_ID}/material`;

const ALL_THERE: SessionView = {
  ...sessionView,
  sources: sessionView.sources.map((source) => ({ ...source, file: "ok" })),
};

beforeEach(() => setLocale("de"));
afterEach(() => {
  closeApps();
  resetRoomStores();
});

describe("why a file is not the original", () => {
  it.each`
    mismatch                                     | text
    ${{ kind: "notFound" }}                      | ${"Unter dem Pfad liegt keine Datei mehr."}
    ${{ kind: "notAFile" }}                      | ${"Unter dem Pfad liegt keine Datei, sondern zum Beispiel ein Ordner."}
    ${{ kind: "noAccess", code: "EACCES" }}      | ${"Feldspur darf die Datei nicht lesen (EACCES)."}
    ${{ kind: "noAccess", code: "" }}            | ${"Feldspur darf die Datei nicht lesen."}
    ${{ kind: "size", found: 12, expected: 14 }} | ${"Die Größe passt nicht zur Datei vom Einsammeln."}
    ${{ kind: "checksum" }}                      | ${"Die Größe stimmt, aber die Prüfsumme passt nicht: Es ist eine andere Datei."}
  `("$mismatch.kind reads “$text”", ({ mismatch, text }: { mismatch: Mismatch; text: string }) => {
    expect(i18n._(getMismatchText(mismatch))).toBe(text);
  });
});

describe("originals in the room", () => {
  it("says in one line that nothing in the project is lost and offers the search; the filter narrows the list", async () => {
    // Given: V-04 and V-05 are not at their place
    const { room, button } = await openOriginalsApp(sessionView);

    // Then: the sentence, the short addition and the neutral button, and no link of its own to narrow the list
    expect(room().textContent).toContain(
      "Feldspur findet 2 Originaldateien nicht. Im Projekt ist nichts verloren. Oft ist nur die Festplatte nicht angeschlossen.",
    );
    expect(button("Originale suchen…")).toBeDefined();
    expect(button("Nur diese zeigen")).toBeUndefined();

    // When: the filter “Original fehlt” is chosen
    const missingOriginalChip = [...room().querySelectorAll("fieldset label")].find((label) =>
      label.textContent.startsWith("Original fehlt"),
    );
    await click(missingOriginalChip?.querySelector("input"));

    // Then: only the two files are listed
    expect([...room().querySelectorAll("tbody th")].map((cell) => cell.textContent)).toEqual(["V-04", "V-05"]);
  });

  it("counts missing and changed originals in one sentence", async () => {
    const { room } = await openOriginalsApp(createViewWithFile("v2", "changed"));
    expect(room().textContent).toContain("Feldspur findet 2 Originaldateien nicht, eine ist verändert.");
  });

  it("reads every original again on “Originale prüfen”, with progress, and says when all are in order", async () => {
    // Given
    let answer: () => void = () => {};
    const checked = new Promise<void>((resolve) => (answer = resolve));
    const checkOriginals = vi.fn(() => checked.then(() => ({ checks: [], blocking: [], warnings: [] })));
    const { getSession, room, button, report } = await openOriginalsApp(sessionView, { checkOriginals });

    // When
    await click(button("Originale prüfen"));
    // The main process says what runs.
    const progress = { phase: "checking", done: 6, total: 23, fileName: "C0002.MP4" } as const;
    await report({ sessionId: SESSION_ID, task: "checking", progress, cancelling: false });

    // Then
    expect(checkOriginals).toHaveBeenCalledWith(SESSION_ID, false);
    expect(room().textContent).toContain("Feldspur prüft die Originale: 7 von 23.");
    expect(button("Originale prüfen")?.disabled).toBe(true);

    // When: the check ends and every original was found again
    getSession.mockResolvedValue(ALL_THERE);
    await report(null);
    await act(async () => {
      answer();
      await settle();
    });

    // Then
    expect(room().querySelector("progress")).toBeNull();
    expect(room().textContent).toContain("Alle Originale sind da und unverändert.");
    expect(room().textContent).not.toContain("Originaldateien nicht");
  });

  it("shows a check that already runs when the room opens, and starts no second one", async () => {
    // Given: the main process says a check of this session runs (after a reload, for example)
    const activeRun: FileCheckRun = {
      sessionId: SESSION_ID,
      task: "checking",
      progress: { phase: "checking", done: 2, total: 23, fileName: "C0001.MP4" },
      cancelling: false,
    };
    const checkOriginals = vi.fn(async () => ({ checks: [], blocking: [], warnings: [] }));
    const { room, button } = await openOriginalsApp(sessionView, {
      getFileCheckRun: async () => activeRun,
      checkOriginals,
    });

    // Then
    expect(room().textContent).toContain("Feldspur prüft die Originale: 3 von 23.");
    expect(button("Originale prüfen")?.disabled).toBe(true);
  });

  it("links what a search found and says why it passed over a file of the same name", async () => {
    // Given
    const originalsSearchResult: OriginalsSearchResult = {
      relinked: [{ label: "V-04", path: "/Volumes/Neu/C0003.MP4" }],
      rejected: [{ label: "V-05", path: "/Volumes/Neu/Kopie/C0004.MP4", reason: { kind: "checksum" } }],
      stillMissing: ["V-05"],
      scannedCount: 40,
      truncated: false,
    };
    const searchOriginals = vi.fn(async () => ({ sessionView: createViewWithFile("v4", "ok"), originalsSearchResult }));
    const { room, button } = await openOriginalsApp(sessionView, { searchOriginals });

    // When
    await click(button("Originale suchen…"));

    // Then
    expect(searchOriginals).toHaveBeenCalledWith(SESSION_ID);
    expect(room().textContent).toContain("Feldspur findet eine Originaldatei nicht.");
    expect(room().textContent).toContain("Ein Original wieder verknüpft: V-04.");
    expect(room().textContent).toContain(
      "V-05: /Volumes/Neu/Kopie/C0004.MP4 nicht übernommen. Die Größe stimmt, aber die Prüfsumme passt nicht",
    );
  });

  it("lets the file of one original be chosen, and says why a wrong one is not taken", async () => {
    // Given
    const notTheOriginal = new FeldspurError({
      code: "main/originals.notTheOriginal",
      origin: "main/originals",
      kind: "state",
      params: { label: "V-04", reason: "size", code: "" },
    });
    const relinkOriginal = vi
      .fn<Platform["relinkOriginal"]>()
      .mockRejectedValueOnce(notTheOriginal)
      .mockResolvedValueOnce(createViewWithFile("v4", "ok"));
    const { room } = await openOriginalsApp(sessionView, { relinkOriginal });
    const choose = () => room().querySelector<HTMLButtonElement>('#file-v4 button[aria-label="V-04: Datei wählen…"]');

    // When: the chosen file is another one
    await click(choose());

    // Then
    expect(relinkOriginal).toHaveBeenCalledWith("v4");
    expect(getToasts()).toContainEqual(
      expect.stringContaining("V-04: Diese Datei ist nicht das Original. Die Größe passt nicht"),
    );

    // When: the right one is chosen
    await click(choose());

    // Then
    expect(getToasts()).toContainEqual("V-04: Original wieder verknüpft.");
    expect(room().querySelector("#file-v4")?.textContent).toContain("unverändert");
  });

  it("takes a changed file as the new version from the file's menu", async () => {
    // Given
    const acceptOriginalVersion = vi.fn<Platform["acceptOriginalVersion"]>(async () => createViewWithFile("v2", "ok"));
    const { room } = await openOriginalsApp(createViewWithFile("v2", "changed"), { acceptOriginalVersion });

    // When
    await click(room().querySelector('#file-v2 button[aria-haspopup="menu"]'));
    const entry = [...room().querySelectorAll('#file-v2 [role="menuitem"]')].find(
      (item) => item.textContent === "Neue Fassung übernehmen",
    );
    await click(entry);

    // Then
    expect(acceptOriginalVersion).toHaveBeenCalledWith("v2");
    expect(getToasts()).toContainEqual("V-02: Neue Fassung übernommen.");
    expect(room().querySelector("#file-v2")?.textContent).toContain("unverändert");
  });
});

function createViewWithFile(id: string, file: SessionView["sources"][number]["file"]): SessionView {
  return {
    ...sessionView,
    sources: sessionView.sources.map((source) => (source.id === id ? { ...source, file } : source)),
  };
}

/** The room with a main process that answers checks and searches when the test says so. */
async function openOriginalsApp(session: SessionView, calls: Partial<Platform> = {}) {
  let report: (announcedRun: FileCheckRun | null) => void = () => {};
  const getSession = vi.fn(async (_id: string) => session);
  const main = {
    getSession,
    onFileCheckRun: vi.fn((fileCheckRunListener: (announcedRun: FileCheckRun | null) => void) => {
      report = fileCheckRunListener;
      return () => {};
    }),
    ...calls,
  };
  const app = await openApp(ROOM, PROJECT, main);
  const getRoom = () => app.host.querySelector("main")!;
  return {
    ...app,
    getSession,
    room: getRoom,
    button: (name: string) => [...getRoom().querySelectorAll("button")].find((button) => button.textContent === name),
    report: (announcedRun: FileCheckRun | null) =>
      act(async () => {
        report(announcedRun);
        await settle();
      }),
  };
}
