/**
 * TanStack DevTools (Query, Router, Hotkeys) while developing. Only the gate lives here; the panels themselves are in
 * `DevtoolsPanels.tsx` and are loaded on demand, so that the build, where `import.meta.env.DEV` is `false`, drops
 * them together with the libraries.
 */
import { lazy, Suspense } from "react";
import type { RegisteredRouter } from "@tanstack/react-router";

// Not in the tests either (Vitest also sets DEV): there the panels would only cost time.
const Panels =
  import.meta.env.DEV && import.meta.env.MODE !== "test" ? lazy(() => import("./DevtoolsPanels.tsx")) : null;

/**
 * Floating TanStack DevTools in the window's corner (hover or Ctrl+~ opens them), only in the development build and
 * never in tests; in the shipped app it draws nothing. Mount exactly once, inside `PlatformProvider` so the Query panel
 * finds the cache.
 *
 * @param props.router The app's router, shown in the Router panel.
 */
export function Devtools(props: { router: RegisteredRouter }) {
  if (!Panels) return null;
  return (
    <Suspense fallback={null}>
      <Panels router={props.router} />
    </Suspense>
  );
}
