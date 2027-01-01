/**
 * What the project exports by default (= „Vorgaben für die Ausgabe“), and the calls that change it. Each change is
 * saved at once, as one step of the project's history. Used by the page “Vorgaben für die Ausgabe” and, for the export
 * folder, by the dialog “Alle Einsätze ausgeben”.
 */
import { useLingui } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ProjectExportDefaults } from "../../../../shared/api/index.ts";
import {
  getProjectExportDefaultsQuery,
  setProjectExportDefaultsInCache,
  usePlatform,
  type Platform,
} from "../../../platform/index.ts";
import { announce, SAVED } from "../../../ui/index.ts";

/** The project's defaults and how to change them, as `useProjectExportDefaults` returns them. */
export interface ProjectExportDefaultsHandle {
  /** `undefined` until they are read. */
  projectExportDefaults: ProjectExportDefaults | undefined;
  /** Why the defaults could not be read, or why the last change was not saved. */
  error: Error | null;
  /** When the last change was saved, in ms since 1970; 0 before the first one and while one is being saved. */
  savedAt: number;
  /** Whether the system's folder dialog is open or a change is being saved. */
  isChanging: boolean;
  /** Changes some of the defaults. The main process keeps them in step (no viewer without the montage video). */
  changeProjectExportDefaults: (patch: Partial<ProjectExportDefaults>) => void;
  /** Asks for the export folder with the system's folder dialog. */
  chooseExportFolder: () => void;
}

/** A call that changes the defaults; it answers the changed ones, or `null` if its dialog was cancelled. */
type ProjectExportDefaultsChange = (platform: Platform) => Promise<ProjectExportDefaults | null>;

/** Reads the project's defaults for the export and offers the calls that change them. */
export function useProjectExportDefaults(): ProjectExportDefaultsHandle {
  const { t } = useLingui();
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const { data: projectExportDefaults, error: readingError } = useQuery(getProjectExportDefaultsQuery(platform));
  const changeMutation = useMutation({
    mutationFn: (change: ProjectExportDefaultsChange) => change(platform),
    onSuccess: (changedProjectExportDefaults) => {
      if (!changedProjectExportDefaults) return;
      setProjectExportDefaultsInCache(queryClient, changedProjectExportDefaults);
      announce(t(SAVED));
    },
  });
  return {
    projectExportDefaults,
    error: changeMutation.error ?? readingError,
    savedAt: changeMutation.data ? changeMutation.submittedAt : 0,
    isChanging: changeMutation.isPending,
    changeProjectExportDefaults: (patch) =>
      changeMutation.mutate(({ setProjectExportDefaults }) => setProjectExportDefaults(patch)),
    chooseExportFolder: () => changeMutation.mutate(({ chooseExportFolder }) => chooseExportFolder()),
  };
}
