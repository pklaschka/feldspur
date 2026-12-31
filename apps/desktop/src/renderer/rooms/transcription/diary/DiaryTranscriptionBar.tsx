/**
 * The bar above the diary transcription sheet: which entry is open, when it was noted, and the switch “Ganze Scanseite
 * zeigen”.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import type { DiaryEntryView } from "../../../../shared/api.ts";
import { toHourMinutePlainTimeString } from "../../../session/index.ts";
import { LinkButton, Switch } from "../../../ui/index.ts";
import { transcription } from "../store.ts";
import { isContextDiaryEntry } from "./progress/diaryTranscriptionOrder.ts";
import { SheetBar } from "./SheetBar.tsx";

/** Properties of `DiaryTranscriptionBar`. */
export interface DiaryTranscriptionBarProps {
  diaryEntry: DiaryEntryView;
  /** Where the entry stands among the entries of its scan (“Eintrag 2 von 3”). */
  diaryEntryNumberOnScan: number;
  diaryEntryCountOnScan: number;
  /** Leads to the next entry that is not typed up; `null` while the link is not offered. */
  onShowNextUntranscribedDiaryEntry: (() => void) | null;
}

/**
 * The bar above the diary transcription sheet: when the entry was noted, large, the scan's short label (“T-02”) and
 * “Eintrag 2 von 3” (for a context item “K 2” and “Kontext”), what the entry refers to, the link “Zum nächsten ohne Text” while the open entry is typed
 * up and others wait, and the switch “Ganze Scanseite zeigen”, which is off the table for an entry without a scan.
 */
export function DiaryTranscriptionBar(props: DiaryTranscriptionBarProps) {
  const { t } = useLingui();
  const { diaryEntry, diaryEntryNumberOnScan, diaryEntryCountOnScan } = props;
  const isContext = isContextDiaryEntry(diaryEntry);
  const isShowingWholeScanPage = transcription.useValue((state) => state.isShowingWholeScanPage);
  const hasScan = diaryEntry.frames.length > 0;
  return (
    <SheetBar
      // “T-02 · 2” names the scan before the dot; a context item's whole label is its name.
      label={isContext ? diaryEntry.label : (diaryEntry.label.split(" · ")[0] ?? diaryEntry.label)}
      labelColorSourceKind={isContext ? "other" : "diary"}
      plainTimeString={diaryEntry.notedAtPlainTimeString}
      title={
        isContext
          ? t({
              comment:
                "Bar above the diary transcription sheet of the room “Transkription”: what is open is a context item",
              message: "Kontext",
            })
          : t({
              comment:
                "Bar above the diary transcription sheet of the room “Transkription”: which of the diary entries of this scan is open",
              message: `Eintrag ${diaryEntryNumberOnScan} von ${diaryEntryCountOnScan}`,
            })
      }
      detail={<NotedAtDetail diaryEntry={diaryEntry} />}
    >
      {props.onShowNextUntranscribedDiaryEntry && (
        <LinkButton onClick={props.onShowNextUntranscribedDiaryEntry}>
          <Trans comment="Link in the bar above the diary transcription sheet: saves and opens the next diary entry that is not typed up yet">
            Zum nächsten ohne Text
          </Trans>
        </LinkButton>
      )}
      <Switch
        checked={hasScan && isShowingWholeScanPage}
        disabled={!hasScan}
        onChange={() => transcription.send({ type: "toggleWholeScanPage" })}
      >
        <Trans comment="Switch above the diary transcription sheet: shows the whole scanned page with all frames instead of only the part framed for this entry">
          Ganze Scanseite zeigen
        </Trans>
      </Switch>
    </SheetBar>
  );
}

/** What the time in front of the bar is, and which stretch the entry looks back on (“Notierzeit, bezieht sich auf 10:41 – 10:56”). */
function NotedAtDetail({ diaryEntry }: { diaryEntry: DiaryEntryView }) {
  if (diaryEntry.notedAtPlainTimeString === null)
    return (
      <Trans comment="Bar above the diary transcription sheet of the room “Transkription”: the open diary entry or context item has no time">
        ohne Uhrzeit
      </Trans>
    );
  const lookbackRange = diaryEntry.lookbackRange;
  if (lookbackRange === null || lookbackRange.startPlainDateTimeMs >= lookbackRange.endPlainDateTimeMs)
    return (
      <Trans comment="Bar above the diary transcription sheet of the room “Transkription”, beside a large time like 10:56: this is when the open diary entry was noted">
        Notierzeit
      </Trans>
    );
  const lookbackStartPlainTimeString = toHourMinutePlainTimeString(lookbackRange.startPlainDateTimeMs);
  const lookbackEndPlainTimeString = toHourMinutePlainTimeString(lookbackRange.endPlainDateTimeMs);
  return (
    <Trans comment="Bar above the diary transcription sheet of the room “Transkription”, beside a large time like 10:56: this is when the open diary entry was noted, and which stretch of the day it tells about; both are times like 10:41">
      Notierzeit, bezieht sich auf <time dateTime={lookbackStartPlainTimeString}>{lookbackStartPlainTimeString}</time> –{" "}
      <time dateTime={lookbackEndPlainTimeString}>{lookbackEndPlainTimeString}</time>
    </Trans>
  );
}
