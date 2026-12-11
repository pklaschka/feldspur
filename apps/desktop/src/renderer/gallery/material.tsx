/**
 * States of the gallery for the room “Material” (stage 3 of the implementation plan, #251): the list of devices and
 * files as it opens, filtered, with a device's photos unfolded, with a file the address points at, and empty.
 */
import { after, app } from "./acting.tsx";
import { SESSION_ID, VIEW } from "./fixtures.ts";
import type { GalleryState } from "./states.tsx";

const ROOM = `/session/${SESSION_ID}/material`;
/** A filter above the list by its position, and the link that unfolds a device's photos. */
const filter = (position: number) => `main [role="radiogroup"] label:nth-of-type(${position}) input`;
const UNFOLD_SELECTOR = 'main section button[aria-expanded="false"]';

/** All states of the room “Material”. */
export const MATERIAL_STATES: readonly GalleryState[] = [
  {
    id: "material-untimed",
    group: "rooms/material",
    title: "Material: only the files without a time of day",
    render: after([{ click: filter(6) }], app(ROOM)),
  },
  {
    id: "material-unfolded",
    group: "rooms/material",
    title: "Material: a device shows all its photos",
    render: after([{ click: UNFOLD_SELECTOR }], app(ROOM)),
  },
  {
    id: "material-pointed-at",
    group: "rooms/material",
    title: "Material: the address points at a file (search, “Zeigen”)",
    render: app(`${ROOM}?source=f12`),
  },
  {
    id: "material-empty",
    group: "rooms/material",
    title: "Material: nothing collected yet",
    render: app(ROOM, { getSession: async () => ({ ...VIEW, rows: [], allDevices: [], devices: [] }) }),
  },
];
