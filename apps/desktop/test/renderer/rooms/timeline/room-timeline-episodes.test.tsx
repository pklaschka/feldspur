// @vitest-environment happy-dom
/**
 * The row “Episoden” of the room “Zeitachse” while sound tracks are not measured yet: it says what is missing, measures
 * every file with one button, shows how far it is, and then shows the episodes without another click.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { toWire, type WireError } from "@feldspur/core/errors";
import { createFailure } from "../../../../src/renderer/gallery/errors.tsx";
import { PROJECT, SESSION_ID, SESSION_VIEW } from "../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { setLocale } from "../../../../src/renderer/i18n/index.ts";
import { resetRoomStores } from "../../../../src/renderer/platform/index.ts";
import type { SessionView, VolumeLevelsMeasurement } from "../../../../src/shared/api/index.ts";
import { click, closeApps, getToasts, openApp, settleAfter } from "../../shell/shell-app.tsx";

beforeEach(() => setLocale("de"));
afterEach(() => {
  closeApps();
  resetRoomStores();
});

const VIEW_BEFORE: SessionView = {
  ...SESSION_VIEW,
  session: { ...SESSION_VIEW.session, episodes: true },
  episodes: null,
  gaps: [],
  analyzedCount: 0,
};
const VIEW_AFTER: SessionView = {
  ...VIEW_BEFORE,
  analyzedCount: SESSION_VIEW.recordingWithSoundCount,
  episodes: [
    {
      index: 1,
      startPlainDateTimeMs: Date.UTC(2026, 8, 14, 9, 0),
      endPlainDateTimeMs: Date.UTC(2026, 8, 14, 10, 0),
      sourceLabels: ["V-01"],
    },
  ],
};

describe("the row “Episoden” before the sound tracks are measured", () => {
  it("measures every file, says how far it is, and then shows the episodes", async () => {
    // Given
    const { measureVolumeLevels, finish, tellProgress } = await openTimeline();
    expect(getMain().textContent).toContain("Für die Episoden misst Feldspur zuerst alle Tonspuren.");

    // When
    await clickMeasureButton();

    // Then: it measures this session and says where it is
    expect(measureVolumeLevels).toHaveBeenCalledExactlyOnceWith(SESSION_ID);
    expect(getMeasureButton()).toBeUndefined();
    await tellProgress({ sessionId: SESSION_ID, done: 1, total: 3, fileName: "zoom.wav" });
    expect(getMain().querySelector("progress")!.value).toBeCloseTo(1 / 3);
    expect(getMain().textContent).toContain("Aufnahme 2 von 3 · zoom.wav");

    // When: it is done, then: the episodes are there without another click
    await finish({ sessionView: VIEW_AFTER, failed: null });
    expect(getMain().querySelector("progress")).toBeNull();
    expect(getMain().textContent).not.toContain("Für die Episoden misst");
    expect(getMain().querySelector('ul > li > [aria-label*="Episode 1"]')).not.toBeNull();
    // And: the minimap above the tracks marks it too
    expect(getMain().querySelectorAll('[class*="minimap" i] [class*="episode"]')).toHaveLength(1);
    expect(getToasts()).toEqual([]);
    expect(document.activeElement?.textContent).toBe("Episoden");
    // And: the heading that has the focus names the row
    expect(document.activeElement!.closest("section")!.getAttribute("aria-labelledby")).toBe(
      document.activeElement!.id,
    );
  });

  it.each`
    unmeasuredCount | sentence
    ${1}            | ${`Eine von ${SESSION_VIEW.recordingWithSoundCount} Aufnahmen ist noch nicht gemessen. Die Episoden können sich noch ändern.`}
    ${2}            | ${`2 von ${SESSION_VIEW.recordingWithSoundCount} Aufnahmen sind noch nicht gemessen. Die Episoden können sich noch ändern.`}
  `(
    "still offers to measure below the episodes while $unmeasuredCount recordings are missing",
    async ({ unmeasuredCount, sentence }: { unmeasuredCount: number; sentence: string }) => {
      // Given: some recordings are measured, so there are episodes already
      const { measureVolumeLevels, finish } = await openTimeline({
        ...VIEW_AFTER,
        analyzedCount: SESSION_VIEW.recordingWithSoundCount - unmeasuredCount,
      });
      expect(getMain().querySelector('[aria-label*="Episode 1"]')).not.toBeNull();
      expect(getMain().textContent).toContain(sentence);
      // When: the rest is measured, then: the offer goes, the episodes stay
      await clickMeasureButton();
      expect(measureVolumeLevels).toHaveBeenCalledExactlyOnceWith(SESSION_ID);
      await finish({ sessionView: VIEW_AFTER, failed: null });
      expect(getMeasureButton()).toBeUndefined();
      expect(getMain().textContent).not.toContain("noch nicht gemessen");
      expect(getMain().querySelector('[aria-label*="Episode 1"]')).not.toBeNull();
      expect(document.activeElement?.textContent).toBe("Episoden");
    },
  );

  it("leaves the focus alone when the person went on working elsewhere while it measured", async () => {
    // Given: measuring runs, and the focus has moved on to another control of the room
    const { finish } = await openTimeline();
    await clickMeasureButton();
    const otherControl = [...getMain().querySelectorAll<HTMLElement>("button, input")].find(
      (control) => !control.matches("[data-measure-all]"),
    )!;
    otherControl.focus();
    expect(document.activeElement).toBe(otherControl);

    // When: it is done
    await finish({ sessionView: VIEW_AFTER, failed: null });

    // Then: the episodes are there, and the focus stayed where the person works
    expect(getMain().querySelector('[aria-label*="Episode 1"]')).not.toBeNull();
    expect(document.activeElement).toBe(otherControl);
  });

  it("keeps the offer, and the focus on it, when a file could not be read although there are episodes", async () => {
    const { finish } = await openTimeline();
    const measureButton = getMeasureButton()!;
    measureButton.focus();
    await click(measureButton);
    const failed = toWire(createFailure("main/ipc/sync.volumeLevelsNotMeasured", "outside", { count: 1, total: 2 }));
    await finish({ sessionView: { ...VIEW_AFTER, analyzedCount: SESSION_VIEW.recordingWithSoundCount - 1 }, failed });
    expect(getMeasureButton()).toBeDefined();
    expect(document.activeElement).toBe(getMeasureButton());
  });

  it("says which files could not be read also when the others brought the episodes", async () => {
    const { finish } = await openTimeline();
    await click(getMeasureButton());
    const failed = toWire(createFailure("main/ipc/sync.volumeLevelsNotMeasured", "outside", { count: 1, total: 2 }));
    await finish({ sessionView: VIEW_AFTER, failed });
    expect(getToasts()).toEqual([expect.stringContaining("Eine von 2 Aufnahmen ließ sich nicht messen.")]);
  });

  it("says which files could not be read, and offers to measure again", async () => {
    const { finish } = await openTimeline();
    await click(getMeasureButton());
    const failed = toWire(createFailure("main/ipc/sync.volumeLevelsNotMeasured", "outside", { count: 1, total: 2 }));
    await finish({ sessionView: VIEW_BEFORE, failed });
    expect(getToasts()).toEqual([expect.stringContaining("Eine von 2 Aufnahmen ließ sich nicht messen.")]);
    expect(getMeasureButton()).toBeDefined();
  });

  it("offers nothing to measure in a session without recordings", async () => {
    await openTimeline({
      ...VIEW_BEFORE,
      sources: SESSION_VIEW.sources.filter((source) => source.sourceKind !== "audio" && source.sourceKind !== "video"),
    });
    expect(getMain().textContent).toContain("Episoden entstehen aus Ton- und Videoaufnahmen.");
    expect(getMeasureButton()).toBeUndefined();
  });
});

/** Clicks “Alle Dateien messen” as a person does: the button takes the focus, which `click()` alone does not move. */
async function clickMeasureButton() {
  getMeasureButton()?.focus();
  await click(getMeasureButton());
}

function getMeasureButton() {
  return [...getMain().querySelectorAll("button")].find((button) => button.textContent === "Alle Dateien messen");
}

function getMain() {
  return document.querySelector("main")!;
}

/** Opens the time axis with a measurement that ends and reports when the test says so. */
async function openTimeline(sessionView = VIEW_BEFORE) {
  let finish: (reply: { sessionView: SessionView; failed: WireError | null }) => void = () => {};
  let tellProgress: (measurement: VolumeLevelsMeasurement) => void = () => {};
  const measureVolumeLevels = vi.fn(
    () =>
      new Promise<{ sessionView: SessionView; failed: WireError | null }>((resolve) => {
        finish = resolve;
      }),
  );
  await openApp(`/session/${SESSION_ID}/timeline`, PROJECT, {
    getSession: async () => sessionView,
    measureVolumeLevels,
    onVolumeLevelsMeasurement: (listener) => {
      tellProgress = listener;
      return () => {};
    },
  });
  return {
    measureVolumeLevels,
    finish: (reply: Parameters<typeof finish>[0]) => settleAfter(() => finish(reply)),
    tellProgress: (measurement: VolumeLevelsMeasurement) => settleAfter(() => tellProgress(measurement)),
  };
}
