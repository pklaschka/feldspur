/**
 * Wurzel der Oberfläche: stellt die Schnittstelle nach außen und den Zwischenspeicher bereit und übergibt an den
 * Router. Eingehängt von `apps/desktop/src/renderer/main.tsx`; Tests geben eine Attrappe (`fakePlatform`) und einen
 * Verlauf im Speicher herein.
 */
import { RouterProvider, type RouterHistory } from "@tanstack/react-router";
import { Suspense, useEffect, useState } from "react";
import { bindKeys } from "../commands/index.ts";
import { I18nRoot } from "../i18n/index.ts";
import { createQueryClient, PlatformProvider, type Platform } from "../platform/index.ts";
import { ALL_COMMANDS } from "./commands.ts";
import { Pending } from "./Pending.tsx";
import { createAppRouter } from "./router.tsx";

/** Die ganze Oberfläche; `platform` ist die Schnittstelle nach außen, `history` der Verlauf des Routers (Tests: im Speicher). */
export function App(props: { platform: Platform; history?: RouterHistory }) {
  const [queryClient] = useState(createQueryClient);
  const [router] = useState(() => createAppRouter(props.history));
  // Bindet die Tasten aller angemeldeten Befehle einmal ans Fenster und löst sie beim Abbau wieder. Was eine Taste
  // tut, hängt erst die offene Komponente an (`useCommand`); ohne Handlung bleibt die Taste beim Browser.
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
