import { createContext } from "react";

/**
 * Whether the magnifier of the lightbox around is on, for what stands in its footer: the line of keys says what Esc
 * does at the moment (`LightboxKeyHints`). False outside a lightbox.
 */
export const IsLightboxMagnifierOnContext = createContext(false);
