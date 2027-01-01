/** The long jobs that run for a session of the open project, each to be cancelled; they end when the project closes. */

/** Collecting run per session, for cancelling. */
export const runningImports = new Map<string, AbortController>();

/** Sessions whose audio tracks are currently being analysed, for cancelling. */
export const runningAnalyses = new Map<string, AbortController>();

/** Sessions whose recordings are all being measured (“Alle Dateien messen”), for stopping when the project closes. */
export const runningVolumeMeasurements = new Map<string, AbortController>();
