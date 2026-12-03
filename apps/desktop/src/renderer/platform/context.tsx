/**
 * Provides the outward interface (`Platform`) and the TanStack Query cache once for the whole UI. `shell/App.tsx` wraps
 * the provider around everything; modules get the interface with `usePlatform`.
 */
import { bug } from "@feldspur/core/errors";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { createContext, use, type ReactNode } from "react";
import type { Platform } from "./platform.ts";

const PlatformContext = createContext<Platform | null>(null);

/** Provides `Platform` and the TanStack Query cache to everything below. */
export function PlatformProvider(props: { platform: Platform; queryClient: QueryClient; children: ReactNode }) {
  return (
    <PlatformContext value={props.platform}>
      <QueryClientProvider client={props.queryClient}>{props.children}</QueryClientProvider>
    </PlatformContext>
  );
}

/** The interface to the main process. Only call it in hooks and room components, never in building blocks from `ui`. */
export function usePlatform(): Platform {
  const platform = use(PlatformContext);
  if (!platform) throw bug("renderer/platform", "usePlatform needs a PlatformProvider (see shell/App.tsx)");
  return platform;
}
