/**
 * The project's defaults for the export (= „Vorgaben für die Ausgabe“) as the room “Ausgabe” shows and changes them:
 * every tick and every choice of the video settings saves at once, as one step of the project's history. The page
 * “Vorgaben für die Ausgabe” changes the same defaults with a mutation of its own.
 */
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import type { ProjectExportDefaults } from "../../../shared/api.ts";
import { useErrorToast } from "../../errors/index.ts";
import { getProjectExportDefaultsQuery, setProjectExportDefaultsInCache, usePlatform } from "../../platform/index.ts";

/**
 * The defaults and the calls that change them.
 *
 * @returns `projectExportDefaults`: the defaults, with a change that is being saved already applied, so a control shows
 *   the choice at once; `changeProjectExportDefaults(patch)`: saves a change; `chooseExportDir()`: asks for the export
 *   folder with the system's dialog and keeps it as the default.
 */
export function useProjectExportDefaults() {
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const showErrorToast = useErrorToast();
  const { data: savedProjectExportDefaults } = useSuspenseQuery(getProjectExportDefaultsQuery(platform));
  const changeMutation = useMutation({
    mutationFn: (patch: Partial<ProjectExportDefaults>) => platform.setProjectExportDefaults(patch),
    onSuccess: (projectExportDefaults) => setProjectExportDefaultsInCache(queryClient, projectExportDefaults),
    onError: showErrorToast,
  });
  const chooseExportDirMutation = useMutation({
    mutationFn: () => platform.chooseExportDir(),
    onSuccess: (projectExportDefaults) => {
      if (projectExportDefaults) setProjectExportDefaultsInCache(queryClient, projectExportDefaults);
    },
    onError: showErrorToast,
  });
  const projectExportDefaults: ProjectExportDefaults = changeMutation.isPending
    ? { ...savedProjectExportDefaults, ...changeMutation.variables }
    : savedProjectExportDefaults;
  return {
    projectExportDefaults,
    changeProjectExportDefaults: (patch: Partial<ProjectExportDefaults>) => changeMutation.mutate(patch),
    chooseExportDir: () => chooseExportDirMutation.mutate(),
  };
}
