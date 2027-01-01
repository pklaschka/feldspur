import { restoreFromWire } from "@feldspur/core/errors";
import { useIsMutating, useMutation, useQueryClient } from "@tanstack/react-query";
import { resetVolumeLevelsMeasurement, setSessionView, usePlatform } from "../../../../platform/index.ts";

/** Key of the mutation that measures the volume level of a recording; the recording's id is its variable. */
const VOLUME_LEVEL_MEASURE_MUTATION_KEY = ["volumeLevelMeasure"] as const;
/** Key of the mutation that measures every recording of a session still unmeasured; the session's id is its variable. */
const VOLUME_LEVELS_MEASURE_MUTATION_KEY = ["volumeLevelsMeasure"] as const;

/**
 * Measures the volume level of one recording (“Pegel messen”): the main process decodes the whole file, which takes a
 * while, and answers with the session's new view, which goes straight into the cache. Measuring changes nothing a
 * person entered, so it is no step of the project's history.
 *
 * The callbacks are set on the mutation, so the reply is handled even if the sidebar was closed in the meantime; and
 * whether a measurement is running is read from the mutations themselves, so a sidebar opened again for the same
 * recording knows it (`isMeasuring`) and does not start a second one.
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

/**
 * Measures every recording of the session that is on “automatisch” and has no volume level yet (“Alle Dateien
 * messen”), like `useVolumeLevelMeasureMutation` for one: the reply replaces the session's view, and whether it runs
 * is asked of the mutations themselves, so every sidebar of the session knows it. How far it has come comes from the
 * main process into the cache (`getVolumeLevelsMeasurementQuery`).
 *
 * @returns `measureAllMutation`, whose `mutate()` starts it; `isMeasuringAll`: it runs for this session; `error`:
 *   why it failed, or which files could not be read (`null`: nothing to say).
 */
export function useAllVolumeLevelsMeasureMutation(sessionId: string) {
  const platform = usePlatform();
  const client = useQueryClient();
  const measureAllMutation = useMutation({
    mutationKey: VOLUME_LEVELS_MEASURE_MUTATION_KEY,
    mutationFn: (measuredSessionId: string) => platform.measureVolumeLevels(measuredSessionId),
    // The progress shown starts empty, not with the numbers of the run before.
    onMutate: (measuredSessionId) => resetVolumeLevelsMeasurement(client, measuredSessionId),
    onSuccess: (reply, measuredSessionId) => setSessionView(client, measuredSessionId, reply.sessionView),
  });
  const failed = measureAllMutation.data?.failed;
  const error = measureAllMutation.error ?? (failed ? restoreFromWire(failed) : null);
  const isMeasuringAll =
    useIsMutating({
      mutationKey: VOLUME_LEVELS_MEASURE_MUTATION_KEY,
      predicate: (mutation) => mutation.state.variables === sessionId,
    }) > 0;
  return { measureAllMutation, isMeasuringAll, error };
}
