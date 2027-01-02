// @vitest-environment happy-dom
/**
 * “Im Finder zeigen”, “Im Explorer zeigen” or “Im Dateimanager zeigen” throughout the UI: every button and menu entry
 * asks the main process for the right file, and a message appears if the file is gone (`commands/showInFolderLabel.ts`,
 * `files/ShowSourceInFolder.tsx`).
 */
import { FeldspurError } from "@feldspur/core/errors";
import { i18n } from "@lingui/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { getShowInFolderLabel } from "../../src/renderer/commands/index.ts";
import { PROJECT, SESSION_ID, SESSION_VIEW } from "../../src/renderer/gallery/fixtures/session-fixture.ts";
import { BACKUPS } from "../../src/renderer/gallery/project/project-fixture.ts";
import { AT_RISK } from "../../src/renderer/gallery/project/project-originals.tsx";
import {
  CONTEXT_PHOTO_ID,
  createDiaryStandIns,
  DIARY_TRANSCRIPTION_VIEW,
  OPEN_DIARY_ENTRY_ID,
  VIEW_WITH_CONTEXT_FILE,
} from "../../src/renderer/gallery/transcription/transcription-diary-fixture.ts";
import {
  PHOTO_VIEW,
  UNDESCRIBED_PHOTO_ID,
} from "../../src/renderer/gallery/transcription/transcription-photo-fixture.ts";
import { setLocale } from "../../src/renderer/i18n/index.ts";
import { type Platform, resetRoomStores } from "../../src/renderer/platform/index.ts";
import type { ProjectOriginals, RecentProject, SessionView } from "../../src/shared/api/index.ts";
import {
  click,
  closeApps,
  getShowInFolderName,
  getShowProjectInFolderName,
  getToasts,
  openApp,
  press,
  settleAfter,
} from "./shell/shell-app.tsx";

const SESSION_PATH = `/session/${SESSION_ID}`;
const SHOWN_PATH = "/Volumes/Feld/2026-09-14/C0002.MP4";
const RECENT_PROJECT: RecentProject = {
  path: "/Forschung/Otter.feldspur",
  name: "Otter",
  folder: "~/Forschung",
  openedAt: "2026-09-21T10:00:00+02:00",
  missing: false,
  lastPlace: null,
};
const SCAN_ID = DIARY_TRANSCRIPTION_VIEW.diaryEntries.find((entry) => entry.id === OPEN_DIARY_ENTRY_ID)!.frames[0]!
  .sourceId;

// happy-dom cannot run pdf.js, so no PDF page is rendered. No test here needs one.
vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: {},
  getDocument: () => ({ promise: Promise.reject(new TypeError("no pdf.js in tests")) }),
}));

beforeEach(() => setLocale("de"));
afterEach(() => {
  closeApps();
  resetRoomStores();
  vi.restoreAllMocks();
});

describe("the name of the action", () => {
  it.each`
    navigatorPlatform | name
    ${"MacIntel"}     | ${"Im Finder zeigen"}
    ${"Win32"}        | ${"Im Explorer zeigen"}
    ${"Linux x86_64"} | ${"Im Dateimanager zeigen"}
  `("is “$name” on $navigatorPlatform", ({ navigatorPlatform, name }) => {
    vi.spyOn(navigator, "platform", "get").mockReturnValue(navigatorPlatform);
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(navigatorPlatform);
    expect(i18n._(getShowInFolderLabel())).toBe(name);
  });
});

describe("a file of the session", () => {
  it.each`
    place                          | address                                               | sessionView                 | sourceId
    ${"the time axis's sidebar"}   | ${"/timeline?source=v2"}                              | ${SESSION_VIEW}             | ${"v2"}
    ${"a recording"}               | ${"/transcription?source=v2"}                         | ${SESSION_VIEW}             | ${"v2"}
    ${"a photo being described"}   | ${`/transcription?source=${UNDESCRIBED_PHOTO_ID}`}    | ${PHOTO_VIEW}               | ${UNDESCRIBED_PHOTO_ID}
    ${"the scan of a diary entry"} | ${`/transcription?diaryEntry=${OPEN_DIARY_ENTRY_ID}`} | ${DIARY_TRANSCRIPTION_VIEW} | ${SCAN_ID}
    ${"a file kept as context"}    | ${`/transcription?source=${CONTEXT_PHOTO_ID}`}        | ${VIEW_WITH_CONTEXT_FILE}   | ${CONTEXT_PHOTO_ID}
  `("can be shown in its folder from $place, which has one way to it", async ({ address, sessionView, sourceId }) => {
    const showSourceInFolder = vi.fn(async () => {});
    await openSession(address, { showSourceInFolder }, sessionView);
    expect(findShowInFolderControls()).toHaveLength(1);
    await click(findShowInFolderControls()[0]);
    expect(showSourceInFolder).toHaveBeenCalledExactlyOnceWith(sourceId);
  });

  it("can be shown in its folder from the menu of its row in “Material”", async () => {
    const showSourceInFolder = vi.fn(async () => {});
    await openSession("/material", { showSourceInFolder });
    await click(findShowInFolderControls(getMaterialRow("a1"))[0]);
    expect(showSourceInFolder).toHaveBeenCalledExactlyOnceWith("a1");
  });

  it("that is gone is named in a message with the way out, and the session is read again", async () => {
    // Given
    const showSourceInFolder = vi.fn(() => Promise.reject(createOriginalNotFoundError()));
    const getSession = vi.fn(async () => SESSION_VIEW);
    await openSession("/timeline?source=v2", { showSourceInFolder, getSession });
    getSession.mockClear();
    // When
    await click(findShowInFolderControls()[0]);
    // Then
    expect(getToasts()).toEqual([expect.stringContaining(SHOWN_PATH)]);
    expect(getToasts()[0]).toContain("V-02: Die Originaldatei liegt nicht mehr an ihrem Ort.");
    expect(getToasts()[0]).toContain("wähle im Raum „Material“ im Menü der Datei „Originaldatei wählen…“");
    expect(getSession).toHaveBeenCalledOnce();
  });
});

describe("the lightbox", () => {
  it.each`
    kind         | sourceId
    ${"picture"} | ${"f14"}
    ${"video"}   | ${"v2"}
  `("shows the file of a $kind in its folder", async ({ sourceId }) => {
    const showSourceInFolder = vi.fn(async () => {});
    await openSession(`/timeline?source=${sourceId}`, { showSourceInFolder });
    await press({ key: "f", code: "KeyF" });
    await click(findShowInFolderControls(getOpenDialog())[0]);
    expect(showSourceInFolder).toHaveBeenCalledExactlyOnceWith(sourceId);
    expect(getOpenDialog().querySelector("[data-error-code]")).toBeNull();
  });

  it("says itself that the file is gone, since messages wait behind it, and forgets it when it closes", async () => {
    // Given
    const showSourceInFolder = vi.fn(() => Promise.reject(createOriginalNotFoundError()));
    await openSession("/timeline?source=v2", { showSourceInFolder });
    await press({ key: "f", code: "KeyF" });
    // When
    await click(findShowInFolderControls(getOpenDialog())[0]);
    // Then
    expect(getOpenDialog().querySelector('[role="status"]')!.textContent).toContain(SHOWN_PATH);
    // When: the lightbox is closed and opened again
    await settleAfter(() => getOpenDialog().close());
    expect(document.querySelector("dialog[open]")).toBeNull();
    await press({ key: "f", code: "KeyF" });
    // Then
    expect(getOpenDialog().querySelector("[data-error-code]")).toBeNull();
  });
});

describe("the details of a file", () => {
  it("show it in its folder, and say in the dialog when it is gone", async () => {
    // Given
    const showSourceInFolder = vi.fn(() => Promise.reject(createOriginalNotFoundError()));
    await openSession("/material", { showSourceInFolder });
    await click(
      [...getMaterialRow("v2").querySelectorAll('[role="menuitem"]')].find((item) => item.textContent === "Details…"),
    );
    // When
    await click(findShowInFolderControls(getOpenDialog())[0]);
    // Then
    expect(showSourceInFolder).toHaveBeenCalledExactlyOnceWith("v2");
    expect(getOpenDialog().querySelector('[role="alert"]')!.textContent).toContain(SHOWN_PATH);
  });
});

describe("the project", () => {
  it("that is open can be shown in its folder from the project menu", async () => {
    const showProjectInFolder = vi.fn(async () => {});
    await openApp("/project/dataset", PROJECT, { showProjectInFolder });
    const menuEntry = [...document.querySelectorAll('[role="menuitem"]')].find(
      (menuItem) => menuItem.textContent === getShowProjectInFolderName(),
    );
    await click(menuEntry);
    expect(showProjectInFolder).toHaveBeenCalledOnce();
  });

  it("in “Zuletzt geöffnet” can be shown in its folder without opening it, unless its file is gone", async () => {
    // Given
    const showInFolder = vi.fn(async () => {});
    const openRecent = vi.fn(async () => null);
    const missingProject = { ...RECENT_PROJECT, path: "/Weg.feldspur", name: "Weg", missing: true };
    await openApp("/", null, {
      showInFolder,
      openRecent,
      getRecentProjects: async () => [RECENT_PROJECT, missingProject],
    });
    // Then: the button is next to the row's main button, not nested in it, and the missing project has none
    const controls = findShowInFolderControls();
    expect(controls.map((control) => control.getAttribute("aria-label"))).toEqual([`${getShowInFolderName()}: Otter`]);
    expect(controls[0]!.parentElement!.closest("button")).toBeNull();
    // When, Then
    await click(controls[0]);
    expect(showInFolder).toHaveBeenCalledExactlyOnceWith(RECENT_PROJECT.path);
    expect(openRecent).not.toHaveBeenCalled();
  });

  it("in “Zuletzt geöffnet” whose file is gone since is named in a message, and its row says so then", async () => {
    // Given
    let isMissing = false;
    const showInFolder = () => {
      isMissing = true;
      return Promise.reject(createPathNotFoundError(RECENT_PROJECT.path));
    };
    await openApp("/", null, {
      showInFolder,
      getRecentProjects: async () => [{ ...RECENT_PROJECT, missing: isMissing }],
    });
    // When
    await click(findShowInFolderControls()[0]);
    // Then
    expect(getToasts()).toEqual([expect.stringContaining(RECENT_PROJECT.path)]);
    expect(document.querySelector("main")!.textContent).toContain("Datei nicht gefunden");
    expect(findShowInFolderControls()).toEqual([]);
  });
});

describe("the pages of “Projekt und Datensatz”", () => {
  it("show each backup in its folder", async () => {
    const showInFolder = vi.fn(async () => {});
    await openApp("/project/backups", PROJECT, { showInFolder, getBackups: async () => BACKUPS });
    await click(findShowInFolderControls(document.querySelector("main tbody")!)[1]);
    expect(showInFolder).toHaveBeenCalledExactlyOnceWith(BACKUPS.backups[1]!.path);
  });

  it("read the backups again when one is gone", async () => {
    const getBackups = vi.fn(async () => BACKUPS);
    const showInFolder = () => Promise.reject(createPathNotFoundError(BACKUPS.backups[0]!.path));
    await openApp("/project/backups", PROJECT, { showInFolder, getBackups });
    getBackups.mockClear();
    await click(findShowInFolderControls(document.querySelector("main tbody")!)[0]);
    expect(getToasts()).toEqual([expect.stringContaining("Die Datei oder der Ordner ist nicht mehr da.")]);
    expect(getBackups).toHaveBeenCalledOnce();
  });

  it("show a changed original by its id, and read the originals again when it is gone", async () => {
    // Given
    const showSourceInFolder = vi.fn(() => Promise.reject(createOriginalNotFoundError()));
    const getProjectOriginals = vi.fn(async () => AT_RISK);
    const changedFile = AT_RISK.atRisk.find((file) => file.state === "changed")!;
    await openApp("/project/originals", PROJECT, { showSourceInFolder, getProjectOriginals });
    getProjectOriginals.mockClear();
    // When: only the changed file has the button, as the missing one cannot be shown
    const controls = findShowInFolderControls().filter((control) => !control.closest("table"));
    expect(controls.map((control) => control.getAttribute("aria-label"))).toEqual([
      `${changedFile.label}: ${getShowInFolderName()}`,
    ]);
    await click(controls[0]);
    // Then
    expect(showSourceInFolder).toHaveBeenCalledExactlyOnceWith(changedFile.sourceId);
    expect(getToasts()).toEqual([expect.stringContaining(SHOWN_PATH)]);
    expect(getProjectOriginals).toHaveBeenCalledOnce();
  });

  it("show each folder of originals, except one Feldspur finds nothing of", async () => {
    // Given
    const createFolder = (path: string, missingCount: number) => ({
      path,
      sessionIds: [SESSION_ID],
      fileCount: 2,
      missingCount,
      changedCount: 0,
      uncheckedCount: 0,
    });
    const projectOriginals: ProjectOriginals = {
      total: 4,
      folders: [createFolder("/Feld/da", 1), createFolder("/Feld/weg", 2)],
      atRisk: [],
      checkedAt: null,
    };
    const showInFolder = vi.fn(async () => {});
    await openApp("/project/originals", PROJECT, { showInFolder, getProjectOriginals: async () => projectOriginals });
    // When
    const controls = findShowInFolderControls(document.querySelector("main tbody")!);
    await click(controls[0]);
    // Then
    expect(controls).toHaveLength(1);
    expect(showInFolder).toHaveBeenCalledExactlyOnceWith("/Feld/da");
  });
});

/** Opens the session at an address relative to it, such as `/timeline?source=v2`. */
function openSession(address: string, calls: Partial<Platform>, sessionView: SessionView = SESSION_VIEW) {
  return openApp(`${SESSION_PATH}${address}`, PROJECT, {
    getSession: async () => sessionView,
    ...createDiaryStandIns(sessionView),
    showProjectInFolder: async () => {},
    ...calls,
  });
}

/**
 * Every button and menu entry that shows a file in the file manager, by default in the main area; not those in closed
 * dialogs.
 */
function findShowInFolderControls(within: Element = document.querySelector("main")!): HTMLButtonElement[] {
  return [...within.querySelectorAll("button")].filter(
    (button) =>
      (button.getAttribute("aria-label") ?? button.textContent).includes(getShowInFolderName()) &&
      !button.closest("dialog:not([open])"),
  );
}

function getMaterialRow(sourceId: string): Element {
  return document.querySelector(`main #file-${sourceId}`)!;
}

function getOpenDialog(): HTMLDialogElement {
  return document.querySelector<HTMLDialogElement>("dialog[open]")!;
}

function createOriginalNotFoundError() {
  return createMissingError("main/file-manager.originalNotFound", { label: "V-02", path: SHOWN_PATH });
}

/** The error the bridge throws if the main process finds nothing at a path. */
function createMissingError(code: string, params: Record<string, string>) {
  return new FeldspurError({ code, origin: "main/file-manager", kind: "missing", params });
}

function createPathNotFoundError(path: string) {
  return createMissingError("main/file-manager.pathNotFound", { path });
}
