/**
 * Which recordings a recording continues. The main process asks before it links recordings
 * (`apps/desktop/src/main/project/follow-ups.ts`), the room “Material” to tell whether the chosen ones are one chain
 * (`apps/desktop/src/renderer/rooms/material/model/recordingChain.ts`).
 */

/**
 * The recordings a recording continues, directly or through others, the nearest first.
 *
 * @param sourceById The files of the session by id.
 * @returns Their ids. In a project file where recordings continue each other in a circle, each comes once, `sourceId`
 *   itself last.
 * @example getContinuedSourceIds(sourceById, "c") // ["b", "a"] where c continues b and b continues a
 * @example getContinuedSourceIds(sourceById, "a") // [] where a continues nothing
 * @example getContinuedSourceIds(sourceById, "a") // ["b", "a"] where a and b continue each other
 */
export function getContinuedSourceIds(
  sourceById: ReadonlyMap<string, { continuesSourceId: string | null }>,
  sourceId: string,
): string[] {
  const continuedSourceIds: string[] = [];
  let continuedSourceId = sourceById.get(sourceId)?.continuesSourceId;
  // A project file with a circle in it must not hang the app.
  while (continuedSourceId && !continuedSourceIds.includes(continuedSourceId)) {
    continuedSourceIds.push(continuedSourceId);
    continuedSourceId = sourceById.get(continuedSourceId)?.continuesSourceId;
  }
  return continuedSourceIds;
}
