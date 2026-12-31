/** Checks an import of a shared file; returns the message text, or null if it is fine. */
export function sharedImportProblem(source: string, options: { isTypeOnly: boolean }): string | null;

/** Checks an import of a model file, given the path it leads to; returns the message text, or null if it is fine. */
export function modelImportProblem(source: string, target: string): string | null;
