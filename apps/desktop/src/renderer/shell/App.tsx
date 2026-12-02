/**
 * Wurzel der Oberfläche: stellt die Schnittstelle nach außen und den Zwischenspeicher bereit und übergibt an den
 * Router. Eingehängt von `apps/desktop/src/renderer/main.tsx`; Tests geben eine Attrappe (`fakePlatform`) und einen
 * Verlauf im Speicher herein.
 */
import { RouterProvider, type RouterHistory } from "@tanstack/react-router";
import { Suspense, useState } from "react";
import { createQueryClient, PlatformProvider, type Platform } from "../platform/index.ts";
import { createAppRouter } from "./router.tsx";

export function App(props: { platform: Platform; history?: RouterHistory }) {
  const [queryClient] = useState(createQueryClient);
  const [router] = useState(() => createAppRouter(props.history));
  return (
    <PlatformProvider platform={props.platform} queryClient={queryClient}>
      <Suspense>
        <RouterProvider router={router} />
      </Suspense>
    </PlatformProvider>
  );
}
