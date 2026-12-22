/**
 * The stage of the montage player: the canvas with the overlays of the montage over the videos, and the invisible
 * area over the montage ID that explains it. Areas and cells are those of the montage video
 * (`@feldspur/media/layout`), so the preview shows the same picture.
 */
import { getMontageLayout, getVideoTiles, type Box, type MontageLayout } from "@feldspur/media/layout";
import type { MontagePreview } from "../../../../../shared/api.ts";
import {
  drawMontageOverlay,
  drawMontageTileNotices,
  getMontageIdBox,
  getOverlayFrameAt,
} from "../../../../session/montage/index.ts";
import { ORIGINAL_PROBLEMS, type OriginalProblem, type StageCell } from "./montageMediaElements.ts";
import type { MontageMoment } from "./montageMoment.ts";

/** The notice in the cell of a video that cannot be shown, with the name of its file. */
const formatOriginalProblem = (originalProblem: OriginalProblem, fileName: string) =>
  originalProblem === ORIGINAL_PROBLEMS.missing
    ? `Original fehlt: ${fileName}`
    : `${fileName} lässt sich nicht abspielen`;

/**
 * The overlays of the montage on a canvas that fills the stage. `draw` draws a moment; it draws anew only when the
 * second, the shot or a notice changed, as the overlays of the montage video change once a second.
 */
export class MontageStage {
  readonly #montagePreview: MontagePreview;
  readonly #montageLayout: MontageLayout;
  readonly #canvas: HTMLCanvasElement;
  /** What the canvas shows: shot, second and notices; empty: nothing yet, or it must be drawn again. */
  #drawnKey = "";

  /**
   * @param stageElement The stage (`#video-element` of the skeleton), as large as the picture of the montage.
   * @param montageIdHintElement The invisible area that explains the montage ID (`.montage-id-hint`), if the skeleton
   *   has one; it is laid over the ID in the picture.
   */
  constructor(stageElement: HTMLElement, montagePreview: MontagePreview, montageIdHintElement: HTMLElement | null) {
    this.#montagePreview = montagePreview;
    this.#montageLayout = getMontageLayout(montagePreview.format);
    this.#canvas = stageElement.ownerDocument.createElement("canvas");
    this.#canvas.width = this.#montageLayout.width;
    this.#canvas.height = this.#montageLayout.height;
    // The overlays lie over the videos and fill the stage; they take no click (a click on the picture plays).
    Object.assign(this.#canvas.style, {
      position: "absolute",
      inset: "0",
      width: "100%",
      height: "100%",
      pointerEvents: "none",
    });
    stageElement.append(this.#canvas);
    if (montageIdHintElement) this.#placeMontageIdHint(montageIdHintElement);
  }

  /** The cells of `videoCount` videos running side by side, in percent of the stage. */
  getVideoCells(videoCount: number): StageCell[] {
    return getVideoTiles(videoCount, this.#montageLayout).map((tileBox) => this.#toStageCell(tileBox));
  }

  #toStageCell(box: Box): StageCell {
    const { width, height } = this.#montageLayout;
    return {
      leftPercent: (box.x / width) * 100,
      topPercent: (box.y / height) * 100,
      widthPercent: (box.width / width) * 100,
      heightPercent: (box.height / height) * 100,
    };
  }

  #placeMontageIdHint(montageIdHintElement: HTMLElement): void {
    const context2D = this.#canvas.getContext("2d");
    if (!context2D) return;
    const stageCell = this.#toStageCell(
      getMontageIdBox(context2D, this.#montagePreview.header.montageId, this.#montageLayout),
    );
    Object.assign(montageIdHintElement.style, {
      position: "absolute",
      left: `${stageCell.leftPercent}%`,
      top: `${stageCell.topPercent}%`,
      width: `${stageCell.widthPercent}%`,
      height: `${stageCell.heightPercent}%`,
    });
  }

  /** Forgets what is drawn, so the next `draw` draws again (the typeface arrived, the colours changed). */
  invalidate(): void {
    this.#drawnKey = "";
  }

  /**
   * Draws the overlays for a moment of the montage.
   *
   * @param montageMs Position in the montage in ms.
   * @param getOriginalProblem Why a video shows no picture; its cell then says so. `null`: it shows.
   */
  draw(
    montageMoment: MontageMoment,
    montageMs: number,
    getOriginalProblem: (sourceId: string) => OriginalProblem | null,
  ): void {
    const previewShot = this.#montagePreview.shots[montageMoment.shotIndex];
    const context2D = this.#canvas.getContext("2d");
    if (!previewShot || !context2D) return;
    const overlayFrame = getOverlayFrameAt(previewShot, montageMs);
    const noticeByTile = montageMoment.videos.map((video) => {
      const originalProblem = getOriginalProblem(video.sourceId);
      return originalProblem && formatOriginalProblem(originalProblem, video.fileName);
    });
    const drawnKey = JSON.stringify([montageMoment.shotIndex, overlayFrame.montageMs, noticeByTile]);
    if (drawnKey === this.#drawnKey) return;
    this.#drawnKey = drawnKey;
    drawMontageOverlay(context2D, this.#montagePreview.header, overlayFrame, this.#montageLayout);
    drawMontageTileNotices(context2D, noticeByTile, this.#montageLayout);
  }
}
