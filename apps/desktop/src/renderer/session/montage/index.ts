/**
 * Door to what the montage shows at a position, alone. For code that must
 * not bring the rest of `session` along: the page inside the frame of the room “Vorschau” is a document of its own
 * without React, and through `session/index.ts` it would load the styles of every building block of `session`.
 * Everyone else imports the same from `session/index.ts`.
 */
export { findShotIndexAt, getOverlayFrameAt } from "./overlayFrameAt.ts";
