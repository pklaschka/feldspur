// @vitest-environment happy-dom
/**
 * The tags over the picture of the preview (`rooms/preview/embeddedViewer/page/montageStage.ts`): the time of day, the
 * montage ID, the recording in each cell, and what the stage says where no picture runs.
 */
import { afterEach, describe, expect, it } from "vite-plus/test";
import { toPlainDateTimeMs } from "@feldspur/core/time";
import { DEFAULT_FORMAT } from "@feldspur/media/layout";
import type { MontagePreview, MontagePreviewMedia, MontagePreviewShot } from "../../../../src/shared/api/index.ts";
import { getMontageMomentAt } from "../../../../src/renderer/rooms/preview/embeddedViewer/page/montageMoment.ts";
import {
  formatRecordingTag,
  MontageStage,
} from "../../../../src/renderer/rooms/preview/embeddedViewer/page/montageStage.ts";

const STAND_CAMERA = createMontagePreviewMedia("C0002", "V-02 Kamera Stativ", "video");
const PHONE = createMontagePreviewMedia("PXL_1", "V-03 Handy Testperson A", "video");
/** Three more videos at the same time as the two above: the fifth has no cell any more. */
const FURTHER_VIDEOS = [
  createMontagePreviewMedia("C0101", "V-04 Kamera Eingang", "video"),
  createMontagePreviewMedia("C0102", "V-05 Kamera Brunnen", "video"),
  createMontagePreviewMedia("C0103", "V-06 Handy Testperson B", "video"),
];
const RECORDER = createMontagePreviewMedia("ZOOM0001", "A-01 Audiorekorder ZOOM", "audio");

/**
 * One video, then two side by side, then only sound, then the card of a skipped gap, then nothing at all, then five
 * videos.
 */
const MONTAGE_PREVIEW: MontagePreview = {
  format: DEFAULT_FORMAT,
  durationMs: 60_000,
  header: { title: "Wochenmarkt", montageId: "FS-53SQ-NM6H", montageModeLabel: "Episoden", timeZone: "Europe/Berlin" },
  isDateUnknown: false,
  shots: [
    createShot({ fromMontageMs: 0, toMontageMs: 10_000, videos: [STAND_CAMERA], audios: [RECORDER, STAND_CAMERA] }),
    createShot({ fromMontageMs: 10_000, toMontageMs: 20_000, videos: [STAND_CAMERA, PHONE], audios: [RECORDER] }),
    createShot({ fromMontageMs: 20_000, toMontageMs: 30_000, audios: [RECORDER] }),
    createShot({
      fromMontageMs: 30_000,
      toMontageMs: 33_000,
      kind: "card",
      title: "Zwischenzeit übersprungen",
      body: "10:58:00–11:40:00\n42:00 ohne Episode. Prüfhinweis: laut um 11:02:03, 11:05:00",
      startPlainDateTimeMs: toPlainDateTimeMs(Temporal.PlainDateTime.from("2026-09-14T10:58:00")),
    }),
    createShot({ fromMontageMs: 33_000, toMontageMs: 50_000, kind: "gap" }),
    createShot({
      fromMontageMs: 50_000,
      toMontageMs: 60_000,
      videos: [STAND_CAMERA, PHONE, ...FURTHER_VIDEOS.slice(0, 2)],
      audios: [RECORDER, STAND_CAMERA, PHONE, ...FURTHER_VIDEOS],
    }),
  ],
};

afterEach(() => {
  document.body.innerHTML = "";
});

describe("tags over the picture of the preview", () => {
  it("writes short label and device of a recording as the design does", () => {
    expect(formatRecordingTag("V-02 Kamera Stativ")).toBe("V-02 · Kamera Stativ");
    expect(formatRecordingTag("V-02")).toBe("V-02");
  });

  it("shows the time of day, the montage ID with its explanation and the recording of the running video", () => {
    showStageAt(7400);
    expect(getTexts(".stage-plain-time-tag")).toEqual(["14.09.2026, 10:41:07\u00a0Uhr MESZ"]);
    const montageIdTag = document.querySelector<HTMLElement>(".stage-montage-id-tag")!;
    expect(montageIdTag.textContent).toBe("FS-53SQ-NM6H");
    expect(montageIdTag.title).toMatch(/^Die ersten beiden Blöcke der Montage-ID stehen in jedem Bild des Videos\./);
    expect(montageIdTag.getAttribute("aria-description")).toBe(montageIdTag.title);
    // The recorder runs too, but only the picture's recording is named: its sound belongs to the time line
    expect(getTexts(".stage-recording-tag")).toEqual(["V-02 · Kamera Stativ"]);
    expect(document.querySelector(".stage-message")).toBeNull();
  });

  it("names the time zone of the session, by its distance to world time where German has no short form", () => {
    const stageElement = document.createElement("div");
    const montageStage = new MontageStage(stageElement, {
      ...MONTAGE_PREVIEW,
      header: { ...MONTAGE_PREVIEW.header, timeZone: "Asia/Kolkata" },
    });
    montageStage.show(getMontageMomentAt(MONTAGE_PREVIEW, 0), 0, () => null);
    expect(stageElement.querySelector(".stage-plain-time-tag")!.textContent).toBe(
      "14.09.2026, 10:41:00\u00a0Uhr GMT+5:30",
    );
  });

  it("names no day while nobody knows the session's", () => {
    const stageElement = document.createElement("div");
    const montageStage = new MontageStage(stageElement, { ...MONTAGE_PREVIEW, isDateUnknown: true });
    montageStage.show(getMontageMomentAt(MONTAGE_PREVIEW, 0), 0, () => null);
    expect(stageElement.querySelector(".stage-plain-time-tag")!.textContent).toBe("10:41:00\u00a0Uhr");
  });

  it("moves the time of day on without building the tags of the shot anew", () => {
    const montageStage = showStageAt(1000);
    const recordingTag = document.querySelector(".stage-recording-tag");
    showStageAt(2000, montageStage);
    expect(getTexts(".stage-plain-time-tag")).toEqual(["14.09.2026, 10:41:02\u00a0Uhr MESZ"]);
    expect(document.querySelector(".stage-recording-tag")).toBe(recordingTag);
  });

  it("gives each of several cells the tag of its recording, the cells side by side over the whole picture", () => {
    showStageAt(12_000);
    expect(getTexts(".stage-cell .stage-recording-tag")).toEqual(["V-02 · Kamera Stativ", "V-03 · Handy Testperson A"]);
    const cells = [...document.querySelectorAll<HTMLElement>(".stage-cell")];
    expect(cells.map((cell) => [cell.style.left, cell.style.width])).toEqual([
      ["0%", "50%"],
      ["50%", "50%"],
    ]);
  });

  it("lets one video fill the whole picture: the preview has no bars above and below", () => {
    expect(createStage().getVideoCells(1)).toEqual([
      { leftPercent: 0, topPercent: 0, widthPercent: 100, heightPercent: 100 },
    ]);
  });

  it("says in the cell that its original is not at its place, and still names the recording", () => {
    showStageAt(12_000, createStage(), "PXL_1");
    const cells = [...document.querySelectorAll(".stage-cell")];
    expect(cells[0]!.querySelector(".stage-notice")).toBeNull();
    expect(cells[1]!.querySelector(".stage-notice")!.textContent).toBe("Original fehlt: PXL_1.MP4");
    expect(cells[1]!.querySelector(".stage-recording-tag")!.textContent).toBe("V-03 · Handy Testperson A");
  });

  it("names the videos that find no cell, and only while there are some", () => {
    const montageStage = showStageAt(55_000);
    expect(document.querySelectorAll(".stage-cell")).toHaveLength(4);
    expect(getTexts(".stage-videos-without-cell-tag")).toEqual(["Nicht im Bild: V-06"]);
    expect(document.querySelector(".stage-videos-without-cell-tag")!.getAttribute("aria-description")).toBe(
      "Das Bild zeigt höchstens 4 Videos zugleich. Von den übrigen läuft nur der Ton.",
    );
    showStageAt(12_000, montageStage);
    expect(document.querySelector(".stage-videos-without-cell-tag")).toBeNull();
  });

  it("says “Nur Ton” while only sound runs, with the recordings that sound", () => {
    showStageAt(25_000);
    expect(getTexts(".stage-message-title")).toEqual(["Nur Ton"]);
    expect(getTexts(".stage-recordings .stage-recording-tag")).toEqual(["A-01 · Audiorekorder ZOOM"]);
  });

  it("shows the card of a skipped gap with its text, the time of day standing at about its start", () => {
    showStageAt(32_000);
    expect(getTexts(".stage-plain-time-tag")).toEqual(["14.09.2026, ≈ 10:58\u00a0Uhr MESZ"]);
    expect(getTexts(".stage-message-title")).toEqual(["Zwischenzeit übersprungen"]);
    expect(getTexts(".stage-message-text")).toEqual([
      "10:58:00–11:40:00\u00a0Uhr\n42:00 ohne Episode. Prüfhinweis: laut um 11:02:03, 11:05:00\u00a0Uhr",
    ]);
    expect(document.querySelector(".stage-recording-tag")).toBeNull();
  });

  it("says that no recording runs where there is none", () => {
    showStageAt(40_000);
    expect(getTexts(".stage-message-title")).toEqual(["Keine Aufnahme an dieser Stelle"]);
    expect(document.querySelector(".stage-recording-tag")).toBeNull();
  });
});

describe("a montage that runs past midnight", () => {
  it("shows the day the moment belongs to, before and after midnight", () => {
    // Given: ten seconds before midnight the first shot begins, ten seconds after it the second one ends
    const startPlainDateTimeMs = toPlainDateTimeMs(Temporal.PlainDateTime.from("2026-12-22T23:59:50"));
    const montagePreview: MontagePreview = {
      ...MONTAGE_PREVIEW,
      durationMs: 20_000,
      shots: [
        createShot({ fromMontageMs: 0, toMontageMs: 10_000, videos: [STAND_CAMERA], startPlainDateTimeMs }),
        createShot({
          fromMontageMs: 10_000,
          toMontageMs: 20_000,
          videos: [STAND_CAMERA],
          startPlainDateTimeMs: startPlainDateTimeMs + 10_000,
        }),
      ],
    };
    const stageElement = document.createElement("div");
    const montageStage = new MontageStage(stageElement, montagePreview);
    const readPlainTimeTagAt = (montageMs: number) => {
      montageStage.show(getMontageMomentAt(montagePreview, montageMs), montageMs, () => null);
      return stageElement.querySelector(".stage-plain-time-tag")!.textContent;
    };
    // Then
    expect(readPlainTimeTagAt(5000)).toBe("22.12.2026, 23:59:55\u00a0Uhr MEZ");
    expect(readPlainTimeTagAt(11_000)).toBe("23.12.2026, 00:00:01\u00a0Uhr MEZ");
  });
});

function createMontagePreviewMedia(
  sourceId: string,
  label: string,
  kind: MontagePreviewMedia["sourceKind"],
): MontagePreviewMedia {
  return {
    sourceId,
    label,
    sourceKind: kind,
    fileName: `${sourceId}.${kind === "video" ? "MP4" : "WAV"}`,
    fromMediaMs: 0,
  };
}

function createShot(
  shot: Partial<MontagePreviewShot> & Pick<MontagePreviewShot, "fromMontageMs" | "toMontageMs">,
): MontagePreviewShot {
  return {
    kind: "episode",
    startPlainDateTimeMs: toPlainDateTimeMs(Temporal.PlainDateTime.from("2026-09-14T10:41:00")) + shot.fromMontageMs,
    title: "Episode 1",
    body: "",
    videos: [],
    audios: [],
    ...shot,
  };
}

/** The stage at a position of the montage; `missingSourceId` names an original that is not at its place. */
function showStageAt(montageMs: number, montageStage = createStage(), missingSourceId = "") {
  montageStage.show(getMontageMomentAt(MONTAGE_PREVIEW, montageMs), montageMs, (sourceId) =>
    sourceId === missingSourceId ? "missing" : null,
  );
  return montageStage;
}

function createStage(): MontageStage {
  const stageElement = document.createElement("div");
  document.body.append(stageElement);
  return new MontageStage(stageElement, MONTAGE_PREVIEW);
}

function getTexts(selector: string) {
  return [...document.querySelectorAll(selector)].map((element) => element.textContent);
}
