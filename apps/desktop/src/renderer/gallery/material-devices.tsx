/** States of the gallery for a device in the room “Material”: its menu and the dialogs its entries open. */
import { showAfterSteps, showApp } from "./acting.tsx";
import {
  DEVICE_MENU_SELECTOR as DEVICE_MENU,
  getDeviceEntrySelector,
  MATERIAL_ROOM_PATH as ROOM,
} from "./material-selectors.ts";
import { RESEARCHERS } from "./researchers.tsx";
import type { GalleryState } from "./states.tsx";

const withResearchers = { getResearchers: async () => RESEARCHERS };

/** States of the room “Material” for a device's menu and what its entries open. */
export const DEVICE_STATES: readonly GalleryState[] = [
  {
    id: "material-device-menu",
    design: "material-menue",
    group: "rooms/material",
    title: "Material: the menu of a device",
    render: showAfterSteps([{ click: DEVICE_MENU }], showApp(ROOM)),
  },
  {
    id: "material-device-renaming",
    group: "rooms/material",
    title: "Material: a device is being renamed",
    render: showAfterSteps([{ click: DEVICE_MENU }, { click: getDeviceEntrySelector(1) }], showApp(ROOM)),
  },
  {
    id: "material-device-person",
    group: "rooms/material",
    title: "Material: naming who carried a device",
    render: showAfterSteps(
      [{ click: DEVICE_MENU }, { click: getDeviceEntrySelector(2) }],
      showApp(ROOM, withResearchers),
    ),
  },
  {
    id: "material-device-nobody",
    group: "rooms/material",
    title: "Material: naming who carried a device, in a project without researchers",
    render: showAfterSteps([{ click: DEVICE_MENU }, { click: getDeviceEntrySelector(2) }], showApp(ROOM)),
  },
  {
    id: "material-device-clock",
    group: "rooms/material",
    title: "Material: time zone of a device whose files carry UTC timestamps",
    render: showAfterSteps([{ click: DEVICE_MENU }, { click: getDeviceEntrySelector(3) }], showApp(ROOM)),
  },
  {
    id: "material-device-date",
    group: "rooms/material",
    title: "Material: the clock of a device stood on a wrong day",
    render: showAfterSteps(
      [
        { click: DEVICE_MENU },
        { click: getDeviceEntrySelector(4) },
        { type: "2026-09-16", into: "dialog[open] input[type=date]" },
      ],
      showApp(ROOM),
    ),
  },
  {
    id: "material-device-merge",
    group: "rooms/material",
    title: "Material: merging a device with another, sent without a choice",
    render: showAfterSteps(
      // “Mit anderem Gerät zusammenlegen…”, the first entry after the first separator.
      [
        { click: DEVICE_MENU },
        { click: getDeviceEntrySelector(6) },
        { click: 'dialog[open] button[type="submit"]' },
      ],
      showApp(ROOM),
    ),
  },
];
