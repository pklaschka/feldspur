/**
 * The project's defaults for the export (= „Vorgaben für die Ausgabe“) as the room “Ausgabe” shows and changes them:
 * every tick and every choice of the video settings saves at once, as one step of the project's history. The page
 * “Vorgaben für die Ausgabe” changes the same defaults with a mutation of its own.
 */
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import type { ExportDefaults } from "../../../shared/api.ts";
import { useErrorToast } from "../../errors/index.ts";
import { getExportDefaultsQuery, setExportDefaultsInCache, usePlatform } from "../../platform/index.ts";

/**
 * The defaults and the calls that change them.
 *
 * @returns `exportDefaults`: the defaults, with a change that is being saved already applied, so a control shows the
 *   choice at once; `changeExportDefaults(patch)`: saves a change; `chooseOutputDir()`: asks for the output folder
 *   with the system's dialog and keeps it as the default.
 */
export function useExportDefaults() {
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const showErrorToast = useErrorToast();
  const { data: savedExportDefaults } = useSuspenseQuery(getExportDefaultsQuery(platform));
  const changeMutation = useMutation({
    mutationFn: (patch: Partial<ExportDefaults>) => platform.setExportDefaults(patch),
    onSuccess: (exportDefaults) => setExportDefaultsInCache(queryClient, exportDefaults),
    onError: showErrorToast,
  });
  const chooseOutputDirMutation = useMutation({
    mutationFn: () => platform.chooseOutputDir(),
    onSuccess: (exportDefaults) => {
      if (exportDefaults) setExportDefaultsInCache(queryClient, exportDefaults);
    },
    onError: showErrorToast,
  });
  const exportDefaults: ExportDefaults = changeMutation.isPending
    ? { ...savedExportDefaults, ...changeMutation.variables }
    : savedExportDefaults;
  return {
    exportDefaults,
    changeExportDefaults: (patch: Partial<ExportDefaults>) => changeMutation.mutate(patch),
    chooseOutputDir: () => chooseOutputDirMutation.mutate(),
  };
}
