/**
 * Where the UI gets an original from to show or play it. In the app that is the address the main process serves
 * (`getMediaUrl`, `apps/desktop/src/shared/api/media.ts`); the state gallery has no main process and puts a stand-in
 * picture there instead.
 */
import { createContext, use } from "react";
import { getMediaUrl } from "../../shared/api.ts";

/** Gives the address of a source's original for `<img>`, `<audio>` and `<video>`. */
type MediaAddress = (sourceId: string) => string;

/**
 * Replaces the addresses of originals for everything below: wrap it around a view that runs without the main process
 * (the state gallery), with a function that returns something the browser can load. The app needs no provider.
 */
export const MediaAddressProvider = createContext<MediaAddress>(getMediaUrl);

/** The address of a source's original, for the `src` of `<img>`, `<audio>` or `<video>`. */
export function useMediaAddress(): MediaAddress {
  return use(MediaAddressProvider);
}
