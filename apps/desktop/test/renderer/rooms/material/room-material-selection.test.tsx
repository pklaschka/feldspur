// @vitest-environment happy-dom
/**
 * Choosing several files in the room “Material”
 * (`apps/desktop/src/renderer/rooms/material/selection/SelectionBar.tsx`): the checkboxes in the rows and above a
 * device's files, the bar that appears, and its actions for all chosen files.
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { PROJECT, SESSION_ID, SESSION_VIEW } from "../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { setLocale } from "../../../../src/renderer/i18n/index.ts";
import { resetRoomStores } from "../../../../src/renderer/platform/index.ts";
import type { SourceView } from "../../../../src/shared/api/index.ts";
import { click, closeApps, fire, openApp, press, settle, settleAfter, type } from "../../shell/shell-app.tsx";
import {
  getChosenPhotoStack,
  getChosenSources,
  getKindToSwitchAllTo,
} from "../../../../src/renderer/rooms/material/model/fileTasks.ts";

const sessionView = SESSION_VIEW;
const ROOM = `/session/${SESSION_ID}/material`;
const CHOSEN = ["application/x-feldspur-chosen"];

beforeEach(() => setLocale("de"));
afterEach(() => {
  closeApps();
  resetRoomStores();
});

describe("what several files can do together", () => {
  it("stacks photos with the earliest on top, one without a time last, and nothing but photos", () => {
    const [lateStack, mix, single] = [getSources("f14", "f3", "f2"), getSources("f2", "v1"), getSources("f2")];
    expect(getChosenPhotoStack(lateStack)!.map((photo) => photo.id)).toEqual(["f2", "f3", "f14"]);
    expect(getChosenPhotoStack(mix)).toBeNull();
    expect(getChosenPhotoStack(single)).toBeNull();
  });

  it("switches photos to diary pages and diary pages to photos, but not a mix", () => {
    expect(getKindToSwitchAllTo(getSources("f14"))).toBe("diary");
    expect(getKindToSwitchAllTo(getSources("t1", "t1b"))).toBe("photo");
    expect(getKindToSwitchAllTo(getSources("f14", "t1"))).toBeNull();
    expect(getKindToSwitchAllTo(getSources("f14", "v1"))).toBeNull();
  });

  it("forgets chosen files that are no longer in the session", () => {
    expect(getSources("v1", "gone").map((source) => source.id)).toEqual(["v1"]);
  });
});

describe("choosing files in the list", () => {
  it("lays the bar over the filters as soon as a file is chosen, which keep their place out of reach", async () => {
    await openRoom();
    expect(getBar()).toBeNull();
    await click(getCheckbox("v1"));
    expect(count()).toBe("1 Datei gewählt");
    expect(document.querySelector("main fieldset")!.closest("[inert]")).not.toBeNull();
    expect(getFileRow("v1").hasAttribute("data-chosen")).toBe(true);
  });

  it("chooses a file and lets it go with a click anywhere in its row, but not on its controls", async () => {
    await openRoom();
    // When: the file name of a row is clicked
    await click(getFileRow("v1").querySelector("td:nth-of-type(2)")!);
    // Then
    expect(count()).toBe("1 Datei gewählt");
    // When: a range is clicked with Shift, then the first row again
    await shiftClick(getFileRow("v4").querySelector("td:nth-of-type(2)")!);
    expect(count()).toBe("3 Dateien gewählt");
    await click(getFileRow("v1").querySelector("td:nth-of-type(2)")!);
    expect(count()).toBe("2 Dateien gewählt");
    // When: the menu of a row is opened, its file is not chosen
    await click(getFileRow("v1").querySelector('button[aria-haspopup="menu"]')!);
    expect(getCheckbox("v1").checked).toBe(false);
  });

  it("opens the one chosen file in the lightbox with the key F, whatever kind of lightbox it has", async () => {
    // Given: nothing chosen
    await openRoom();
    // When / Then: F does nothing
    await pressF();
    expect(getLightboxHeading()).toBeUndefined();

    for (const [sourceId, fileLabel] of [
      ["f14", "F-014"],
      ["v2", "V-02"],
    ] as const) {
      // When: a file is chosen, whose box has the focus
      await click(getCheckbox(sourceId));
      getCheckbox(sourceId).focus();
      await pressF();
      // Then
      expect(getLightboxHeading()).toContain(fileLabel);

      // When: closed, then the file is still chosen
      await settleAfter(() => document.querySelector<HTMLDialogElement>("dialog[open]")!.close());
      expect(getLightboxHeading()).toBeUndefined();
      expect(count()).toBe("1 Datei gewählt");
      await click(getCheckbox(sourceId));
    }
  });

  it.each`
    choice                 | sourceIds        | reason
    ${"two files"}         | ${["f14", "v2"]} | ${"„Groß ansehen“ geht nur, wenn genau eine Datei gewählt ist."}
    ${"a sound recording"} | ${["a1"]}        | ${"Tonaufnahmen lassen sich nicht groß ansehen."}
  `(
    "opens nothing on F for $choice, and says why in a message",
    async ({ sourceIds, reason }: { sourceIds: string[]; reason: string }) => {
      // Given
      await openRoom();
      for (const sourceId of sourceIds) await click(getCheckbox(sourceId));
      const lastCheckbox = getCheckbox(sourceIds.at(-1)!);
      lastCheckbox.focus();

      // When
      await pressF();

      // Then: nothing opens, the files stay chosen, and the message takes no focus
      expect(getLightboxHeading()).toBeUndefined();
      expect(count()).toMatch(/gewählt$/);
      expect(getToastTexts()).toEqual([reason]);
      expect(document.activeElement).toBe(lastCheckbox);

      // When: pressed once more, then the message is not there twice
      await pressF();
      expect(getToastTexts()).toEqual([reason]);
    },
  );

  it("says on F why a photo without a preview does not open", async () => {
    await openRoomWithChangedFile("f14", { previewable: false });
    await click(getCheckbox("f14"));
    await pressF();
    expect(getLightboxHeading()).toBeUndefined();
    expect(getToastTexts()).toEqual(["Diese Datei lässt sich nicht groß ansehen."]);
  });

  it.each`
    file         | sourceId | fileLabel  | originalState
    ${"a photo"} | ${"f14"} | ${"F-014"} | ${"missing"}
    ${"a photo"} | ${"f14"} | ${"F-014"} | ${"unreadable"}
    ${"a video"} | ${"v2"}  | ${"V-02"}  | ${"missing"}
    ${"a video"} | ${"v2"}  | ${"V-02"}  | ${"unreadable"}
  `(
    "opens $file in the lightbox on F although its original is $originalState, without a message in the corner",
    async ({
      sourceId,
      fileLabel,
      originalState,
    }: {
      sourceId: string;
      fileLabel: string;
      originalState: SourceView["file"];
    }) => {
      await openRoomWithChangedFile(sourceId, { file: originalState });
      await click(getCheckbox(sourceId));
      await pressF();
      expect(getLightboxHeading()).toContain(fileLabel);
      expect(getToastTexts()).toEqual([]);
    },
  );

  it("takes the message about F away when other files are chosen", async () => {
    // Given: two files chosen, and F has said why nothing opens
    await openRoom();
    await click(getCheckbox("f14"));
    await click(getCheckbox("v2"));
    await pressF();
    expect(getToastTexts()).toHaveLength(1);

    // When: one of them is no longer chosen
    await click(getCheckbox("f14"));

    // Then: the message is gone, and F opens the remaining file in the lightbox
    expect(getToastTexts()).toEqual([]);
    await pressF();
    expect(getLightboxHeading()).toContain("V-02");
  });

  it("chooses a range with Shift, across what lies between", async () => {
    await openRoom();
    await click(getCheckbox("v1"));
    await shiftClick(getCheckbox("v4"));
    expect(count()).toBe("3 Dateien gewählt");
    expect(getCheckbox("v2").checked).toBe(true);
  });

  it("chooses and lets go all shown files of a device with the box above them", async () => {
    await openRoom();
    const all = getFileRow("a1").closest("table")!.querySelector<HTMLInputElement>('thead input[type="checkbox"]')!;
    await click(all);
    expect(count()).toBe("2 Dateien gewählt");
    await click(getCheckbox("a1"));
    expect(all.indeterminate).toBe(true);
    await click(all);
    await click(all);
    expect(getBar()).toBeNull();
  });

  it("lets everything go with “Auswahl aufheben”", async () => {
    await openRoom();
    await click(getCheckbox("v1"));
    await click(getBarButton("Auswahl aufheben"));
    expect(getBar()).toBeNull();
    expect(getCheckbox("v1").checked).toBe(false);
  });

  it("lets everything go with Esc, but leaves Esc to an open dialog", async () => {
    await openRoom();
    await click(getCheckbox("v1"));
    // Given: the dialog for another session is open on top
    await click(getBarButton("Anderer Einsatz"));
    await press({ key: "Escape", code: "Escape" });
    expect(count()).toBe("1 Datei gewählt");
    // When: the dialog is closed and Esc is pressed again
    await settleAfter(() => document.querySelector<HTMLDialogElement>("dialog[open]")!.close());
    await press({ key: "Escape", code: "Escape" });
    expect(getBar()).toBeNull();
  });

  it("closes the larger preview of a photo with Esc before it lets the chosen files go", async () => {
    // Given: a photo is chosen and its preview open; happy-dom has no top layer, so the question is answered here
    await openRoom();
    await click(getCheckbox("f14"));
    const querySelector = document.querySelector.bind(document);
    let isPreviewOpen = true;
    vi.spyOn(document, "querySelector").mockImplementation((selector: string) =>
      selector === "[data-own-escape]:popover-open" && isPreviewOpen ? document.body : querySelector(selector),
    );

    // When: Esc, which the browser closes the preview on
    await press({ key: "Escape", code: "Escape" });
    // Then
    expect(count()).toBe("1 Datei gewählt");

    // When: Esc again
    isPreviewOpen = false;
    await press({ key: "Escape", code: "Escape" });
    // Then
    vi.restoreAllMocks();
    expect(getBar()).toBeNull();
  });

  it("leaves Esc to what lies on top even when the browser closes it before the key reaches the selection", async () => {
    // Given: the dialog for another session is open on top, and it closes as soon as Esc goes down, as menus do in
    // Electron (the test's DOM knows no popovers)
    await openRoom();
    await click(getCheckbox("v1"));
    await click(getBarButton("Anderer Einsatz"));
    const closeFirst = (event: KeyboardEvent) => {
      if (event.key === "Escape") document.querySelector<HTMLDialogElement>("dialog[open]")?.close();
    };
    document.addEventListener("keydown", closeFirst, { capture: true });

    // When: Esc is pressed
    await press({ key: "Escape", code: "Escape" });
    // Then: only the dialog is gone
    expect(document.querySelector("dialog[open]")).toBeNull();
    expect(count()).toBe("1 Datei gewählt");
    // When: Esc is pressed again
    document.removeEventListener("keydown", closeFirst, { capture: true });
    await press({ key: "Escape", code: "Escape" });
    expect(getBar()).toBeNull();
  });

  it("rolls a file into view that has just come into the list", async () => {
    // Given: a session that shows every file but one
    const before = { ...sessionView, sources: sessionView.sources.filter((source) => source.id !== "v2") };
    const scrolled: string[] = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this.id);
    };
    await openRoom({ getSession: async () => before, removeSources: async () => sessionView });
    expect(scrolled).toEqual([]);
    // When: a step answers with a view that holds the missing file
    await click(getCheckbox("v1"));
    await click(getBarButton("Aus dem Einsatz nehmen"));
    // Then: only the new file is rolled to
    expect(scrolled).toEqual(["file-v2"]);
  });
});

describe("the bar of chosen files", () => {
  it("takes all chosen files out as one step and lets the selection go", async () => {
    const removeSources = vi.fn(async (_ids: string[]) => sessionView);
    await openRoom({ removeSources });
    await click(getCheckbox("v1"));
    await click(getCheckbox("v2"));
    await click(getBarButton("Aus dem Einsatz nehmen"));
    await act(settle);
    expect(removeSources).toHaveBeenCalledWith(["v1", "v2"]);
    expect(getBar()).toBeNull();
  });

  it("leaves the focus on the first file that is still there after a step, otherwise on the list", async () => {
    // Given: a main process that replies with V-01 removed and with V-02 and V-04 moved to the recorder
    const sources = sessionView.sources
      .filter((source) => source.id !== "v1")
      .map((source) => (["v2", "v4"].includes(source.id) ? { ...source, deviceId: "recorder" } : source));
    const withoutVideos = sources.filter((source) => source.sourceKind !== "video");
    await openRoom({
      moveSources: async () => ({ ...sessionView, sources }),
      removeSources: async () => ({ ...sessionView, sources: withoutVideos }),
    });
    for (const sourceId of ["v1", "v4", "v2"]) await click(getCheckbox(sourceId));

    // When: an action moves the rows to another device
    await click(getBarButton("Anderes Gerät"));
    await click(getBar()!.querySelector('[role="menuitem"]'));
    await act(settle);
    // Then
    expect(getFileRow("v2").closest("section")!.getAttribute("aria-label")).toBe("Rekorder");
    expect(document.activeElement).toBe(getCheckbox("v2"));

    // When: an action removes every chosen file
    await click(getCheckbox("v2"));
    await click(getBarButton("Aus dem Einsatz nehmen"));
    await act(settle);
    // Then
    expect(document.activeElement).toBe(document.querySelector("main"));
  });

  it("puts them under another device, leaving out the one that holds them all", async () => {
    const moveSources = vi.fn(async (_ids: string[], _to: string | { newLabel: string }) => sessionView);
    await openRoom({ moveSources });
    await click(getCheckbox("v1"));
    await click(getCheckbox("v2"));
    await click(getBarButton("Anderes Gerät"));
    const devices = [...getBar()!.querySelectorAll('[role="menuitem"]')];
    expect(devices.map((entry) => entry.textContent)).toEqual([
      "Rekorder",
      "Handy Testperson A",
      "Fotos Gehege",
      "Tagebuch",
      "Neues Gerät…",
    ]);
    await click(devices[0]);
    await act(settle);
    expect(moveSources).toHaveBeenCalledWith(["v1", "v2"], "recorder");
  });

  it("asks for a name and creates one new device for all of them", async () => {
    const moveSources = vi.fn(async (_ids: string[], _to: string | { newLabel: string }) => sessionView);
    await openRoom({ moveSources });
    await click(getCheckbox("v1"));
    await click(getCheckbox("v2"));
    await click(getBarButton("Anderes Gerät"));
    await click([...getBar()!.querySelectorAll('[role="menuitem"]')].at(-1));
    const dialog = document.querySelector("dialog[open]")!;
    expect(dialog.textContent).toContain("2 Dateien gehören danach zum gewählten Gerät");
    await click([...dialog.querySelectorAll('input[type="radio"]')].at(-1));
    await type(dialog.querySelector<HTMLInputElement>('input:not([type="radio"])')!, "Leihkamera");
    await click(dialog.querySelector('button[type="submit"]'));
    await act(settle);
    expect(moveSources).toHaveBeenCalledWith(["v1", "v2"], { newLabel: "Leihkamera" });
  });

  it("stacks the chosen photos as one step", async () => {
    const stackPhotos = vi.fn(async (_ids: string[]) => sessionView);
    await openRoom({
      stackPhotos,
      getSession: async () => ({
        ...sessionView,
        // Without the many other photos, so the device's list is not folded.
        sources: sessionView.sources.filter(
          ({ id, sourceKind }) => sourceKind !== "photo" || ["f2", "f3"].includes(id),
        ),
      }),
    });
    await click(getCheckbox("f2"));
    expect(getBarButton("Stapeln")).toBeUndefined();
    await click(getCheckbox("f3"));
    await click(getBarButton("Stapeln"));
    await act(settle);
    expect(stackPhotos).toHaveBeenCalledExactlyOnceWith(["f2", "f3"]);
    expect(getBar()).toBeNull();
  });

  it("offers to treat images as diary pages only when all chosen files are photos", async () => {
    const setSourcesKind = vi.fn(async (_ids: string[], _kind: "diary" | "photo") => sessionView);
    await openRoom({ setSourcesKind });
    await click(getCheckbox("f14"));
    await click(getBarButton("Als Tagebuchseiten führen"));
    await act(settle);
    expect(setSourcesKind).toHaveBeenCalledWith(["f14"], "diary");
    await click(getCheckbox("f14"));
    await click(getCheckbox("v1"));
    expect(getBarButton("Als Tagebuchseiten führen")).toBeUndefined();
  });
});

describe("chaining the chosen recordings", () => {
  it("chains them in their order as one step, and the message names them and offers the way back", async () => {
    // Given: two recordings of the recorder
    const { calls, addStep } = createHistoryCalls("Als Folgeaufnahmen markiert: A-01 bis A-02");
    const chainRecordings = vi.fn(async (_ids: string[]) => {
      addStep();
      return sessionView;
    });
    await openRoom({ ...calls, chainRecordings });
    // When: they are chosen in reverse order
    await click(getCheckbox("a2"));
    expect(getBarButton("Als Folgeaufnahmen markieren")).toBeUndefined();
    await click(getCheckbox("a1"));
    await click(getBarButton("Als Folgeaufnahmen markieren"));
    await act(settle);
    // Then
    expect(chainRecordings).toHaveBeenCalledExactlyOnceWith(["a1", "a2"]);
    expect(getBar()).toBeNull();
    expect(document.querySelector("[data-toast]")!.textContent).toMatch(
      /2 Aufnahmen als Folgeaufnahmen markiert: A-01, A-02\..*geordnet nach der Uhrzeit\..*Rückgängig/,
    );
  });

  it("separates recordings that are in one chain already, and says which have no time of day now", async () => {
    // Given: V-05 continues V-04
    const sources = sessionView.sources.map((source) =>
      source.id === "v5" ? { ...source, continuesSourceId: null, startPlainDateTimeMs: null } : source,
    );
    const { calls, addStep } = createHistoryCalls("Nicht mehr als Folgeaufnahmen markiert: V-04 bis V-05");
    const separateRecordings = vi.fn(async (_ids: string[]) => {
      addStep();
      return { ...sessionView, sources };
    });
    await openRoom({ ...calls, separateRecordings });
    // When
    await click(getCheckbox("v5"));
    await click(getCheckbox("v4"));
    expect(getBarButton("Als Folgeaufnahmen markieren")).toBeUndefined();
    await click(getBarButton("Nicht mehr als Folgeaufnahmen markieren"));
    await act(settle);
    // Then
    expect(separateRecordings).toHaveBeenCalledExactlyOnceWith(["v4", "v5"]);
    expect(document.querySelector("[data-toast]")!.textContent).toMatch(
      /2 Aufnahmen nicht mehr als Folgeaufnahmen markiert: V-04, V-05\..*Eine davon hat jetzt keine Uhrzeit\./,
    );
  });
});

describe("dragging the chosen files", () => {
  it("marks a drag from a chosen row as one of the chosen files", async () => {
    await openRoom();
    await click(getCheckbox("v1"));
    await click(getCheckbox("v2"));
    const data = await drag(getFileRow("v1"), "dragstart", []);
    expect(data.setData).toHaveBeenCalledWith(CHOSEN[0], "chosen");
    expect(count()).toBe("2 Dateien gewählt");
  });

  it("drags a row that is not chosen by itself, without choosing it first", async () => {
    // Given: another file is chosen
    await openRoom();
    await click(getCheckbox("v1"));
    expect(getFileRow("v2").getAttribute("draggable")).toBe("true");

    // When: the drag starts on a file that is not chosen
    const data = await drag(getFileRow("v2"), "dragstart", []);
    // Then: only that file goes along
    expect(data.setData).toHaveBeenCalledWith(CHOSEN[0], "chosen");
    expect(count()).toBe("1 Datei gewählt");
    expect(getCheckbox("v2").checked).toBe(true);
    expect(getCheckbox("v1").checked).toBe(false);
  });

  it("says on a device what letting go does, and moves the files there on the drop", async () => {
    // Given: two videos of the tripod's camera are chosen
    const moveSources = vi.fn(async (_ids: string[], _to: string | { newLabel: string }) => sessionView);
    await openRoom({ moveSources });
    await click(getCheckbox("v1"));
    await click(getCheckbox("v2"));

    // When: they are dragged over the recorder (the first device)
    await drag(getFileRow("v1"), "dragstart", []);
    await drag(getDevice(1), "dragover", CHOSEN);
    // Then
    expect(getDevice(1).textContent).toContain("Loslassen legt die 2 Videos zu diesem Gerät. Sie bekommen seine Uhr.");

    // When: dropped
    await drag(getDevice(1), "drop", CHOSEN);
    expect(moveSources).toHaveBeenCalledWith(["v1", "v2"], "recorder");
    expect(getBar()).toBeNull();
  });

  it("keeps the first three files of every device in view while files are dragged, and all when the drag ends", async () => {
    // Given: a video of the tripod camera (second device, four videos) and a photo of the photo camera (third device,
    // many photos) are chosen
    await openRoom();
    await click(getCheckbox("v1"));
    await click(getCheckbox("f14"));
    const getFilesInViewCount = (position: number) =>
      getDevice(position).querySelectorAll("tbody > tr:not([data-folded-away])").length;
    const getFoldedDevicePositions = () =>
      [1, 2, 3].filter((position) => getDevice(position).querySelector("table")!.closest("[inert]") !== null);
    expect(getFoldedDevicePositions()).toEqual([]);

    // When: the drag starts
    await drag(getFileRow("v1"), "dragstart", []);
    // Then: all devices fold, including those the files come from. A device with few files still shows them all; the
    // others say how many are hidden
    expect(getFoldedDevicePositions()).toEqual([1, 2, 3]);
    expect(getFilesInViewCount(1)).toBe(2);
    expect(getDevice(1).textContent).not.toContain("noch ");
    expect(getFilesInViewCount(2)).toBe(3);
    expect(getDevice(2).textContent).toContain("noch 1 Video");
    expect(getFilesInViewCount(3)).toBe(3);
    expect(getDevice(3).textContent).toContain("noch 3 Fotos");

    // When: the drag is given up
    await drag(getFileRow("v1"), "dragend", []);
    // Then: everything is as before
    expect(getFoldedDevicePositions()).toEqual([]);
    expect(document.querySelectorAll("tr[data-folded-away]")).toHaveLength(0);
    expect(getDevice(3).textContent).not.toMatch(/noch \d+ Fotos/);
  });

  it("keeps a dragged row in the document when it is folded away, so its drag can end", async () => {
    // Given: V-05, the fourth file of its device
    await openRoom();
    const draggedRow = getFileRow("v5");
    // When
    await drag(draggedRow, "dragstart", []);
    // Then
    expect(draggedRow.hasAttribute("data-folded-away")).toBe(true);
    expect(draggedRow.isConnected).toBe(true);
    await drag(draggedRow, "dragend", []);
    expect(draggedRow.hasAttribute("data-folded-away")).toBe(false);
  });

  it("folds the files without a device too, which are no place to drop files", async () => {
    // Given: the videos of the tripod camera belong to no device; their group comes last
    const sources = sessionView.sources.map((source) =>
      source.deviceId === "tripod" ? { ...source, deviceId: null, deviceLabel: "" } : source,
    );
    const allDevices = sessionView.allDevices.filter((device) => device.id !== "tripod");
    const moveSources = vi.fn(async (_ids: string[], _to: string | { newLabel: string }) => sessionView);
    await openRoom({ moveSources, getSession: async () => ({ ...sessionView, sources, allDevices }) });
    const groupWithoutDevice = document.querySelector('main section[aria-label="Ohne Gerät"]')!;
    // When
    await drag(getFileRow("v1"), "dragstart", []);
    // Then
    expect(groupWithoutDevice.textContent).toContain("noch 1 Video");
    await drag(groupWithoutDevice, "drop", CHOSEN);
    expect(moveSources).not.toHaveBeenCalled();
  });

  it("takes no drop before the pointer has moved away from where it took the file", async () => {
    // Given: another device ends up under the pointer when the devices fold
    const moveSources = vi.fn(async (_ids: string[], _to: string | { newLabel: string }) => sessionView);
    await openRoom({ moveSources });
    await drag(getFileRow("v1"), "dragstart", [], 400);
    // When: the pointer has hardly moved
    await drag(getDevice(1), "dragover", CHOSEN, 410);
    await drag(getDevice(1), "drop", CHOSEN, 410);
    // Then
    expect(getDevice(1).textContent).not.toContain("Loslassen");
    expect(moveSources).not.toHaveBeenCalled();

    // When: the pointer moves away within the file's own device, which accepts no drop, and comes back
    await drag(getDevice(2), "dragover", CHOSEN, 600);
    expect(getDevice(2).textContent).not.toContain("Loslassen");
    await drag(getDevice(1), "dragover", CHOSEN, 410);
    await drag(getDevice(1), "drop", CHOSEN, 410);
    // Then
    expect(moveSources).toHaveBeenCalledExactlyOnceWith(["v1"], "recorder");
  });

  it("takes back what letting go would do when the drag is given up over a device", async () => {
    // Given: a drag that hovers over the recorder
    await openRoom();
    await click(getCheckbox("v1"));
    await drag(getFileRow("v1"), "dragstart", []);
    await drag(getDevice(1), "dragover", CHOSEN);
    expect(getDevice(1).textContent).toContain("Loslassen legt die Datei zu diesem Gerät.");

    // When: Esc ends it, and the browser tells only the row
    await drag(getFileRow("v1"), "dragend", []);

    // Then: also when the next drag starts
    expect(getDevice(1).textContent).not.toContain("Loslassen");
    await drag(getFileRow("v1"), "dragstart", []);
    expect(getDevice(1).textContent).not.toContain("Loslassen");
  });

  it("unfolds the devices with the next move of the pointer when the browser never ended the drag", async () => {
    // Given
    await openRoom();
    await click(getCheckbox("v1"));
    await drag(getFileRow("v1"), "dragstart", []);
    expect(getDevice(1).querySelector("[inert]")).not.toBeNull();

    // When: no `dragend` came, and the pointer moves
    await act(async () => {
      window.dispatchEvent(new PointerEvent("pointermove", { bubbles: true }));
    });

    // Then
    expect(getDevice(1).querySelector("[inert]")).toBeNull();
  });

  it("scrolls the list back to where it was as the drag began, once the devices have unfolded", async () => {
    // Given: a list scrolled down; happy-dom lays nothing out, so its heights are given here
    await openRoom();
    const scrollArea = document.querySelector("main")!;
    scrollArea.style.overflowY = "auto";
    vi.spyOn(scrollArea, "scrollHeight", "get").mockReturnValue(2000);
    vi.spyOn(scrollArea, "clientHeight", "get").mockReturnValue(500);
    scrollArea.scrollTop = 338;
    await drag(getFileRow("v1"), "dragstart", []);

    // When: the folded list was shorter, and the drag ends
    scrollArea.scrollTop = 0;
    await drag(getFileRow("v1"), "dragend", []);

    // Then
    await vi.waitFor(() => expect(scrollArea.scrollTop).toBe(338));
  });

  it("leaves the list to the next drag when that begins before the devices have unfolded", async () => {
    // Given: a drag in a scrolled list ends, and the devices start to unfold
    await openRoom();
    const scrollArea = document.querySelector("main")!;
    scrollArea.style.overflowY = "auto";
    vi.spyOn(scrollArea, "scrollHeight", "get").mockReturnValue(2000);
    vi.spyOn(scrollArea, "clientHeight", "get").mockReturnValue(500);
    scrollArea.scrollTop = 338;
    await drag(getFileRow("v1"), "dragstart", []);
    const animationFrames: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => animationFrames.push(callback));
    await drag(getFileRow("v1"), "dragend", []);

    // When: the next drag starts before a frame was rendered, and the list is scrolled
    await drag(getFileRow("v1"), "dragstart", []);
    scrollArea.scrollTop = 120;
    for (const callback of animationFrames) callback(0);
    await act(settle);

    // Then
    expect(animationFrames.length).toBeGreaterThan(0);
    expect(scrollArea.scrollTop).toBe(120);
    vi.restoreAllMocks();
  });

  it("takes no drop on the device that holds all chosen files, and none of files from the system", async () => {
    const moveSources = vi.fn(async (_ids: string[], _to: string | { newLabel: string }) => sessionView);
    await openRoom({ moveSources });
    await click(getCheckbox("v1"));
    await drag(getDevice(2), "drop", CHOSEN);
    await drag(getDevice(1), "drop", ["Files"]);
    expect(moveSources).not.toHaveBeenCalled();
  });

  it("offers a place for a new device in the bar while files are dragged, and asks for its name on the drop", async () => {
    await openRoom();
    await click(getCheckbox("v1"));
    const getZone = () =>
      [...getBar()!.querySelectorAll("button")].find((button) => button.textContent.startsWith("Neues Gerät:"));
    expect(getZone()).toBeUndefined();

    // When: the chosen file is dragged
    await drag(getFileRow("v1"), "dragstart", []);
    // Then: the place for a new device stands in for the buttons
    expect(getBarButton("Aus dem Einsatz nehmen")).toBeUndefined();

    // When: dropped there
    await drag(getZone()!, "drop", CHOSEN);
    const dialog = document.querySelector("dialog[open]")!;
    expect(dialog.querySelector<HTMLInputElement>('input[type="radio"]:checked')).not.toBeNull();
    expect(dialog.querySelector('input:not([type="radio"])')).not.toBeNull();
  });

  it("brings the buttons back when a drag is given up", async () => {
    await openRoom();
    await click(getCheckbox("v1"));
    await drag(getFileRow("v1"), "dragstart", []);
    await drag(getFileRow("v1"), "dragend", []);
    expect(getBarButton("Aus dem Einsatz nehmen")).toBeDefined();
  });
});

function getSources(...ids: string[]) {
  return getChosenSources(sessionView, ids);
}

function getCheckbox(id: string) {
  return getFileRow(id).querySelector<HTMLInputElement>('input[type="checkbox"]')!;
}

function getFileRow(id: string) {
  return document.querySelector(`main #file-${id}`)!;
}

function count() {
  return getBar()?.querySelector("output")?.textContent;
}

function getBar() {
  return document.querySelector('main section[aria-label="Auswahl"]');
}

function getBarButton(text: string) {
  return [...getBar()!.querySelectorAll("button")].find((button) => button.textContent.startsWith(text));
}
/** Opens the room with one file of the session changed. */
function openRoomWithChangedFile(sourceId: string, changedFields: Partial<SourceView>) {
  const sources = sessionView.sources.map((source) =>
    source.id === sourceId ? { ...source, ...changedFields } : source,
  );
  return openRoom({ getSession: async () => ({ ...sessionView, sources }) });
}
function openRoom(calls: Parameters<typeof openApp>[2] = {}) {
  return openApp(ROOM, PROJECT, { getSession: async () => sessionView, ...calls });
}

/** Stands in for the history in the main process: once `addStep` is called, its latest step is `stepLabel`. */
function createHistoryCalls(stepLabel: string) {
  let serial = 0;
  return {
    addStep: () => void serial++,
    calls: { getHistoryState: async () => ({ undo: serial ? stepLabel : null, redo: null, serial }) },
  };
}

/** A click with Shift held, as the browser reports it to the box. */
function shiftClick(element: Element) {
  return fire(element, new MouseEvent("click", { bubbles: true, cancelable: true, shiftKey: true }));
}

/**
 * Fires a drag event of this kind with these data types, as the list does.
 *
 * @param pointerYPx Position of the pointer in the window. By default, a drag starts at the top and its later events
 *   are far away from there.
 */
async function drag(element: Element, kind: string, types: string[], pointerYPx = kind === "dragstart" ? 0 : 300) {
  const event = new MouseEvent(kind, { bubbles: true, cancelable: true, clientX: 0, clientY: pointerYPx });
  // A drag from the system carries files; the drags here carry none.
  const data = { types, files: [], setData: vi.fn(), setDragImage: vi.fn(), effectAllowed: "", dropEffect: "" };
  Object.defineProperty(event, "dataTransfer", { value: data });
  await fire(element, event);
  return data;
}

/** A device's sheet by its place in the list, counted from 1; the bar of chosen files is no device. */
function getDevice(position: number) {
  return [...document.querySelectorAll("main section")].filter((section) => section !== getBar())[position - 1]!;
}

/** Presses F outside a text field. */
function pressF() {
  return press({ key: "f", code: "KeyF" });
}

/** The sentences of the messages at the upper edge of the page. */
function getToastTexts() {
  return [...document.querySelectorAll("[data-toast] p")].map((sentence) => sentence.textContent);
}

/** The heading of the file in the lightbox; `undefined` while none is. */
function getLightboxHeading() {
  return document.querySelector("dialog[open] h1")?.textContent;
}
