/** Door of `model`: what the overview and the settings of a project work out, as types and pure functions. */
export {
  type Axis,
  formatFromDayStartMsLabel,
  getAxisPercent,
  getCalendarDays,
  getPlainDateTimeMsAt,
  groupSessionsByPlace,
} from "./calendar.ts";
export { isSameDataset } from "./dataset.ts";
export {
  BLANK_PERSON,
  type FocusTarget,
  getEditedPeople,
  getEnterChange,
  getPeopleWithAdded,
  getPeopleWithoutRemoved,
  getTidiedPeople,
  isBlankPerson,
  type PersonDraft,
  type PersonListChange,
  toContributors,
  toPersonDrafts,
} from "./personDrafts.ts";
export { isNotBegun, isReadmeWritten, isSessionChoosable, sumIfKnown } from "./projectExport.ts";
export {
  type ExtraPair,
  getSessionPatch,
  parseLookbackMinutes,
  type SessionDetailsDraft,
  toSessionDetailsDraft,
} from "./sessionDetailsDraft.ts";
export { findAddedSessionId } from "./sessions.ts";
