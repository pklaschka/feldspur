/** Door of `project`: backups, change log, recent projects, researchers and citation. */
export { AUTO_BACKUP_CHECK_INTERVAL_DURATION_MS, type BackupErrors, getBackupCopyPath, AutoBackup } from "./backup.ts";
export { formatChangeLogCsv, formatSessionChangeLogCsv, getChangeLogSteps, getSessionStepsAfter } from "./changelog.ts";
export { cancelCitationLookup, type CitationErrors, getCitationInfo, lookupCitationDoi } from "./citation.ts";
export {
  chainRecordings,
  type FollowUpsErrors,
  linkGoProChapters,
  separateRecordings,
  setFollows,
} from "./follow-ups.ts";
export { findHistoryTarget } from "./history-target.ts";
export { forgetProject, getRecentProjects, refreshLastPlace, rememberLastPlace, rememberProject } from "./recent.ts";
export { cleanResearcher, getResearchers, type ResearchersErrors } from "./researchers.ts";
