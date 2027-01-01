/**
 * Where the UI gets an original from to show or play it. In the app that is the address the main process serves
 * (`getMediaUrl`, `apps/desktop/src/shared/api/media.ts`); the state gallery has no main process and puts a stand-in
 * picture there instead.
 */
import { createContext, use, useState } from "react";
import { getMediaUrl } from "../../../shared/api/index.ts";

/**
 * Gives the address of a source's original for `<img>`, `<audio>` and `<video>`; with a number, one of its own under
 * which the file is read again (`getMediaUrl`).
 */
type MediaAddress = (sourceId: string, cacheBustingNumber?: number) => string;

/**
 * Replaces the addresses of originals for everything below: wrap it around a view that runs without the main process
 * (the state gallery), with a function that returns something the browser can load. The app needs no provider.
 */
export const MediaAddressProvider = createContext<MediaAddress>(getMediaUrl);

/** The last number given out by `useUncachedMediaAddress`. */
let lastCacheBustingNumber = 0;

/**
 * The address of a source's original under which nothing has been read yet, for a player that has to find out whether
 * the file is there now: the browser would go on playing from memory what it read under an earlier address. It stays
 * the same as long as the component is mounted; mounted again, the component gets a new one.
 */
export function useUncachedMediaAddress(sourceId: string): string {
  const getMediaAddress = useMediaAddress();
  const [cacheBustingNumber] = useState(takeNextCacheBustingNumber);
  return getMediaAddress(sourceId, cacheBustingNumber);
}

/** The address of a source's original, for the `src` of `<img>`, `<audio>` or `<video>`. */
export function useMediaAddress(): MediaAddress {
  return use(MediaAddressProvider);
}

function takeNextCacheBustingNumber(): number {
  lastCacheBustingNumber += 1;
  return lastCacheBustingNumber;
}
