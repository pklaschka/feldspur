import { useIsMutating, useMutation, useQueryClient } from "@tanstack/react-query";
import { setSessionView, usePlatform } from "../../platform/index.ts";

/** Key of the mutation that measures the volume level of a recording; the recording's id is its variable. */
const VOLUME_LEVEL_MEASURE_MUTATION_KEY = ["volumeLevelMeasure"] as const;

/**
 * Measures the volume level of one recording (“Pegel messen”): the main process decodes the whole file, which takes a
 * while, and answers with the session's new view, which goes straight into the cache. Measuring changes nothing a
 * person entered, so it is no step of the project's history.
 *
 * The callbacks stand at the mutation, so the reply is taken in also when the sidebar was closed meanwhile; and
 * whether a measurement runs is asked of the mutations themselves, so a sidebar opened again for the same recording
 * knows it (`isMeasuring`) and does not start a second one.
 *
 * @param sessionId The session whose view the reply replaces.
 * @param sourceId The recording to measure.
 * @returns `measureMutation`, whose `mutate()` starts measuring, and `isMeasuring`: a measurement of this recording
 *   runs, whoever started it.
 */
export function useVolumeLevelMeasureMutation(sessionId: string, sourceId: string) {
  const platform = usePlatform();
  const client = useQueryClient();
  const measureMutation = useMutation({
    mutationKey: VOLUME_LEVEL_MEASURE_MUTATION_KEY,
    mutationFn: (measuredSourceId: string) => platform.measureVolumeLevel(measuredSourceId),
    onSuccess: (sessionView) => setSessionView(client, sessionId, sessionView),
  });
  const isMeasuring =
    useIsMutating({
      mutationKey: VOLUME_LEVEL_MEASURE_MUTATION_KEY,
      predicate: (mutation) => mutation.state.variables === sourceId,
    }) > 0;
  return { measureMutation, isMeasuring };
}
