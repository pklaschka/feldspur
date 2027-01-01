import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { getTooltipProps, Tooltip } from "../../../../ui/index.ts";
import { getTableKeys } from "../../../../model/index.ts";

/**
 * The tooltips of the controls every transcript line carries, each with its text and whether it says more than its
 * control's name (it is then read as the control's description).
 */
const TRANSCRIPT_LINE_TOOLTIPS = {
  /** At the time in front of a line, a button that moves the playback to the line's point. */
  seekToTranscriptLine: {
    text: msg({
      comment: "Tooltip of the time in front of a transcript line, a button, in the room “Transkription”",
      message: "An diese Stelle springen",
    }),
    describes: true,
  },
  /** At the icon button “Zeit hierher” beside the time of a line that is not being edited. */
  setTranscriptLineTimeToPosition: {
    text: msg({
      comment: "Tooltip of the icon button beside the time of a transcript line that is not being edited",
      message: "Zeit hierher: setzt die Zeitmarke dieser Zeile auf die Stelle, die du gerade hörst",
    }),
    describes: true,
  },
  /** At the stripe of an imported line that is not read yet; the line itself already says so to screen readers. */
  markTranscriptLineRead: {
    text: msg({
      comment: "Tooltip of the stripe at the left edge of an imported transcript line that was not looked at yet",
      message: "Importiert, noch nicht gelesen. Klick: als gelesen markieren",
    }),
    describes: false,
  },
} as const satisfies Record<string, { text: MessageDescriptor; describes: boolean }>;

/** A tooltip the controls of a transcript line share (`TRANSCRIPT_LINE_TOOLTIPS`). */
type TranscriptLineTooltipName = keyof typeof TRANSCRIPT_LINE_TOOLTIPS;

/**
 * The tooltips of the controls at the transcript lines, once for the whole list: with thousands of lines a tooltip per
 * row would be thousands of elements, so every row's time, “Zeit hierher” and stripe name the same three
 * (`getTranscriptLineTooltipProps`); the browser places the one that opens at the control that showed interest. Set it
 * once beside the list, outside its `<ul>`.
 *
 * @param props.tooltipIdPrefix What the ids of the three tooltips begin with: unique in the page, the same the rows
 *   get.
 */
export function TranscriptLineTooltips(props: { tooltipIdPrefix: string }) {
  const { t } = useLingui();
  return getTableKeys(TRANSCRIPT_LINE_TOOLTIPS).map((tooltipName) => (
    <Tooltip
      key={tooltipName}
      id={getTranscriptLineTooltipId(props.tooltipIdPrefix, tooltipName)}
      describes={TRANSCRIPT_LINE_TOOLTIPS[tooltipName].describes}
    >
      {t(TRANSCRIPT_LINE_TOOLTIPS[tooltipName].text)}
    </Tooltip>
  ));
}

/**
 * The attributes that tie a control of a transcript line to its shared tooltip: `<button {...props}>`.
 *
 * @param tooltipIdPrefix The `tooltipIdPrefix` of the list's `TranscriptLineTooltips`.
 */
export function getTranscriptLineTooltipProps(
  tooltipIdPrefix: string,
  tooltipName: TranscriptLineTooltipName,
): Record<string, string> {
  return getTooltipProps(
    getTranscriptLineTooltipId(tooltipIdPrefix, tooltipName),
    TRANSCRIPT_LINE_TOOLTIPS[tooltipName].describes,
  );
}

/** The id of one of the shared tooltips in the page. */
function getTranscriptLineTooltipId(tooltipIdPrefix: string, tooltipName: TranscriptLineTooltipName): string {
  return `${tooltipIdPrefix}-${tooltipName}`;
}
