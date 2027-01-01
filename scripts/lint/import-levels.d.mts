/** Whether a file must run everywhere, by its name or by its folder. */
export function runsEverywhere(path: string): boolean;

/** Checks an import of a shared file, given the path it leads to; returns the message text, or null if it is fine. */
export function sharedImportProblem(source: string, target: string, options: { isTypeOnly: boolean }): string | null;

/** Checks an import of a model file, given the path it leads to; returns the message text, or null if it is fine. */
export function modelImportProblem(source: string, target: string, options: { isTypeOnly: boolean }): string | null;
