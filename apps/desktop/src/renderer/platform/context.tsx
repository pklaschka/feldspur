/**
 * Provides the outward interface (`Platform`) and the TanStack Query cache once for the whole UI. `shell/App.tsx` wraps
 * the provider around everything; modules get the interface with `usePlatform`.
 */
import { createBugError } from "@feldspur/core/errors";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { createContext, use, useEffect, type ReactNode } from "react";
import { followAnalysisRun } from "./analysis.ts";
import { followCollecting } from "./collecting.ts";
import { followFileCheckRun } from "./file-check.ts";
import { followExportFolderCheckRun } from "./export/exportFolderCheck.ts";
import { followExportRun } from "./export/exportRun.ts";
import type { Platform } from "./platform.ts";
import { followVolumeLevelsMeasurement } from "./volume/volume-measurement.ts";
import { followWindowClosing } from "./windowClosing.ts";

const PlatformContext = createContext<Platform | null>(null);

/**
 * Provides `Platform` and the TanStack Query cache to everything below, and keeps the cache in step with what the main
 * process says without being asked (the collecting run, the audio analysis, the file check, “Alle Dateien messen”, the
 * running export, the check of an export folder).
 */
export function PlatformProvider(props: { platform: Platform; queryClient: QueryClient; children: ReactNode }) {
  const { platform, queryClient } = props;
  // What the main process says without being asked goes into the cache here, for as long as the app is open.
  useEffect(() => followCollecting(platform, queryClient), [platform, queryClient]);
  // Syncs the cache with the audio analysis: how far it is and what it found.
  useEffect(() => followAnalysisRun(platform, queryClient), [platform, queryClient]);
  // Syncs the cache with the file check.
  useEffect(() => followFileCheckRun(platform, queryClient), [platform, queryClient]);
  // Syncs the cache with “Alle Dateien messen”.
  useEffect(() => followVolumeLevelsMeasurement(platform, queryClient), [platform, queryClient]);
  // Syncs the cache with the running export; once it is over, asks again for what it changed.
  useEffect(() => followExportRun(platform, queryClient), [platform, queryClient]);
  // Syncs the cache with the check of an export folder.
  useEffect(() => followExportFolderCheckRun(platform, queryClient), [platform, queryClient]);
  // Before the window closes, what is typed goes into the project.
  useEffect(() => followWindowClosing(platform, queryClient), [platform, queryClient]);
  return (
    <PlatformContext value={props.platform}>
      <QueryClientProvider client={props.queryClient}>{props.children}</QueryClientProvider>
    </PlatformContext>
  );
}

/** The interface to the main process. Only call it in hooks and room components, never in building blocks from `ui`. */
export function usePlatform(): Platform {
  const platform = use(PlatformContext);
  if (!platform) throw createBugError("renderer/platform", "usePlatform needs a PlatformProvider (see shell/App.tsx)");
  return platform;
}
