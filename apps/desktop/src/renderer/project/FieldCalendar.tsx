/**
 * The field calendar of the overview: all sessions one below the other on one clock axis, so the days can be compared
 * (when was recorded, how long, where are gaps); on request grouped by place. A tick per session decides what counts
 * in the key figures (`Metrics.tsx`) and in the graphic, which the main process saves as SVG (`saveFieldCalendar`).
 *
 * **Structure:** a list (`<ul>`) whose grid sets the columns for all rows (`.days` in `FieldCalendar.module.css`).
 * Its first item is the row of hours above the tracks (`AxisRow`), then per place a caption (only when grouped) and
 * one `CalendarRow` per session. Below the list the legend of the kinds.
 *
 * **The axis** is computed once over all sessions (`getCalendarAxis`): clock times as ms since midnight of each session's
 * own date, from the full hour before the earliest mark to the one after the latest. It does not change when ticks are
 * set or removed, so the rows stay where they are. Places on it are percentages of its width (`position`).
 *
 * **The pointer line:** moving the pointer over any track shows one line through all rows and the clock time above
 * it. The list holds both as a CSS variable (`--pointer-axis-percent`) and a data attribute (`data-hover`), set directly
 * on the element (`showHoverAt`), so moving the pointer redraws no row.
 */
import type { PlainDateTimeMs } from "@feldspur/core/time";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { useMutation } from "@tanstack/react-query";
import { CALENDAR_KINDS, getCalendarAxis, formatHourLabel, type CalendarKind } from "@feldspur/media/field-calendar";
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { useRef, useState } from "react";
import type { OverviewSession } from "../../shared/api.ts";
import { ErrorNote, useErrorToast } from "../errors/index.ts";
import { readStored, usePlatform, writeStored } from "../platform/index.ts";
import { Button, toCSSVars, Sheet, Switch } from "../ui/index.ts";
import { getCalendarDays, formatFromDayStartMsLabel, placeGroups, getAxisPercent, type Axis } from "./calendar.ts";
import { CalendarMarkSign } from "./CalendarMarkSign.tsx";
import { CalendarRow } from "./CalendarRow.tsx";
import styles from "./FieldCalendar.module.css";

/** Where this computer remembers whether the calendar is grouped by place (`"1"` or `"0"`). */
const BY_PLACE_KEY = "feldspur.overview-by-place";

/** Names of the kinds in the legend, next to their signs (`CalendarMarkSign`). */
const KIND_LABEL = {
  // lingui-set comment="Field calendar, legend: a kind of material"
  audio: msg`Ton`,
  video: msg`Video`,
  photo: msg`Fotos`,
  diary: msg`Tagebuch`,
  // lingui-reset
} as const satisfies Record<CalendarKind, MessageDescriptor>;

/**
 * The sheet “Feldkalender”: the switch “Nach Ort gruppieren”, the button that saves the graphic, the list of rows on
 * the shared axis and the legend.
 *
 * @param props.sessions All sessions, by date.
 * @param props.skipped Ids of the sessions without a tick: they do not count in key figures and graphic.
 * @param props.onToggle Sets or removes a session's tick.
 * @param props.onOpenAt Opens a session's timeline at a time as the timeline counts it (local ms); `undefined` just
 *   opens it.
 */
// long-function: head, axis, rows and legend share the axis and the choice; apart they would pass both around
export function FieldCalendar(props: {
  sessions: readonly OverviewSession[];
  skipped: ReadonlySet<string>;
  onToggle: (sessionId: string, chosen: boolean) => void;
  onOpenAt: (sessionId: string, plainDateTimeMs: PlainDateTimeMs | undefined) => void;
}) {
  const { i18n, t } = useLingui();
  const platform = usePlatform();
  const { sessions, skipped } = props;
  const [byPlace, setByPlace] = useState(() => readStored(BY_PLACE_KEY) === "1");
  const groups = byPlace ? placeGroups(sessions) : [{ place: null, sessions: [...sessions] }];
  // The axis spans all days, so it stays put while ticks are set and removed.
  const axis = getCalendarAxis(getCalendarDays(sessions));
  const shown = groups.flatMap((group) => group.sessions).filter((session) => !skipped.has(session.sessionId));
  const saveMutation = useMutation({
    // In the order shown, so grouped by place if that is on.
    mutationFn: () => platform.saveFieldCalendar(getCalendarDays(shown)),
  });
  // The clock time under the pointer: one line through all days. Set as a variable on the list, so moving the pointer
  // redraws no row. `axisFraction` is the place on the axis from 0 (left edge) to 1 (right edge), as `CalendarRow`
  // reports it.
  const days = useRef<HTMLUListElement>(null);
  const showHoverAt = (axisFraction: number | null) => {
    const list = days.current;
    if (!list) return;
    if (axisFraction === null) return void delete list.dataset.hover;
    list.dataset.hover = "";
    list.style.setProperty("--pointer-axis-percent", `${axisFraction * 100}%`);
    const pointerLabelElement = list.querySelector("[data-pointer-label]");
    if (pointerLabelElement)
      pointerLabelElement.textContent = formatFromDayStartMsLabel(
        axis.startFromDayStartMs + axisFraction * (axis.endFromDayStartMs - axis.startFromDayStartMs),
      );
  };
  return (
    <Sheet
      className={styles.fieldCalendar}
      heading={t({ comment: "Heading of the field calendar on the project overview", message: "Feldkalender" })}
      description={<Trans>Ein Klick in eine Spur öffnet die Zeitachse des Einsatzes an dieser Uhrzeit.</Trans>}
      actions={
        <div className={styles.tools}>
          <Switch
            checked={byPlace}
            onChange={(on) => {
              setByPlace(on);
              writeStored(BY_PLACE_KEY, on ? "1" : "0");
            }}
          >
            <Trans comment="Field calendar: switch that groups the sessions by their place">Nach Ort gruppieren</Trans>
          </Switch>
          <Button
            size="sm"
            disabled={shown.length === 0 || saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
          >
            <Trans comment="Field calendar: saves the calendar as an SVG file">Als Grafik speichern…</Trans>
          </Button>
        </div>
      }
    >
      {saveMutation.error && <ErrorNote error={saveMutation.error} />}
      <Saved path={saveMutation.data ?? null} />
      <ul ref={days} className={styles.days}>
        <AxisRow axis={axis} />
        {groups.map((group) => [
          group.place !== null && (
            <PlaceHeading key={`place:${group.place}`} place={group.place} sessionCount={group.sessions.length} />
          ),
          ...group.sessions.map((session) => (
            <CalendarRow
              key={session.sessionId}
              session={session}
              axis={axis}
              chosen={!skipped.has(session.sessionId)}
              onToggle={(chosen) => props.onToggle(session.sessionId, chosen)}
              onOpenAt={(plainDateTimeMs) => props.onOpenAt(session.sessionId, plainDateTimeMs)}
              onHover={showHoverAt}
            />
          )),
        ])}
      </ul>
      <p className={styles.legend}>
        {CALENDAR_KINDS.map((kind) => (
          <span key={kind} className={styles.kind}>
            <CalendarMarkSign kind={kind} legend />
            {i18n._(KIND_LABEL[kind])}
          </span>
        ))}
        <span className={styles.rule}>
          <Trans>Einsätze mit Häkchen gehen in Kennwerte und Grafik ein.</Trans>
        </span>
      </p>
    </Sheet>
  );
}

/**
 * The row of hours above the tracks: a label for every hour of `axis.ticks` at its percentage, in the tracks' column.
 * Past midnight the label counts on (“+1 02:00”). The dark label with the clock time under the pointer sits here too,
 * hidden until the list says the pointer is over a track; `showHoverAt` writes its text, `--pointer-axis-percent` its place.
 * Hidden from screen readers: the tracks name their session, and the hours carry no information of their own.
 */
function AxisRow(props: { axis: Axis }) {
  const { axis } = props;
  return (
    <li aria-hidden="true" className={styles.axis}>
      <div className={styles.hours}>
        {axis.ticks.map((tick) => {
          const hourAxisPercent = getAxisPercent(axis, tick);
          // At the edges flush with the track, so the hour does not stick out of the sheet.
          const edge = hourAxisPercent <= 0 ? "start" : hourAxisPercent >= 100 ? "end" : undefined;
          return (
            <span
              key={tick}
              className={styles.hour}
              data-edge={edge}
              style={toCSSVars({ "hour-axis-percent": `${hourAxisPercent}%` })}
            >
              {formatHourLabel(tick)}:00
            </span>
          );
        })}
        <span data-pointer-label className={styles.pointerLabel} />
      </div>
    </li>
  );
}

/**
 * Says where the graphic was saved and offers to show the file in the file manager. The live region is always there,
 * empty until a save, so screen readers hear the change.
 *
 * @param props.path Full path of the saved file; `null` before the first save.
 */
function Saved(props: { path: string | null }) {
  const platform = usePlatform();
  const showErrorToast = useErrorToast();
  const { path } = props;
  const fileName = path?.split(/[\\/]/).pop() ?? "";
  return (
    <p role="status" className={path ? styles.saved : undefined} data-visually-hidden={!path || undefined}>
      {path && (
        <>
          <span>
            <Trans comment="Field calendar: after saving the graphic; {fileName}: its file name">
              Gespeichert als {fileName}
            </Trans>
          </span>
          <Button size="sm" variant="ghost" onClick={() => platform.showInFolder(path).catch(showErrorToast)}>
            <Trans comment="Button: shows the saved file in the system's file manager">Im Ordner zeigen</Trans>
          </Button>
        </>
      )}
    </p>
  );
}

/** Caption above the sessions at one place, with how many there are; an empty place is “Ohne Ort”. */
function PlaceHeading({ place, sessionCount }: { place: string; sessionCount: number }) {
  return (
    <li className={styles.place}>
      {place || <Trans comment="Field calendar: caption of the sessions without a place">Ohne Ort</Trans>}
      <span className={styles.count}>
        <Plural
          comment="Field calendar: number of sessions at this place"
          value={sessionCount}
          one="# Einsatz"
          other="# Einsätze"
        />
      </span>
    </li>
  );
}
