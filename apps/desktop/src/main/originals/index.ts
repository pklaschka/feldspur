/** Door of `originals`: checking, finding and relinking the original files of a project. */
export {
  acceptNewVersion,
  checkOriginals,
  findUnreachableSourcesForAnalysis,
  getAllSources,
  getExpectedOriginalStates,
  getQuickFileChecks,
  type OriginalsErrors,
  relinkDuplicates,
  relinkFile,
  searchOriginals,
  searchOriginalsAmong,
} from "./originals.ts";
export { checkProjectOriginals, getProjectOriginals } from "./project-originals.ts";
