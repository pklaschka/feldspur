/**
 * The project's defaults for the export (= „Vorgaben für die Ausgabe“) as the room “Ausgabe” shows and changes them:
 * every tick and every choice of the video settings saves at once, as one step of the project's history. The page
 * “Vorgaben für die Ausgabe” changes the same defaults with a mutation of its own.
 */
import { useMutation, useMutationState, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import type { ProjectExportDefaults } from "../../../shared/api/index.ts";
import { useErrorToast } from "../../errors/index.ts";
import { getProjectExportDefaultsQuery, setProjectExportDefaultsInCache, usePlatform } from "../../platform/index.ts";

/** Names the changes in the mutation cache, so that the room sees every one still being saved, not only the last. */
const CHANGE_MUTATION_KEY = ["rooms/export", "changeProjectExportDefaults"] as const;

/**
 * The defaults and the calls that change them.
 *
 * @returns `projectExportDefaults`: the defaults, with every change that is being saved already applied, so a video
 *   setting shows the choice at once; `changeProjectExportDefaults(patch)`: saves a change; `chooseExportFolder()`:
 *   asks for the export folder with the system's dialog and keeps it as the default.
 */
export function useProjectExportDefaults() {
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const showErrorToast = useErrorToast();
  const { data: savedProjectExportDefaults } = useSuspenseQuery(getProjectExportDefaultsQuery(platform));
  const changeMutation = useMutation({
    mutationKey: CHANGE_MUTATION_KEY,
    mutationFn: (patch: Partial<ProjectExportDefaults>) => platform.setProjectExportDefaults(patch),
    onSuccess: (projectExportDefaults) => setProjectExportDefaultsInCache(queryClient, projectExportDefaults),
    onError: showErrorToast,
  });
  const chooseExportFolderMutation = useMutation({
    mutationFn: () => platform.chooseExportFolder(),
    onSuccess: (projectExportDefaults) => {
      if (projectExportDefaults) setProjectExportDefaultsInCache(queryClient, projectExportDefaults);
    },
    onError: showErrorToast,
  });
  // In the order they were asked for, which is also the order in which the main process saves them.
  const patchesBeingSaved = useMutationState({
    filters: { mutationKey: CHANGE_MUTATION_KEY, status: "pending" },
    select: ({ state }) => state.variables as Partial<ProjectExportDefaults>,
  });
  const projectExportDefaults = patchesBeingSaved.reduce<ProjectExportDefaults>(
    (changedDefaults, patch) => ({ ...changedDefaults, ...patch }),
    savedProjectExportDefaults,
  );
  return {
    projectExportDefaults,
    changeProjectExportDefaults: (patch: Partial<ProjectExportDefaults>) => changeMutation.mutate(patch),
    chooseExportFolder: () => chooseExportFolderMutation.mutate(),
  };
}
