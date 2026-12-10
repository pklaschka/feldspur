/**
 * The panels of the TanStack DevTools: cache of the main process's data (Query), addresses and loaders (Router),
 * registered keys (Hotkeys). Only loaded through `Devtools.tsx`, in the development build.
 */
import { TanStackDevtools } from "@tanstack/react-devtools";
import { hotkeysDevtoolsPlugin } from "@tanstack/react-hotkeys-devtools";
import { ReactQueryDevtoolsPanel } from "@tanstack/react-query-devtools";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import type { RegisteredRouter } from "@tanstack/react-router";

/**
 * TanStack DevTools with the panels for Query, Router and Hotkeys. The trigger stays hidden until the pointer is over
 * its corner, so it does not cover the UI while developing.
 *
 * @param props.router The app's router.
 */
export default function DevtoolsPanels(props: { router: RegisteredRouter }) {
  return (
    <TanStackDevtools
      config={{ hideUntilHover: true, position: "bottom-right" }}
      plugins={[
        { name: "TanStack Query", render: <ReactQueryDevtoolsPanel /> },
        { name: "TanStack Router", render: <TanStackRouterDevtoolsPanel router={props.router} /> },
        hotkeysDevtoolsPlugin(),
      ]}
    />
  );
}
