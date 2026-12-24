/** Knowing whether a part of the room is still in the page, for what comes back after it was left. */
import { useEffect, useRef } from "react";

/** Tells whether the component is in the page, for a call that comes back after it was left. */
export function useIsMountedRef() {
  const isMountedRef = useRef(false);
  // Syncs the ref with the component being in the document.
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);
  return isMountedRef;
}
