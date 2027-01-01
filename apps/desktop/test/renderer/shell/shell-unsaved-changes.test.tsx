// @vitest-environment happy-dom
/**
 * The band „Nicht gespeichert“ in the frame (`apps/desktop/src/renderer/shell/frame/UnsavedChangesBand.tsx`,
 * `useUnsavedChanges.ts`, `unsavedChanges.ts`): a change the project file did not take shows in the band instead of a
 * message, „Erneut versuchen“ runs it again, and the green band says it is saved.
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createFailure } from "../../../src/renderer/gallery/errors.tsx";
import { PROJECT, SESSION_ID, SESSION_VIEW } from "../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { setLocale } from "../../../src/renderer/i18n/index.ts";
import { resetRoomStores } from "../../../src/renderer/platform/index.ts";
import type { ProjectInfo, SessionView } from "../../../src/shared/api/index.ts";
import { click, closeApps, fire, getToasts, openApp, settle, type } from "./shell-app.tsx";

const ROOM = `/session/${SESSION_ID}/material`;
const PHONE = SESSION_VIEW.allDevices.find((device) => device.id === "phone")!;

beforeEach(() => setLocale("de"));
afterEach(() => {
  closeApps();
  resetRoomStores();
});

describe("the band „Nicht gespeichert“", () => {
  it("shows a change the project file did not take, with what to do, and no message besides", async () => {
    // Given: the drive with the project file is gone
    await openRoom(() => Promise.reject(createChangeNotSavedError()));

    // When: the phone is renamed
    await renamePhone("Pixel");

    // Then: the band names the change, why it was not saved and what to do
    expect(getBandText()).toBe(
      "Die Änderung „Gerät umbenannt“ wurde nicht gespeichert. Das Laufwerk mit der Projektdatei ist nicht erreichbar. " +
        "Sobald es wieder da ist, versuch es erneut.",
    );
    expect(getBandButton("Erneut versuchen")).toBeDefined();
    // And: no message at the upper edge says the same again
    expect(getToasts()).toEqual([]);
  });

  it("runs the change again with „Erneut versuchen“ and then says it is saved, until closed", async () => {
    // Given: a rename the project file did not take, and the drive is back afterwards
    const renameDevice = vi
      .fn<(deviceId: string, label: string) => Promise<SessionView>>()
      .mockRejectedValueOnce(createChangeNotSavedError())
      .mockResolvedValue(SESSION_VIEW);
    await openRoom(renameDevice);
    await renamePhone("Pixel");

    // When: „Erneut versuchen“
    await click(getBandButton("Erneut versuchen"));

    // Then: the same change went out again
    expect(renameDevice.mock.calls).toEqual([
      ["phone", "Pixel"],
      ["phone", "Pixel"],
    ]);
    // And: the band says it is in the project file now
    expect(getBandText()).toBe("Wieder gespeichert. Die Änderung „Gerät umbenannt“ steht jetzt in der Projektdatei.");

    // When: its cross is pressed, then the band is gone
    await click(getBandButton("Hinweis schließen"));
    expect(getBand()).toBeNull();
  });

  it("runs several changes again in the order they were made, and counts them", async () => {
    // Given: two renames the project file did not take
    const renameDevice = vi
      .fn<(deviceId: string, label: string) => Promise<SessionView>>()
      .mockRejectedValueOnce(createChangeNotSavedError())
      .mockRejectedValueOnce(createChangeNotSavedError())
      .mockResolvedValue(SESSION_VIEW);
    await openRoom(renameDevice);
    await renamePhone("Pixel");
    await renamePhone("Handy B");
    expect(getBand()?.querySelector("strong")?.textContent).toBe("2 Änderungen wurden nicht gespeichert.");

    // When: „Erneut versuchen“
    await click(getBandButton("Erneut versuchen"));

    // Then: both went out again, the older one first
    expect(renameDevice.mock.calls.slice(2)).toEqual([
      ["phone", "Pixel"],
      ["phone", "Handy B"],
    ]);
    expect(getBandText()).toBe("Wieder gespeichert. 2 Änderungen stehen jetzt in der Projektdatei.");
  });

  it("stays when the project file refuses the change again", async () => {
    // Given: the drive stays gone
    const renameDevice = vi.fn(() => Promise.reject(createChangeNotSavedError()));
    await openRoom(renameDevice);
    await renamePhone("Pixel");

    // When: „Erneut versuchen“
    await click(getBandButton("Erneut versuchen"));

    // Then: it was tried again, and the band still says it is not saved, without a message besides
    expect(renameDevice).toHaveBeenCalledTimes(2);
    expect(getBand()?.querySelector("strong")?.textContent).toBe(
      "Die Änderung „Gerät umbenannt“ wurde nicht gespeichert.",
    );
    expect(getToasts()).toEqual([]);
  });

  it("leaves another error to its usual message", async () => {
    // Given: the device is gone meanwhile
    await openRoom(() => Promise.reject(createFailure("core/db.notFound", "missing")));

    // When: the phone is renamed
    await renamePhone("Pixel");

    // Then: the message says so, and there is no band
    expect(getToasts()).toHaveLength(1);
    expect(getBand()).toBeNull();
  });

  it("is gone after a switch to another project", async () => {
    // Given: a change of this project that was not saved
    const other: ProjectInfo = { path: "/tmp/Otter.feldspur", name: "Otter-Test", sessions: [] };
    const { host } = await openRoom(() => Promise.reject(createChangeNotSavedError()), {
      getRecentProjects: async () => [
        { path: other.path, name: other.name, openedAt: "", folder: "", missing: false, lastPlace: null },
      ],
      openRecent: async () => other,
    });
    await renamePhone("Pixel");
    expect(getBand()).not.toBeNull();

    // When: the other project is opened
    await click(host.querySelector('nav[aria-label="Projekt"] [role="menuitem"]'));
    await act(settle);

    // Then: its pages show no band
    expect(host.querySelector("header h1")?.textContent).toBe("Otter-Test");
    expect(getBand()).toBeNull();
  });
});

/** What the main process reports when the drive with the project file is gone while a device is renamed. */
function createChangeNotSavedError(path = PROJECT.path) {
  return createFailure("core/db/save.changeNotSaved", "outside", {
    stepLabel: "Gerät umbenannt",
    path,
    reason: "unreachable",
  });
}

/** What the band says, without the names of its buttons. */
function getBandText() {
  return getBand()?.querySelector("p")?.textContent;
}

function getBand() {
  return document.querySelector("[data-unsaved-changes-band]");
}

function getBandButton(name: string) {
  return [...(getBand()?.querySelectorAll<HTMLButtonElement>("button") ?? [])].find(
    (button) => button.textContent === name || button.getAttribute("aria-label") === name,
  );
}

/** Renames the phone in the room “Material”: its menu, “Umbenennen”, a new name, Enter. */
async function renamePhone(newDeviceName: string) {
  await click(getPhoneSheet().querySelector('header button[aria-haspopup="menu"]'));
  await click(
    [...getPhoneSheet().querySelectorAll('header [role="menuitem"]')].find((entry) =>
      entry.textContent.startsWith("Umbenennen"),
    ),
  );
  const field = getPhoneSheet().querySelector<HTMLInputElement>("h2 input")!;
  await type(field, newDeviceName);
  await fire(field, new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  await act(settle);
}

function getPhoneSheet() {
  return [...document.querySelectorAll("main section")].find(
    (section) => section.querySelector("h2")?.textContent === PHONE.label,
  )!;
}

function openRoom(renameDevice: (deviceId: string, label: string) => Promise<SessionView>, more = {}) {
  return openApp(ROOM, PROJECT, {
    getSession: async () => SESSION_VIEW,
    getResearchers: async () => [],
    renameDevice,
    ...more,
  });
}
