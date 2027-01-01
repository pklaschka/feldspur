import type { DatasetInfo } from "@feldspur/core/model";
import { cleanDataset } from "@feldspur/media/dataset";

/** Whether two sets of details say the same once blanks and empty fields are gone. */
export function isSameDataset(datasetA: DatasetInfo, datasetB: DatasetInfo): boolean {
  return JSON.stringify(cleanDataset(datasetA)) === JSON.stringify(cleanDataset(datasetB));
}
