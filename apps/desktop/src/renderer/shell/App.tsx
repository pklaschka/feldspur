/**
 * Root of the UI: provides the outward interface and the cache and hands over to the router. Mounted by
 * `apps/desktop/src/renderer/main.tsx`; tests pass in a stand-in (`createFakePlatform`) and an in-memory history.
 */
import { RouterProvider, type RouterHistory } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { bindKeys } from "../commands/index.ts";
import { I18nRoot } from "../i18n/index.ts";
import { renderMontageOverlayPNGs } from "../montage/index.ts";
import { createQueryClient, MontageVideoImageRenderer, PlatformProvider, type Platform } from "../platform/index.ts";
import { ALL_COMMANDS } from "./commands.ts";
import { Devtools } from "./Devtools.tsx";
import { NativeMenu } from "./nativeMenu/NativeMenu.tsx";
import { createAppRouter } from "./router.tsx";
import { keepSelectAllInFields } from "./selectAll.ts";
import { WindowBackgroundColor } from "./WindowBackgroundColor.tsx";

/**
 * The whole UI of the app as one component. It provides what everything below needs (the interface to the main
 * process, the query cache, the texts in the chosen language), binds the keys of all commands to the window, keeps
 * “Alles auswählen” to text fields (`selectAll.ts`), keeps
 * the application menu and the color of the window behind the page in step and hands over to the router, which draws
 * the page for the address.
 */
export function App(props: { platform: Platform; history?: RouterHistory }) {
  const [queryClient] = useState(createQueryClient);
  const [router] = useState(() => createAppRouter({ queryClient, platform: props.platform }, props.history));
  // Binds the keys of all registered commands to the window once and unbinds them on teardown. What a key does is only
  // attached by the open component (`useCommand`); without a handler the key stays with the browser.
  useEffect(() => bindKeys(ALL_COMMANDS), []);
  // Syncs a window listener with the app being open: “select all” stays within text fields.
  useEffect(keepSelectAllInFields, []);
  return (
    <I18nRoot>
      <PlatformProvider platform={props.platform} queryClient={queryClient}>
        <NativeMenu />
        <WindowBackgroundColor />
        <MontageVideoImageRenderer renderMontageOverlayPNGs={renderMontageOverlayPNGs} />
        <RouterProvider router={router} />
        <Devtools router={router} />
      </PlatformProvider>
    </I18nRoot>
  );
}
