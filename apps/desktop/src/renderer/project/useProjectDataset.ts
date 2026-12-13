/**
 * The dataset details of the whole project (#206): read with the overview's figures, saved as one step of the
 * project's history.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { DatasetInfo } from "@feldspur/core/model";
import type { ProjectOverview } from "../../shared/api.ts";
import { getProjectOverviewQuery, usePlatform } from "../platform/index.ts";

/**
 * The project's details and the call that saves them.
 *
 * @returns `dataset` and `researchers` (both `undefined` until read), `error` of reading, and `save`, a mutation
 *   that takes the details and puts the saved ones into the cache.
 */
export function useProjectDataset() {
  const platform = usePlatform();
  const client = useQueryClient();
  const query = getProjectOverviewQuery(platform);
  const { data, error } = useQuery(query);
  const saveMutation = useMutation({
    mutationFn: (dataset: DatasetInfo) => platform.setProjectDataset(dataset),
    onSuccess: (dataset) =>
      client.setQueryData(query.queryKey, (old: ProjectOverview | undefined) => old && { ...old, dataset }),
  });
  return { dataset: data?.dataset, researchers: data?.researchers, error, saveMutation };
}
