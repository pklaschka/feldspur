/**
 * Stellt die Schnittstelle nach außen (`Platform`) und den Zwischenspeicher von TanStack Query einmal für die ganze
 * Oberfläche bereit. `shell/App.tsx` hängt den Provider um alles; Module holen die Schnittstelle mit `usePlatform`.
 */
import { bug } from "@feldspur/core/errors";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { createContext, use, type ReactNode } from "react";
import type { Platform } from "./platform.ts";

const PlatformContext = createContext<Platform | null>(null);

/** Stellt allem darunter `Platform` und den Zwischenspeicher von TanStack Query bereit. */
export function PlatformProvider(props: { platform: Platform; queryClient: QueryClient; children: ReactNode }) {
  return (
    <PlatformContext value={props.platform}>
      <QueryClientProvider client={props.queryClient}>{props.children}</QueryClientProvider>
    </PlatformContext>
  );
}

/** Die Schnittstelle zum Hauptprozess. Nur in Hooks und Raum-Komponenten aufrufen, nie in Bausteinen aus `ui`. */
export function usePlatform(): Platform {
  const platform = use(PlatformContext);
  if (!platform) throw bug("renderer/platform", "usePlatform braucht einen PlatformProvider (siehe shell/App.tsx)");
  return platform;
}
