/** Where the gallery's states of the room “Material” open and what they click, shared by their files. */
import { SESSION_ID } from "./fixtures.ts";

/** The room “Material” of the gallery's session. */
export const MATERIAL_ROOM_PATH = `/session/${SESSION_ID}/material`;
/** The link that unfolds a device's photos. */
export const UNFOLD_SELECTOR = 'main section p button[aria-expanded="false"]';
/** The menu of the third device (the phone). */
export const DEVICE_MENU_SELECTOR = 'main section:nth-of-type(3) header button[aria-haspopup="menu"]';
/** An entry of the phone's menu by position; the first is “Umbenennen”. */
export function getDeviceEntrySelector(position: number) {
  return `main section:nth-of-type(3) header [role="menu"] [role="menuitem"]:nth-of-type(${position})`;
}
