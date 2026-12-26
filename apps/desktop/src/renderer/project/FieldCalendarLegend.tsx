/** The legend of the field calendar (`FieldCalendar.tsx`): which sign stands for which kind of material. */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { CALENDAR_KINDS, type CalendarKind } from "@feldspur/media/field-calendar";
import { CalendarMarkSign } from "./CalendarMarkSign.tsx";
import styles from "./FieldCalendarLegend.module.css";

/** Names of the kinds in the legend, next to their signs (`CalendarMarkSign`). */
const CALENDAR_KIND_TEXT = {
  // lingui-set comment="Field calendar, legend: a kind of material"
  audio: msg`Ton`,
  video: msg`Video`,
  photo: msg`Fotos`,
  diary: msg`Tagebuch`,
  // lingui-reset
} as const satisfies Record<CalendarKind, MessageDescriptor>;

/**
 * The legend below the rows of the field calendar: the sign of each kind (`CalendarMarkSign`) with its name, and that
 * only sessions with a tick count in key figures and graphic.
 */
export function FieldCalendarLegend() {
  const { i18n } = useLingui();
  return (
    <div className={styles.fieldCalendarLegend}>
      <ul className={styles.legendKinds}>
        {CALENDAR_KINDS.map((kind) => (
          <li key={kind} className={styles.legendKind}>
            <CalendarMarkSign calendarMarkKind={kind} isInLegend />
            {i18n._(CALENDAR_KIND_TEXT[kind])}
          </li>
        ))}
      </ul>
      <p className={styles.legendTickRule}>
        <Trans>Einsätze mit Häkchen gehen in Kennwerte und Grafik ein.</Trans>
      </p>
    </div>
  );
}
