/**
 * Root of the UI: provides the outward interface and the cache and hands over to the router. Mounted by
 * `apps/desktop/src/renderer/main.tsx`; tests pass in a stand-in (`fakePlatform`) and an in-memory history.
 */
import { RouterProvider, type RouterHistory } from "@tanstack/react-router";
import { Suspense, useEffect, useState } from "react";
import { bindKeys } from "../commands/index.ts";
import { I18nRoot } from "../i18n/index.ts";
import { createQueryClient, PlatformProvider, type Platform } from "../platform/index.ts";
import { ALL_COMMANDS } from "./commands.ts";
import { Pending } from "./Pending.tsx";
import { createAppRouter } from "./router.tsx";

/** The whole UI; `platform` is the outward interface, `history` the router's history (tests: in memory). */
export function App(props: { platform: Platform; history?: RouterHistory }) {
  const [queryClient] = useState(createQueryClient);
  const [router] = useState(() => createAppRouter(props.history));
  // Binds the keys of all registered commands to the window once and unbinds them on teardown. What a key does is only
  // attached by the open component (`useCommand`); without a handler the key stays with the browser.
  useEffect(() => bindKeys(ALL_COMMANDS), []);
  return (
    <I18nRoot>
      <PlatformProvider platform={props.platform} queryClient={queryClient}>
        <Suspense
          fallback={
            <main>
              <Pending />
            </main>
          }
        >
          <RouterProvider router={router} />
        </Suspense>
      </PlatformProvider>
    </I18nRoot>
  );
}
