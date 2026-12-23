/**
 * What the project exports by default (= „Vorgaben für die Ausgabe“), and the calls that change it. Each change is
 * saved at once, as one step of the project's history. Used by the page “Vorgaben für die Ausgabe” and, for the output
 * folder, by the dialog “Alle Einsätze ausgeben”.
 */
import { useLingui } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ExportDefaults } from "../../shared/api.ts";
import { getExportDefaultsQuery, setExportDefaultsInCache, usePlatform, type Platform } from "../platform/index.ts";
import { announce, SAVED } from "../ui/index.ts";

/** A call that changes the defaults; it answers the changed ones, or `null` if its dialog was cancelled. */
type ExportDefaultsChange = (platform: Platform) => Promise<ExportDefaults | null>;

/** The project's defaults and how to change them, as `useExportDefaults` returns them. */
export interface ExportDefaultsHandle {
  /** `undefined` until they are read. */
  exportDefaults: ExportDefaults | undefined;
  /** Why the defaults could not be read, or why the last change was not saved. */
  error: Error | null;
  /** When the last change was saved, in ms since 1970; 0 before the first one and while one is being saved. */
  savedAt: number;
  /** Whether the system's folder dialog is open or a change is being saved. */
  isChanging: boolean;
  /** Changes some of the defaults. The main process keeps them in step (no viewer without the montage video). */
  changeExportDefaults: (patch: Partial<ExportDefaults>) => void;
  /** Asks for the output folder with the system's folder dialog. */
  chooseOutputDir: () => void;
}

/** Reads the project's defaults for the export and offers the calls that change them. */
export function useExportDefaults(): ExportDefaultsHandle {
  const { t } = useLingui();
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const { data: exportDefaults, error: readingError } = useQuery(getExportDefaultsQuery(platform));
  const changeMutation = useMutation({
    mutationFn: (change: ExportDefaultsChange) => change(platform),
    onSuccess: (changedExportDefaults) => {
      if (!changedExportDefaults) return;
      setExportDefaultsInCache(queryClient, changedExportDefaults);
      announce(t(SAVED));
    },
  });
  return {
    exportDefaults,
    error: changeMutation.error ?? readingError,
    savedAt: changeMutation.data ? changeMutation.submittedAt : 0,
    isChanging: changeMutation.isPending,
    changeExportDefaults: (patch) => changeMutation.mutate(({ setExportDefaults }) => setExportDefaults(patch)),
    chooseOutputDir: () => changeMutation.mutate(({ chooseOutputDir }) => chooseOutputDir()),
  };
}
