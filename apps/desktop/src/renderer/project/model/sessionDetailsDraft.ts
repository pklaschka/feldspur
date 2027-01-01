/**
 * What the dialog “Einsatzdaten” holds while it is open (the draft), and what of it differs from the project and can
 * be saved.
 */
import type { DatasetInfo } from "@feldspur/core/model";
import { cleanDataset } from "@feldspur/media/dataset";
import type { SessionPatch, SessionView } from "../../../shared/api/index.ts";
import { LONGEST_LOOKBACK_DURATION } from "../../../shared/lookback.ts";
import { isSameDataset } from "./dataset.ts";

/** A field's name and its value, as typed. */
export type ExtraPair = [fieldName: string, fieldValue: string];

/** What the form holds while it is open. Texts as typed; `getSessionPatch` turns them into what is saved. */
export interface SessionDetailsDraft {
  title: string;
  /**
   * The day in the field as the date input gives it (`2026-09-14`); empty while none is typed, also when the date waits
   * for the material (`FieldSession.isDateUnknown`).
   */
  plainDateString: string;
  /** The date follows the material until one is typed (`FieldSession.isDateFollowingMaterial`). */
  isDateFollowingMaterial: boolean;
  place: string;
  timeZone: string;
  /** How many minutes a diary entry reaches back, as typed. */
  lookbackMinutesText: string;
  extraPairs: ExtraPair[];
  /** Dataset details that hold for this session only; an empty field counts as in the project. */
  dataset: DatasetInfo;
}

/** Most minutes a diary entry may reach back (`LONGEST_LOOKBACK_DURATION`). */
const LOOKBACK_MAX_MINUTES = LONGEST_LOOKBACK_DURATION.total("minutes");

/** The form's fields filled with what the project holds for the session, the diary lookback as text for its field. */
export function toSessionDetailsDraft(sessionView: SessionView): SessionDetailsDraft {
  const { session } = sessionView;
  return {
    title: session.title,
    plainDateString: session.isDateUnknown ? "" : session.date,
    isDateFollowingMaterial: session.isDateFollowingMaterial,
    place: session.place,
    timeZone: session.timeZone,
    lookbackMinutesText: String(sessionView.diaryLookbackMinutes),
    extraPairs: Object.entries(session.extra),
    dataset: session.dataset,
  };
}

/**
 * The pairs as they are saved.
 *
 * @returns Names and values without surrounding blanks; pairs without a name are dropped.
 */
export function toExtraRecord(extraPairs: readonly ExtraPair[]): Record<string, string> {
  return Object.fromEntries(
    extraPairs
      .filter(([fieldName]) => fieldName.trim())
      .map(([fieldName, fieldValue]) => [fieldName.trim(), fieldValue.trim()]),
  );
}

/** Minutes from the text of the field; a comma counts as a decimal point. `null` for anything but 0 to 1440. */
export function parseLookbackMinutes(lookbackMinutesText: string): number | null {
  const minutes = Number(lookbackMinutesText.trim().replace(",", "."));
  const isInRange = Number.isFinite(minutes) && minutes >= 0 && minutes <= LOOKBACK_MAX_MINUTES;
  return lookbackMinutesText.trim() && isInRange ? minutes : null;
}

/**
 * What differs between the form and the project, as the fields to save.
 *
 * @param draft The form as typed.
 * @param savedDraft The same fields as the project has them (`toSessionDetailsDraft(sessionView)`).
 * @returns Only fields that changed and can be saved: a name left empty, a missing date and a reach that is no
 *   number of minutes stay out (their field says what is wrong). `null` if nothing is left.
 */
export function getSessionPatch(draft: SessionDetailsDraft, savedDraft: SessionDetailsDraft): SessionPatch | null {
  const sessionPatch: SessionPatch = {};
  const title = draft.title.trim();
  if (title && title !== savedDraft.title) sessionPatch.title = title;
  // A date typed over one that followed the material is set by hand, even if it is the same day.
  const isDateSetAnew = draft.isDateFollowingMaterial !== savedDraft.isDateFollowingMaterial;
  if (draft.plainDateString && (draft.plainDateString !== savedDraft.plainDateString || isDateSetAnew)) {
    sessionPatch.plainDateString = draft.plainDateString;
  }
  // Only “Änderungen verwerfen” goes back to a date that follows the material.
  if (draft.isDateFollowingMaterial && !savedDraft.isDateFollowingMaterial) sessionPatch.isDateFollowingMaterial = true;
  if (draft.place.trim() !== savedDraft.place) sessionPatch.place = draft.place.trim();
  if (draft.timeZone !== savedDraft.timeZone) sessionPatch.timeZone = draft.timeZone;
  const lookbackMinutes = parseLookbackMinutes(draft.lookbackMinutesText);
  if (lookbackMinutes !== null && lookbackMinutes !== parseLookbackMinutes(savedDraft.lookbackMinutesText)) {
    sessionPatch.diaryLookbackMinutes = lookbackMinutes;
  }
  const extra = toExtraRecord(draft.extraPairs);
  if (JSON.stringify(extra) !== JSON.stringify(toExtraRecord(savedDraft.extraPairs))) sessionPatch.extra = extra;
  if (!isSameDataset(draft.dataset, savedDraft.dataset)) sessionPatch.dataset = cleanDataset(draft.dataset);
  return Object.keys(sessionPatch).length ? sessionPatch : null;
}
