/** “Ordner prüfen…” from anywhere: any folder with a checksum list, also one that came back from someone else. */
import { useIsMutating, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCommand } from "../commands/index.ts";
import {
  getOutputFolderCheckRunQuery,
  OUTPUT_FOLDER_CHECK_MUTATION_KEY,
  setOutputFolderCheckOutcome,
  usePlatform,
} from "../platform/index.ts";
import { PROJECT_COMMANDS } from "../project/index.ts";

/**
 * Attaches the command: asks for a folder, checks it and puts how that ended into the cache
 * (`getOutputFolderCheckOutcomeQuery`), where whoever shows results of checks finds it. Off while a check runs. Call it
 * once, at the root.
 */
export function useOutputFolderCheckCommand(): void {
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const { data: outputFolderCheckRun } = useQuery(getOutputFolderCheckRunQuery(platform));
  const startingCount = useIsMutating({ mutationKey: OUTPUT_FOLDER_CHECK_MUTATION_KEY });
  const checkMutation = useMutation({
    mutationKey: OUTPUT_FOLDER_CHECK_MUTATION_KEY,
    mutationFn: () => platform.checkOutputFolder(),
    onMutate: () => setOutputFolderCheckOutcome(queryClient, null),
    // Null: the folder dialog or the check was cancelled.
    onSuccess: (folderCheck) =>
      folderCheck && setOutputFolderCheckOutcome(queryClient, { kind: "checked", folderCheck }),
    onError: (error) => setOutputFolderCheckOutcome(queryClient, { kind: "failed", error }),
  });
  useCommand(
    PROJECT_COMMANDS.checkOutputFolder,
    () => checkMutation.mutate(),
    !outputFolderCheckRun && startingCount === 0,
  );
}
