/**
 * The stage of the montage player: the cells the videos run in, and the tags over the picture (design: `.frame .tag`):
 * day, time of day and time zone at the top left, the montage ID at the top right, and at the bottom left of each cell
 * the recording that runs there. Videos beyond the last cell, which are only heard, are named where the cells meet. Where no picture
 * runs, the stage says why in the same words everywhere: only sound, the card of a skipped gap, an original that is
 * not at its place or does not play.
 *
 * The tags are elements of the page, not part of the picture: they keep one size for reading, however large the
 * picture is, also in full screen. Their look stands in `stageTags.css`.
 */
import { convertPlainDateTimeMsToEpochMs, toPlainTimeString, type PlainDateTimeMs } from "@feldspur/core/time";
import { getMontageLayout, getVideoTiles, MAX_TILES, type Box, type MontageLayout } from "@feldspur/media/layout";
import type { MontagePreview, MontagePreviewMedia, MontagePreviewShot } from "../../../../../shared/api.ts";
import { getOverlayFrameAt } from "../../../../montage/index.ts";
import { ORIGINAL_PROBLEMS, type OriginalProblem, type StageCell } from "./montageMediaElements.ts";
import type { MontageMoment } from "./montageMoment.ts";

/** What the tag of the montage ID explains (design: its `title`). */
const MONTAGE_ID_EXPLANATION =
  "Die ersten beiden Blöcke der Montage-ID stehen in jedem Bild des Videos. Der dritte Block gehört zum Text des Einsatztranskripts.";

/** What the tag of the videos without a cell explains. */
const VIDEOS_WITHOUT_CELL_EXPLANATION = `Das Bild zeigt höchstens ${MAX_TILES} Videos zugleich. Von den übrigen läuft nur der Ton.`;

/**
 * “V-02 · Kamera Stativ”: short label and device of a recording, as the design writes them. `MontagePreviewMedia.label`
 * carries both with a space between (“V-02 Kamera Stativ”); a short label has no space of its own.
 */
export function formatRecordingTag(montagePreviewMediaLabel: string): string {
  const [shortLabel = "", ...deviceWords] = montagePreviewMediaLabel.split(" ");
  return deviceWords.length > 0 ? `${shortLabel} · ${deviceWords.join(" ")}` : shortLabel;
}

/**
 * Gives the function that writes when a moment is: “14.09.2026, 10:41:07 MESZ”. The day and the time zone always stand
 * beside the time of day, so every picture of the montage says by itself when it was; the zone in the short form German
 * has for it at that moment (“MEZ”, “MESZ”), otherwise as the distance to world time (“GMT-5”).
 */
function createMomentFormatter(timeZone: string): (plainDateTimeMs: PlainDateTimeMs, plainTimeText: string) => string {
  const dateTimeFormat = new Intl.DateTimeFormat("de", {
    timeZone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZoneName: "short",
  });
  return (plainDateTimeMs, plainTimeText) => {
    const dateTimeParts = dateTimeFormat.formatToParts(convertPlainDateTimeMsToEpochMs(plainDateTimeMs, timeZone));
    const getPart = (type: Intl.DateTimeFormatPartTypes) =>
      dateTimeParts.find((dateTimePart) => dateTimePart.type === type)?.value ?? "";
    return `${getPart("day")}.${getPart("month")}.${getPart("year")}, ${plainTimeText} ${getPart("timeZoneName")}`;
  };
}

/** The whole picture as the area the videos share: the preview has no bars above and below them. */
const getStageLayout = (montageLayout: MontageLayout): MontageLayout => ({
  ...montageLayout,
  main: { x: 0, y: 0, width: montageLayout.width, height: montageLayout.height },
});

/**
 * The tags and notices over the videos, as elements that fill the stage. `show` brings them to a moment of the
 * montage; it touches the page only where something changed (the time of day once a second, the rest per shot).
 */
export class MontageStage {
  readonly #montagePreview: MontagePreview;
  readonly #stageLayout: MontageLayout;
  readonly #formatMoment: ReturnType<typeof createMomentFormatter>;
  readonly #plainTimeTagElement: HTMLElement;
  /** Holds what changes with the shot: the tags of the cells, the notices, the message without a picture. */
  readonly #shotElement: HTMLElement;
  /** What `#shotElement` shows: shot and notices; empty: nothing yet. */
  #shownShotKey = "";
  /** The moment and the shot `#plainTimeTagElement` names; empty: nothing yet. */
  #shownMomentKey = "";

  /** @param stageElement The stage (`#video-element` of the skeleton), as large as the picture of the montage. */
  constructor(stageElement: HTMLElement, montagePreview: MontagePreview) {
    this.#montagePreview = montagePreview;
    this.#stageLayout = getStageLayout(getMontageLayout(montagePreview.format));
    this.#formatMoment = createMomentFormatter(montagePreview.timeZone);
    const stageTagsElement = this.#createElement(stageElement.ownerDocument, "div", "stage-tags");
    this.#plainTimeTagElement = this.#createElement(
      stageElement.ownerDocument,
      "span",
      "stage-tag stage-plain-time-tag tabular-digits",
    );
    const montageIdTagElement = this.#createElement(
      stageElement.ownerDocument,
      "span",
      "stage-tag stage-montage-id-tag tabular-digits",
      montagePreview.header.montageId,
    );
    this.#explain(montageIdTagElement, MONTAGE_ID_EXPLANATION);
    this.#shotElement = this.#createElement(stageElement.ownerDocument, "div", "stage-shot");
    const topTagsElement = this.#createElement(stageElement.ownerDocument, "div", "stage-top-tags");
    topTagsElement.append(this.#plainTimeTagElement, montageIdTagElement);
    stageTagsElement.append(this.#shotElement, topTagsElement);
    stageElement.append(stageTagsElement);
  }

  #createElement(frameDocument: Document, tagName: string, className: string, text = ""): HTMLElement {
    const element = frameDocument.createElement(tagName);
    element.className = className;
    element.textContent = text;
    return element;
  }

  /** Gives a tag its explanation: under the pointer, and for screen readers. */
  #explain(tagElement: HTMLElement, explanation: string): void {
    tagElement.title = explanation;
    tagElement.setAttribute("role", "note");
    tagElement.setAttribute("aria-description", explanation);
  }

  /** The cells of `videoCount` videos running side by side, in percent of the stage. */
  getVideoCells(videoCount: number): StageCell[] {
    return getVideoTiles(videoCount, this.#stageLayout).map((tileBox) => this.#toStageCell(tileBox));
  }

  #toStageCell(box: Box): StageCell {
    const { width, height } = this.#stageLayout;
    return {
      leftPercent: (box.x / width) * 100,
      topPercent: (box.y / height) * 100,
      widthPercent: (box.width / width) * 100,
      heightPercent: (box.height / height) * 100,
    };
  }

  /**
   * Shows the tags for a moment of the montage.
   *
   * @param montageMs Position in the montage in ms.
   * @param getOriginalProblem Why a video shows no picture; its cell then says so. `null`: it shows.
   */
  show(
    montageMoment: MontageMoment,
    montageMs: number,
    getOriginalProblem: (sourceId: string) => OriginalProblem | null,
  ): void {
    const montagePreviewShot = this.#montagePreview.shots[montageMoment.shotIndex];
    if (!montagePreviewShot) return;
    const overlayFrame = getOverlayFrameAt(montagePreviewShot, montageMs);
    const momentKey = `${overlayFrame.kind} ${overlayFrame.plainDateTimeMs}`;
    if (momentKey !== this.#shownMomentKey) {
      this.#shownMomentKey = momentKey;
      // A card stands for a whole gap: only about when it begins.
      const plainTimeText =
        overlayFrame.kind === "card"
          ? `≈ ${toPlainTimeString(overlayFrame.plainDateTimeMs, { smallestUnit: "minute" })}`
          : toPlainTimeString(overlayFrame.plainDateTimeMs);
      this.#plainTimeTagElement.textContent = this.#formatMoment(overlayFrame.plainDateTimeMs, plainTimeText);
    }

    const noticeByCell = montageMoment.videos.map((video) => {
      const originalProblem = getOriginalProblem(video.sourceId);
      return originalProblem && ORIGINAL_PROBLEMS[originalProblem](video.fileName);
    });
    const shotKey = JSON.stringify([montageMoment.shotIndex, noticeByCell]);
    if (shotKey === this.#shownShotKey) return;
    this.#shownShotKey = shotKey;
    const videos = montagePreviewShot.videos.slice(0, montageMoment.videos.length);
    this.#shotElement.replaceChildren(
      ...(videos.length > 0
        ? [
            ...this.#createCellElements(videos, noticeByCell),
            ...this.#createVideosWithoutCellElements(montagePreviewShot, videos),
          ]
        : this.#createElementsWithoutPicture(montagePreviewShot, overlayFrame.sounds)),
    );
  }

  /** One element per cell: the recording at its bottom left, and in its middle why it shows no picture, if so. */
  #createCellElements(videos: readonly MontagePreviewMedia[], noticeByCell: readonly (string | null)[]): HTMLElement[] {
    const frameDocument = this.#shotElement.ownerDocument;
    return this.getVideoCells(videos.length).flatMap((stageCell, cellIndex) => {
      const video = videos[cellIndex];
      if (!video) return [];
      const cellElement = this.#createElement(frameDocument, "div", "stage-cell");
      Object.assign(cellElement.style, {
        left: `${stageCell.leftPercent}%`,
        top: `${stageCell.topPercent}%`,
        width: `${stageCell.widthPercent}%`,
        height: `${stageCell.heightPercent}%`,
      });
      const notice = noticeByCell[cellIndex];
      if (notice) cellElement.append(this.#createElement(frameDocument, "span", "stage-tag stage-notice", notice));
      cellElement.append(
        this.#createElement(frameDocument, "span", "stage-tag stage-recording-tag", formatRecordingTag(video.label)),
      );
      return [cellElement];
    });
  }

  /** Names the videos that run without a cell of their own (“Nicht im Bild: V-05, V-06”); nothing if there are none. */
  #createVideosWithoutCellElements(
    montagePreviewShot: MontagePreviewShot,
    shownVideos: readonly MontagePreviewMedia[],
  ): HTMLElement[] {
    // The montage lists only the videos that have a cell; among what sounds it lists every recording.
    const videosWithoutCell = montagePreviewShot.audios.filter(
      ({ kind, sourceId }) => kind === "video" && !shownVideos.some((video) => video.sourceId === sourceId),
    );
    if (videosWithoutCell.length === 0) return [];
    const shortLabels = videosWithoutCell.map((video) => video.label.split(" ")[0]);
    const tagElement = this.#createElement(
      this.#shotElement.ownerDocument,
      "span",
      "stage-tag stage-videos-without-cell-tag",
      `Nicht im Bild: ${shortLabels.join(", ")}`,
    );
    this.#explain(tagElement, VIDEOS_WITHOUT_CELL_EXPLANATION);
    return [tagElement];
  }

  /**
   * What stands on the stage while no video runs: the card of a skipped gap with its text, or that there is only
   * sound (with the recordings that sound at the bottom left) or no recording at all.
   */
  #createElementsWithoutPicture(
    montagePreviewShot: MontagePreviewShot,
    sounds: readonly { label: string }[],
  ): HTMLElement[] {
    const frameDocument = this.#shotElement.ownerDocument;
    const messageElement = this.#createElement(frameDocument, "div", "stage-message");
    if (montagePreviewShot.kind === "card") {
      messageElement.append(
        this.#createElement(frameDocument, "b", "stage-message-title", montagePreviewShot.title),
        this.#createElement(frameDocument, "span", "stage-message-text", montagePreviewShot.body),
      );
      return [messageElement];
    }
    messageElement.append(
      this.#createElement(
        frameDocument,
        "b",
        "stage-message-title",
        sounds.length > 0 ? "Nur Ton" : "Keine Aufnahme an dieser Stelle",
      ),
    );
    const recordingsElement = this.#createElement(frameDocument, "div", "stage-recordings");
    recordingsElement.append(
      ...sounds.map((sound) =>
        this.#createElement(frameDocument, "span", "stage-tag stage-recording-tag", formatRecordingTag(sound.label)),
      ),
    );
    return [messageElement, recordingsElement];
  }
}
