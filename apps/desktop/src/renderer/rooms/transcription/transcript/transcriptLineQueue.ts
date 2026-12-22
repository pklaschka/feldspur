/**
 * Runs jobs strictly one after the other, so lines created in quick succession reach the project in the order they
 * were typed. A job that fails does not hold up the ones after it.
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
