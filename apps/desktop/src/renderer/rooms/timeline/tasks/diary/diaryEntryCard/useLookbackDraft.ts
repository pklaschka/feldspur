import type { DiaryEntryView } from "../../../../../../shared/api/index.ts";
import { LONGEST_LOOKBACK_DURATION } from "../../../../../../shared/lookback.ts";
import { useDraft } from "../../../../../session/index.ts";
import type { SessionChange } from "../../../useSessionChangeMutation.ts";

/** The longest lookback that can be entered, in minutes (`LONGEST_LOOKBACK_DURATION`: a day). */
const MAX_LOOKBACK_MINUTES = LONGEST_LOOKBACK_DURATION.total("minutes");

/**
 * The field “Bezieht sich auf … Min. davor” of a diary entry as a draft (`useDraft`): what is typed stays a draft until
 * it is saved. Saving takes whole minutes up to a day, and only what changed; anything else puts the saved value back.
 * The session's own lookback saves as “no value of its own”.
 *
 * @param defaultLookbackMinutes The session's lookback in minutes, which holds while the entry has none of its own.
 * @returns `lookbackDraft` (the text in the field), `setLookbackDraft`, `discardLookbackDraft` (puts the saved value
 *   back) and `saveLookback`, the function for leaving the field and Enter.
 */
export function useLookbackDraft(
  diaryEntry: DiaryEntryView,
  defaultLookbackMinutes: number,
  onChange: (change: SessionChange) => Promise<unknown>,
) {
  const savedLookback = String(diaryEntry.lookbackMinutes ?? defaultLookbackMinutes);
  const [lookbackDraft, setLookbackDraft, discardLookbackDraft, saveLookbackOnce] = useDraft(savedLookback);
  const saveLookback = () => {
    const lookbackMinutes = /^\d+$/.test(lookbackDraft.trim()) ? Number(lookbackDraft.trim()) : null;
    if (lookbackMinutes === null || lookbackMinutes > MAX_LOOKBACK_MINUTES) return discardLookbackDraft();
    if (String(lookbackMinutes) === savedLookback) return discardLookbackDraft();
    saveLookbackOnce(String(lookbackMinutes), () =>
      onChange((platform) =>
        platform.patchDiaryEntry(diaryEntry.id, {
          // The session's own value again means: no value of its own.
          lookbackMinutes: lookbackMinutes === defaultLookbackMinutes ? null : lookbackMinutes,
        }),
      ),
    );
  };
  return { lookbackDraft, setLookbackDraft, discardLookbackDraft, saveLookback };
}
