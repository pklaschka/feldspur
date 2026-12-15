// @vitest-environment happy-dom
/**
 * Room “Zeitachse”, the sidebar of the selected file (`apps/desktop/src/renderer/rooms/timeline/FileInspector.tsx`):
 * where the file lies and why, its time evidence with a switch per line, and the original file.
 */
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { SourceRow } from "../src/shared/api.ts";
import { PROJECT, SESSION_ID, VIEW } from "../src/renderer/gallery/fixtures.ts";
import { VIEW_WITH_EVIDENCE } from "../src/renderer/gallery/timeline-inspector.tsx";
import { resetRoomStores } from "../src/renderer/platform/index.ts";
import {
  findBasisFile,
  getEvidenceInListOrder,
  getEvidenceTimes,
} from "../src/renderer/rooms/timeline/fileInspector.ts";
import { click, closeApps, getToasts, openApp, settleAfter } from "./shell-app.tsx";

const ROOM = `/session/${SESSION_ID}/timeline`;
const VIDEO = VIEW_WITH_EVIDENCE.rows.find((source) => source.id === "v2")!;
const [METADATA, SPOKEN] = VIDEO.evidence as [SourceRow["evidence"][number], SourceRow["evidence"][number]];

describe("what the sidebar says about a file", () => {
  it("states the time a device showed and how far its clock runs ahead", () => {
    // Given: the tripod camera runs 2:47 ahead
    // When: its metadata are put in words
    const evidenceTimes = getEvidenceTimes(METADATA)!;

    // Then: the device showed 2:47 more than it was; an announced time is true already
    expect(evidenceTimes.deviceClockOffsetMs).toBe(167_000);
    expect(evidenceTimes.observedPlainDateTimeMs).toBe(VIDEO.startPlainDateTimeMs! + 167_000);
    expect(getEvidenceTimes(SPOKEN)!.deviceClockOffsetMs).toBe(0);
    expect(getEvidenceTimes({ ...METADATA, compare: null })).toBeNull();
  });

  it("lists the evidence the place rests on first and leaves the others where they are, switched off or not", () => {
    // Given: switched-off evidence before switched-on evidence, the chosen one last
    const enabled = { ...SPOKEN, id: "enabled", enabled: true };

    // When: they are put in the order of the list
    const evidence = getEvidenceInListOrder([SPOKEN, enabled, METADATA]);

    // Then: only the chosen one moved, so a line does not jump away when its switch is pressed
    expect(evidence.map((item) => item.id)).toEqual([METADATA.id, SPOKEN.id, "enabled"]);
  });

  it("finds the recording a follow-up recording hangs on", () => {
    // Given: a recording that continues the first video
    const followUp: SourceRow = { ...VIDEO, basisKind: "follows", continuesSourceId: "v1" };

    // Then: it hangs on that video; a recording with its own time hangs on none
    expect(findBasisFile(followUp, VIEW.rows)?.id).toBe("v1");
    expect(findBasisFile(VIDEO, VIEW.rows)).toBeNull();
  });
});

describe("the sidebar of the selected file", () => {
  afterEach(() => {
    closeApps();
    resetRoomStores();
  });

  const getInspector = () => document.querySelector('aside[aria-label="Ausgewählte Datei"]');
  const getSwitches = () => [...getInspector()!.querySelectorAll<HTMLInputElement>('input[role="switch"]')];
  const getSession = async () => VIEW_WITH_EVIDENCE;

  it("stays away while no file is selected", async () => {
    // When: the room opens without a selected file
    await openApp(ROOM, PROJECT, { getSession });

    // Then: there is no sidebar
    expect(getInspector()).toBeNull();
  });

  it("names the file, where it lies, why, and what its evidence states", async () => {
    // When: the address selects the second video
    await openApp(`${ROOM}?source=v2`, PROJECT, { getSession });

    // Then: the sidebar names it and says where it lies, why, and what each piece of evidence states
    const inspector = getInspector()!;
    expect(inspector.querySelector("h2")!.textContent).toBe(VIDEO.fileName);
    expect(inspector.textContent).toContain("Kamera Stativ ·");
    expect(inspector.textContent).toContain("sicher · ± 1 Sek.");
    expect(inspector.textContent).toContain("Die Uhrzeit steht in den Metadaten der Datei.");
    const lines = [...inspector.querySelectorAll("li")].map((line) => line.textContent);
    expect(lines[0]).toContain("Metadaten");
    expect(lines[0]).toContain("es geht 2:47 vor");
    expect(lines[0]).toContain("gilt");
    expect(lines[1]).toContain("Angesagte Uhrzeit");
    expect(lines[1]).toContain("aus");
    expect(getSwitches().map((input) => input.checked)).toEqual([true, false]);
  });

  it("switches a piece of evidence on, and says so when that fails", async () => {
    // Given: the first change is stored, the second fails
    const setEvidenceEnabled = vi
      .fn()
      .mockResolvedValueOnce(VIEW_WITH_EVIDENCE)
      .mockRejectedValueOnce(new Error("not stored"));
    await openApp(`${ROOM}?source=v2`, PROJECT, { getSession, setEvidenceEnabled });

    // When: the announced time is switched on
    await click(getSwitches()[1]);

    // Then: the room asks to store that
    expect(setEvidenceEnabled).toHaveBeenCalledExactlyOnceWith(SPOKEN.id, true);

    // When: the next change fails
    await click(getSwitches()[0]);

    // Then: it asked, and a message says the change failed
    expect(setEvidenceEnabled).toHaveBeenLastCalledWith(METADATA.id, false);
    expect(getToasts().length).toBeGreaterThan(0);
  });

  it("says how the original stands and closes with its button, which unselects the file", async () => {
    // Given: the sidebar of the second video, with a further parameter in the address
    const { history } = await openApp(`${ROOM}?source=v2&episode=1`, PROJECT, { getSession });
    expect(getInspector()!.querySelector("summary")!.textContent).toContain("Original unverändert");

    // When: its closing button is pressed
    await click(getInspector()!.querySelector('button[aria-label="Schließen"]'));

    // Then: the sidebar is gone, the file unselected, the rest of the address kept
    expect(getInspector()).toBeNull();
    expect(history.location.search).not.toContain("source");
    expect(history.location.search).toContain("episode=1");
    // And: the focus is back on the video's item on the axis, not lost with the button
    expect(document.activeElement?.getAttribute("data-item-id")).toBe("v2");
  });

  it("says that a file without evidence has none", async () => {
    // When: the first video of the fixture carries no evidence
    await openApp(`${ROOM}?source=v1`, PROJECT, { getSession });

    // Then: the list says so
    expect(getInspector()!.textContent).toContain("Für diese Datei nennt nichts eine Uhrzeit.");
  });

  it("says that a diary page lies by its entries, not that nothing names a time", async () => {
    // When: the address selects a diary page, which has no evidence of its own
    await openApp(`${ROOM}?source=t1`, PROJECT, { getSession });

    // Then: the list says where its place comes from
    expect(getInspector()!.textContent).toContain("Eine Tagebuchseite liegt nach den Uhrzeiten ihrer Einträge.");
  });

  it("leaves the focus on the axis when an item there opens the sidebar", async () => {
    // Given: the room without a selected file, the focus on the second video's item
    await openApp(ROOM, PROJECT, { getSession });
    const item = document.querySelector<HTMLElement>('[data-item-id="v2"]')!;
    await settleAfter(() => item.focus());

    // When: the item is selected
    await click(item);

    // Then: the sidebar is there, and the focus stays on the item
    expect(getInspector()).not.toBeNull();
    expect(document.activeElement).toBe(item);
  });
});
