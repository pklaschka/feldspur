/**
 * Finds the recordings that a recording continues. Shared by the main process, which links recordings
 * (`apps/desktop/src/main/project/follow-ups.ts`), and the room “Material”, which checks whether the chosen ones form a
 * chain (`apps/desktop/src/renderer/rooms/material/model/recordingChain.ts`).
 */

/**
 * The recordings that a recording continues, directly or through others, the nearest first.
 *
 * @param sourceById The files of the session by id.
 * @returns Their ids. If the links in a project file form a cycle, each id appears once and `sourceId` itself comes
 *   last.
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
  // Stop at a cycle, or a damaged project file would hang the app.
  while (continuedSourceId && !continuedSourceIds.includes(continuedSourceId)) {
    continuedSourceIds.push(continuedSourceId);
    continuedSourceId = sourceById.get(continuedSourceId)?.continuesSourceId;
  }
  return continuedSourceIds;
}
