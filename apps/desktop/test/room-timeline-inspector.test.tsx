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
  getEvidenceStatement,
} from "../src/renderer/rooms/timeline/fileInspector.ts";
import { click, closeApps, getToasts, openApp } from "./shell-app.tsx";

const ROOM = `/session/${SESSION_ID}/timeline`;
const VIDEO = VIEW_WITH_EVIDENCE.rows.find((row) => row.id === "v2")!;
const [METADATA, SPOKEN] = VIDEO.evidence as [SourceRow["evidence"][number], SourceRow["evidence"][number]];

describe("what the sidebar says about a file", () => {
  it("states the time a device showed and how far its clock runs ahead", () => {
    // Given: the tripod camera runs 2:47 ahead
    // When
    const statement = getEvidenceStatement(METADATA)!;

    // Then
    expect(statement.deviceClockOffsetMs).toBe(167_000);
    expect(statement.statedPlainDateTimeMs).toBe(VIDEO.startPlainDateTimeMs! + 167_000);
    expect(getEvidenceStatement(SPOKEN)!.deviceClockOffsetMs).toBe(0);
    expect(getEvidenceStatement({ ...METADATA, compare: null })).toBeNull();
  });

  it("lists the evidence the place rests on first, switched-off evidence last", () => {
    // Given
    const enabled = { ...SPOKEN, id: "enabled", enabled: true };

    // When
    const evidence = getEvidenceInListOrder([SPOKEN, enabled, METADATA]);

    // Then
    expect(evidence.map((item) => item.id)).toEqual([METADATA.id, "enabled", SPOKEN.id]);
  });

  it("finds the recording a follow-up recording hangs on", () => {
    // Given
    const followUp: SourceRow = { ...VIDEO, basisKind: "follows", continuesSourceId: "v1" };

    // Then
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
    // When
    await openApp(ROOM, PROJECT, { getSession });

    // Then
    expect(getInspector()).toBeNull();
  });

  it("names the file, where it lies, why, and what its evidence states", async () => {
    // When
    await openApp(`${ROOM}?source=v2`, PROJECT, { getSession });

    // Then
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
    // Given
    const setEvidenceEnabled = vi
      .fn()
      .mockResolvedValueOnce(VIEW_WITH_EVIDENCE)
      .mockRejectedValueOnce(new Error("not stored"));
    await openApp(`${ROOM}?source=v2`, PROJECT, { getSession, setEvidenceEnabled });

    // When
    await click(getSwitches()[1]);

    // Then
    expect(setEvidenceEnabled).toHaveBeenCalledExactlyOnceWith(SPOKEN.id, true);

    // When: the next change fails
    await click(getSwitches()[0]);

    // Then
    expect(setEvidenceEnabled).toHaveBeenLastCalledWith(METADATA.id, false);
    expect(getToasts().length).toBeGreaterThan(0);
  });

  it("says how the original stands and closes with its button, which unselects the file", async () => {
    // Given
    const { history } = await openApp(`${ROOM}?source=v2`, PROJECT, { getSession });
    expect(getInspector()!.querySelector("summary")!.textContent).toContain("Original unverändert");

    // When
    await click(getInspector()!.querySelector('button[aria-label="Schließen"]'));

    // Then
    expect(getInspector()).toBeNull();
    expect(history.location.search).not.toContain("source");
  });

  it("says that a file without evidence has none", async () => {
    // When: the first video of the fixture carries no evidence
    await openApp(`${ROOM}?source=v1`, PROJECT, { getSession });

    // Then
    expect(getInspector()!.textContent).toContain("Für diese Datei nennt nichts eine Uhrzeit.");
  });
});
