/**
 * Runs jobs strictly one after the other, so changes made in quick succession (lines typed, a text saved while it is
 * typed on) reach the project in their order. A job that fails does not hold up the ones after it.
 */
export function createSerialQueue(): { run<Result>(job: () => Promise<Result>): Promise<Result> } {
  let lastJob: Promise<unknown> = Promise.resolve();
  return {
    /** Queues a job; the promise settles with the job's own result or error. */
    run<Result>(job: () => Promise<Result>): Promise<Result> {
      const queuedJob = lastJob.then(job);
      lastJob = queuedJob.catch(() => {});
      return queuedJob;
    },
  };
}
