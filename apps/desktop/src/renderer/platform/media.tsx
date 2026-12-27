/**
 * Where the UI gets an original from to show or play it. In the app that is the address the main process serves
 * (`getMediaUrl`, `apps/desktop/src/shared/api/media.ts`); the state gallery has no main process and puts a stand-in
 * picture there instead.
 */
import { createContext, use, useState } from "react";
import { getMediaUrl } from "../../shared/api.ts";

/**
 * Gives the address of a source's original for `<img>`, `<audio>` and `<video>`; with a number, one of its own under
 * which the file is read anew (`getMediaUrl`).
 */
type MediaAddress = (sourceId: string, loadNumber?: number) => string;

/**
 * Replaces the addresses of originals for everything below: wrap it around a view that runs without the main process
 * (the state gallery), with a function that returns something the browser can load. The app needs no provider.
 */
export const MediaAddressProvider = createContext<MediaAddress>(getMediaUrl);

/** Number of the last address given out by `useUnreadMediaAddress`. */
let lastLoadNumber = 0;

/**
 * The address of a source's original under which nothing has been read yet, for a player that has to find out whether
 * the file is there now: the browser would go on playing from memory what it read under an earlier address. It stays
 * the same as long as the component is mounted; mounted anew, the component gets a new one.
 */
export function useUnreadMediaAddress(sourceId: string): string {
  const getMediaAddress = useMediaAddress();
  const [loadNumber] = useState(takeNextLoadNumber);
  return getMediaAddress(sourceId, loadNumber);
}

/** The address of a source's original, for the `src` of `<img>`, `<audio>` or `<video>`. */
export function useMediaAddress(): MediaAddress {
  return use(MediaAddressProvider);
}

function takeNextLoadNumber(): number {
  lastLoadNumber += 1;
  return lastLoadNumber;
}
