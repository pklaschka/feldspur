/**
 * The bar above the typing-up sheet: which entry is open, when it was noted, and the switch “Ganze Scanseite zeigen”.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import type { ReactNode } from "react";
import type { DiaryEntryView } from "../../../../shared/api.ts";
import { toHourMinutePlainTimeString } from "../../../session/index.ts";
import { LinkButton, Switch } from "../../../ui/index.ts";
import { transcription } from "../store.ts";
import { isContextDiaryEntry } from "./typingUpOrder.ts";
import styles from "./DiaryTypingUpBar.module.css";

/** Properties of `SheetBar`. */
export interface SheetBarProps {
  /** The short label of what is open (“T-02”, “K 2”). */
  label: string;
  /** Whether it is a context item: its label then has the colour of context, not of the diary. */
  isContext: boolean;
  /** What is open, in words (“Eintrag 2 von 3”, “Kontext”). */
  title: ReactNode;
  /** When it was noted and what it refers to, or “ohne Uhrzeit”. */
  detail: ReactNode;
  /** What stands at the right end: the switch, a link. */
  children?: ReactNode;
}

/**
 * The line above a sheet of the room “Transkription”: short label, what is open as a heading, a muted detail, and at
 * the right end whatever the sheet offers there.
 */
export function SheetBar(props: SheetBarProps) {
  return (
    <div className={styles.sheetBar}>
      <b className={styles.label} data-context={props.isContext || undefined}>
        {props.label}
      </b>
      <h3 className={styles.title}>{props.title}</h3>
      <span className={styles.detail}>{props.detail}</span>
      <span className={styles.actions}>{props.children}</span>
    </div>
  );
}

/** When an entry was noted and which stretch it looks back on (“notiert 10:56, bezieht sich auf 10:41 – 10:56”). */
function NotedAtDetail({ diaryEntry }: { diaryEntry: DiaryEntryView }) {
  const notedAtPlainTimeString = diaryEntry.notedAtPlainTimeString;
  if (notedAtPlainTimeString === null)
    return (
      <Trans comment="Bar above the typing-up sheet of the room “Transkription”: the open diary entry or context item has no time">
        ohne Uhrzeit
      </Trans>
    );
  const lookbackRange = diaryEntry.lookbackRange;
  if (lookbackRange === null || lookbackRange.startPlainDateTimeMs >= lookbackRange.endPlainDateTimeMs)
    return (
      <Trans comment="Bar above the typing-up sheet of the room “Transkription”: when the open diary entry was noted; {notedAtPlainTimeString}: a time like 10:56">
        notiert {notedAtPlainTimeString}
      </Trans>
    );
  const lookbackStartPlainTimeString = toHourMinutePlainTimeString(lookbackRange.startPlainDateTimeMs);
  const lookbackEndPlainTimeString = toHourMinutePlainTimeString(lookbackRange.endPlainDateTimeMs);
  return (
    <Trans comment="Bar above the typing-up sheet of the room “Transkription”: when the open diary entry was noted and which stretch of the day it tells about; all three are times like 10:56">
      notiert {notedAtPlainTimeString}, bezieht sich auf {lookbackStartPlainTimeString} – {lookbackEndPlainTimeString}
    </Trans>
  );
}

/** Properties of `DiaryTypingUpBar`. */
export interface DiaryTypingUpBarProps {
  diaryEntry: DiaryEntryView;
  /** Where the entry stands among the entries of its scan (“Eintrag 2 von 3”). */
  diaryEntryNumberOnScan: number;
  diaryEntryCountOnScan: number;
  /** Leads to the next entry that is not typed up; `null` while the link is not offered. */
  onShowNextOpenStop: (() => void) | null;
}

/**
 * The bar above the typing-up sheet: the scan's short label (“T-02”) and “Eintrag 2 von 3” (for a context item “K 2”
 * and “Kontext”), when the entry was noted, the link “Zum nächsten ohne Text” while the open entry is typed up and
 * others wait, and the switch “Ganze Scanseite zeigen”, which is off the table for an entry without a scan.
 */
export function DiaryTypingUpBar(props: DiaryTypingUpBarProps) {
  const { t } = useLingui();
  const { diaryEntry, diaryEntryNumberOnScan, diaryEntryCountOnScan } = props;
  const isContext = isContextDiaryEntry(diaryEntry);
  const isShowingWholeScanPage = transcription.useValue((state) => state.isShowingWholeScanPage);
  const hasScan = diaryEntry.frames.length > 0;
  return (
    <SheetBar
      // “T-02 · 2” names the scan before the dot; a context item's whole label is its name.
      label={isContext ? diaryEntry.label : (diaryEntry.label.split(" · ")[0] ?? diaryEntry.label)}
      isContext={isContext}
      title={
        isContext
          ? t({
              comment: "Bar above the typing-up sheet of the room “Transkription”: what is open is a context item",
              message: "Kontext",
            })
          : t({
              comment:
                "Bar above the typing-up sheet of the room “Transkription”: which of the diary entries of this scan is open",
              message: `Eintrag ${diaryEntryNumberOnScan} von ${diaryEntryCountOnScan}`,
            })
      }
      detail={<NotedAtDetail diaryEntry={diaryEntry} />}
    >
      {props.onShowNextOpenStop && (
        <LinkButton onClick={props.onShowNextOpenStop}>
          <Trans comment="Link in the bar above the typing-up sheet: saves and opens the next diary entry that is not typed up yet">
            Zum nächsten ohne Text
          </Trans>
        </LinkButton>
      )}
      <Switch
        checked={hasScan && isShowingWholeScanPage}
        disabled={!hasScan}
        onChange={() => transcription.send({ type: "toggleWholeScanPage" })}
      >
        <Trans comment="Switch above the typing-up sheet: shows the whole scanned page with all frames instead of only the part framed for this entry">
          Ganze Scanseite zeigen
        </Trans>
      </Switch>
    </SheetBar>
  );
}
