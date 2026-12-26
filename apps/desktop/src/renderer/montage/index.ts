/**
 * Door of the `montage` module: what the montage shows at one of its positions, and how that is drawn into the montage
 * video. It loads neither React nor styles nor a store, because the page inside the frame of the room “Vorschau” is a
 * document of its own. See `README.md`.
 */
export { createMomentFormatter } from "./momentText.ts";
export { renderMontageOverlayPNGs } from "./montageOverlayPNGs.ts";
export { findShotIndexAt, getMontagePreviewMediaBySourceId } from "./shots.ts";
export { getOverlayFrameAt } from "./overlayFrameAt.ts";
