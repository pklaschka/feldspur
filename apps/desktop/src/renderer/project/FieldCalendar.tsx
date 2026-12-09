/**
 * The field calendar of the overview: all sessions one below the other on one clock axis, so the days can be compared
 * (when was recorded, how long, where are gaps); on request grouped by place. A tick per session decides what counts
 * in the key figures (`Metrics.tsx`) and in the graphic, which the main process saves as SVG (`saveFieldCalendar`).
 *
 * **Structure:** a list (`<ul>`) whose grid sets the columns for all rows (`CALENDAR_COLUMNS` in `CalendarRow.tsx`).
 * Its first item is the row of hours above the tracks (`AxisRow`), then per place a caption (only when grouped) and
 * one `CalendarRow` per session. Below the list the legend of the kinds.
 *
 * **The axis** is computed once over all sessions (`calendarAxis`): clock times as ms since midnight of each session's
 * own date, from the full hour before the earliest mark to the one after the latest. It does not change when ticks are
 * set or removed, so the rows stay where they are. Places on it are percentages of its width (`position`).
 *
 * **The pointer line:** moving the pointer over any track shows one line through all rows and the clock time above
 * it. The list holds both as a CSS variable (`--at`, a percentage) and a data attribute (`data-hover`), set directly
 * on the element (`hoverAt`), so moving the pointer redraws no row.
 */
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { useMutation } from "@tanstack/react-query";
import { CALENDAR_KINDS, calendarAxis, hourLabel, type CalendarKind } from "@feldspur/media/field-calendar";
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { useRef, useState } from "react";
import type { OverviewSession } from "../../shared/api.ts";
import { ErrorNote } from "../errors/index.ts";
import { readStored, usePlatform, writeStored } from "../platform/index.ts";
import { Button, Sheet, Switch } from "../ui/index.ts";
import { calendarDays, clockLabel, placeGroups, position, type Axis } from "./calendar.ts";
import { CALENDAR_COLUMNS, CALENDAR_ROW, CALENDAR_TRACK, CalendarMarkSign, CalendarRow } from "./CalendarRow.tsx";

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
  onOpenAt: (sessionId: string, clock: number | undefined) => void;
}) {
  const { i18n, t } = useLingui();
  const platform = usePlatform();
  const { sessions, skipped } = props;
  const [byPlace, setByPlace] = useState(() => readStored(BY_PLACE_KEY) === "1");
  const groups = byPlace ? placeGroups(sessions) : [{ place: null, sessions: [...sessions] }];
  // The axis spans all days, so it stays put while ticks are set and removed.
  const axis = calendarAxis(calendarDays(sessions));
  const shown = groups.flatMap((group) => group.sessions).filter((session) => !skipped.has(session.sessionId));
  const save = useMutation({
    // In the order shown, so grouped by place if that is on.
    mutationFn: () => platform.saveFieldCalendar(calendarDays(shown)),
  });
  // The clock time under the pointer: one line through all days. Set as a variable on the list, so moving the pointer
  // redraws no row. `share` is the place on the axis from 0 (left edge) to 1 (right edge), as `CalendarRow` reports it.
  const days = useRef<HTMLUListElement>(null);
  const hoverAt = (share: number | null) => {
    const list = days.current;
    if (!list) return;
    if (share === null) return void delete list.dataset.hover;
    list.dataset.hover = "";
    list.style.setProperty("--at", `${share * 100}%`);
    const clock = list.querySelector("[data-clock]");
    if (clock) clock.textContent = clockLabel(axis.fromMs + share * (axis.toMs - axis.fromMs));
  };
  return (
    <Sheet
      className="@container"
      heading={t({ comment: "Heading of the field calendar on the project overview", message: "Feldkalender" })}
      description={<Trans>Ein Klick in eine Spur öffnet die Zeitachse des Einsatzes an dieser Uhrzeit.</Trans>}
      actions={
        <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
          <Switch
            checked={byPlace}
            onChange={(on) => {
              setByPlace(on);
              writeStored(BY_PLACE_KEY, on ? "1" : "0");
            }}
          >
            <Trans comment="Field calendar: switch that groups the sessions by their place">Nach Ort gruppieren</Trans>
          </Switch>
          <Button size="sm" disabled={shown.length === 0 || save.isPending} onClick={() => save.mutate()}>
            <Trans comment="Field calendar: saves the calendar as an SVG file">Als Grafik speichern…</Trans>
          </Button>
        </div>
      }
    >
      {save.error && <ErrorNote error={save.error} />}
      <Saved path={save.data ?? null} />
      <ul ref={days} className={`group/days ${CALENDAR_COLUMNS}`}>
        <AxisRow axis={axis} />
        {groups.map((group) => [
          group.place !== null && (
            <PlaceHeading key={`place:${group.place}`} place={group.place} count={group.sessions.length} />
          ),
          ...group.sessions.map((session) => (
            <CalendarRow
              key={session.sessionId}
              session={session}
              axis={axis}
              chosen={!skipped.has(session.sessionId)}
              onToggle={(chosen) => props.onToggle(session.sessionId, chosen)}
              onOpenAt={(at) => props.onOpenAt(session.sessionId, at)}
              onHover={hoverAt}
            />
          )),
        ])}
      </ul>
      <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted">
        {CALENDAR_KINDS.map((kind) => (
          <span key={kind} className="inline-flex items-center gap-1.5">
            <CalendarMarkSign kind={kind} legend />
            {i18n._(KIND_LABEL[kind])}
          </span>
        ))}
        <span className="ml-auto">
          <Trans>Einsätze mit Häkchen gehen in Kennwerte und Grafik ein.</Trans>
        </span>
      </p>
    </Sheet>
  );
}

/**
 * The row of hours above the tracks: a label for every hour of `axis.ticks` at its percentage, in the tracks' column.
 * Past midnight the label counts on (“+1 02:00”). The dark label with the clock time under the pointer sits here too,
 * hidden until the list says the pointer is over a track; `hoverAt` writes its text, `--at` its place.
 * Hidden from screen readers: the tracks name their session, and the hours carry no information of their own.
 */
function AxisRow(props: { axis: Axis }) {
  const { axis } = props;
  return (
    <li aria-hidden="true" className={`${CALENDAR_ROW} pb-1`}>
      <div className={`relative ${CALENDAR_TRACK} h-4`}>
        {axis.ticks.map((tick) => {
          const at = position(axis, tick);
          // At the edges flush with the track, so the hour does not stick out of the sheet.
          const shift = at <= 0 ? "" : at >= 100 ? "-translate-x-full" : "-translate-x-1/2";
          return (
            <span key={tick} className={`absolute text-xs text-muted tabular-nums ${shift}`} style={{ left: `${at}%` }}>
              {hourLabel(tick)}:00
            </span>
          );
        })}
        <span
          data-clock
          className="absolute -top-0.5 left-(--at) hidden -translate-x-1/2 rounded-sm bg-ink px-1.5 text-xs leading-5 font-semibold text-panel tabular-nums group-data-hover/days:block"
        />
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
  const { path } = props;
  const file = path?.split(/[\\/]/).pop() ?? "";
  return (
    <p role="status" className={path ? "mb-2 flex flex-wrap items-center gap-x-3 text-[13px]" : "sr-only"}>
      {path && (
        <>
          <span className="text-good">
            <Trans comment="Field calendar: after saving the graphic; {file}: its file name">
              Gespeichert als {file}
            </Trans>
          </span>
          <Button size="sm" variant="ghost" onClick={() => void platform.showInFolder(path)}>
            <Trans comment="Button: shows the saved file in the system's file manager">Im Ordner zeigen</Trans>
          </Button>
        </>
      )}
    </p>
  );
}

/** Caption above the sessions at one place, with how many there are; an empty place is “Ohne Ort”. */
function PlaceHeading({ place, count }: { place: string; count: number }) {
  return (
    <li className="col-span-full border-t border-line-2 pt-3 pb-1 text-[13px] font-semibold">
      {place || <Trans comment="Field calendar: caption of the sessions without a place">Ohne Ort</Trans>}
      <span className="ml-2 font-normal text-muted">
        <Plural
          comment="Field calendar: number of sessions at this place"
          value={count}
          one="# Einsatz"
          other="# Einsätze"
        />
      </span>
    </li>
  );
}
