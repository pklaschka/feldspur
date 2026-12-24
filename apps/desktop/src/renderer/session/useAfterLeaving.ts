import { useEffect, useEffectEvent, useRef } from "react";

/**
 * Runs something once the component was really left. The check runs a moment after the cleanup, because React's strict
 * mode unmounts and mounts every component once right after its first mount; a component that is mounted again by then
 * was never left.
 *
 * @param runAfterLeaving Sees the values of the component's last render.
 */
export function useAfterLeaving(runAfterLeaving: () => void): void {
  const isMountedRef = useRef(false);
  // Runs what is to happen after leaving, unless the component is back in the page by then (React's strict mode).
  const runIfLeft = useEffectEvent(() => {
    if (!isMountedRef.current) runAfterLeaving();
  });
  // Syncs what lies outside React (the project, a store) with the component leaving the document.
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      queueMicrotask(runIfLeft);
    };
  }, []);
}
