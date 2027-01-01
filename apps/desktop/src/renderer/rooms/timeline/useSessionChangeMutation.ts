import type { SessionView } from "../../../shared/api/index.ts";
import type { Platform } from "../../platform/index.ts";

/**
 * One mutation for all changes the room makes to what a session holds: its episodes (move a boundary, add a mini
 * episode, reset the adjustments), the clocks of its devices (offset by hand, “Uhr stimmt”, reference clock) and its
 * decisions. Each reply is the session's new view, which goes straight into the cache; each change is a step of the
 * project's history, so it can be undone. `mutate` takes the call to make, such as
 * `(platform) => platform.resetEpisodes(id)`.
 *
 * It is the mutation of the module `files`, which the room “Material” and the dialog “Uhrzeit eintragen” use too;
 * named here so the room's files keep one place to take it from.
 */
export { useSessionChangeMutation } from "../../files/index.ts";

/** One change to what a session holds: the call to make, which answers with the session's new view. */
export type SessionChange = (platform: Platform) => Promise<SessionView>;
