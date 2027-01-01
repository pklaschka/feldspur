/**
 * States of the gallery for the band „Nicht gespeichert“ (`shell/frame/UnsavedChangesBand.tsx`). The design shows it in the
 * room “Transkription”, which is not built yet; the band belongs to the frame and looks the same in every room, so the
 * states rename the phone in the room “Material” while the drive with the project file is gone.
 */
import { showAfterSteps, showApp, type GalleryStep } from "./acting.tsx";
import { createFailure } from "./errors.tsx";
import { PROJECT, SESSION_VIEW } from "./fixtures/index.ts";
import { DEVICE_MENU_SELECTOR, getDeviceEntrySelector, MATERIAL_ROOM_PATH } from "./material-selectors.ts";
import type { GalleryState } from "./galleryState.ts";

const RENAMING_FIELD_SELECTOR = "main section:nth-of-type(3) h2 input";
/** Rename the phone: its menu, “Umbenennen”, a new name, and leaving the field saves it. */
const RENAME_PHONE: readonly GalleryStep[] = [
  { click: DEVICE_MENU_SELECTOR },
  { click: getDeviceEntrySelector(1) },
  { type: "Pixel", into: RENAMING_FIELD_SELECTOR },
  { leave: RENAMING_FIELD_SELECTOR },
];
const BAND_SELECTOR = "[data-unsaved-changes-band]";
/** „Erneut versuchen“, the one button of the red band. */
const RETRY_SELECTOR = `${BAND_SELECTOR} button`;

/** States of the frame's band „Nicht gespeichert“. */
export const UNSAVED_CHANGES_STATES: readonly GalleryState[] = [
  {
    id: "unsaved-changes-refused",
    design: "speichern-fehler",
    group: "shell",
    title: "A change the project file did not take, with „Erneut versuchen“",
    render: showAfterSteps(
      RENAME_PHONE,
      showApp(MATERIAL_ROOM_PATH, { renameDevice: () => Promise.reject(createChangeNotSavedError()) }),
    ),
  },
  {
    id: "unsaved-changes-saved-again",
    design: "speichern-wieder",
    group: "shell",
    title: "The change is saved again after „Erneut versuchen“",
    render: showAfterSteps(
      [...RENAME_PHONE, { click: RETRY_SELECTOR }],
      showApp(MATERIAL_ROOM_PATH, { renameDevice: renameRefusedUntilBand }),
    ),
  },
];

/**
 * Refuses the rename until the band shows, then answers with the session's view: the drive is back by the time
 * „Erneut versuchen“ is pressed. Asks the page rather than counting, so the state looks the same however often it is
 * drawn.
 */
async function renameRefusedUntilBand() {
  if (!document.querySelector(BAND_SELECTOR)) throw createChangeNotSavedError();
  return SESSION_VIEW;
}

/** What the main process reports for a rename the project file did not take. */
function createChangeNotSavedError() {
  return createFailure("core/db/save.changeNotSaved", "outside", {
    stepLabel: "Gerät umbenannt",
    path: PROJECT.path,
    reason: "unreachable",
  });
}
