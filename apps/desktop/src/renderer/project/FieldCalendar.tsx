/**
 * The field calendar of the overview: all sessions one below the other on one clock axis, so the days can be compared;
 * on request grouped by place. A tick per session decides what counts in the key figures and in the graphic, which
 * the main process saves as SVG (`saveFieldCalendar`).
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
import { CalendarMarkSign, CalendarRow } from "./CalendarRow.tsx";
import styles from "./FieldCalendar.module.css";

const BY_PLACE_KEY = "feldspur.overview-by-place";

/** Names of the kinds in the legend. */
const KIND_LABEL = {
  // lingui-set comment="Field calendar, legend: a kind of material"
  audio: msg`Ton`,
  video: msg`Video`,
  photo: msg`Fotos`,
  diary: msg`Tagebuch`,
  // lingui-reset
} as const satisfies Record<CalendarKind, MessageDescriptor>;

/**
 * The sheet “Feldkalender”.
 *
 * @param props.sessions All sessions, by date.
 * @param props.skipped Ids of the sessions without a tick: they do not count in key figures and graphic.
 * @param props.onToggle Sets or removes a session's tick.
 * @param props.onOpenAt Opens a session's timeline at a clock time (ms, local; `undefined`: just opens it).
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
  // redraws no row.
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
          <Button size="sm" disabled={shown.length === 0 || save.isPending} onClick={() => save.mutate()}>
            <Trans comment="Field calendar: saves the calendar as an SVG file">Als Grafik speichern…</Trans>
          </Button>
        </div>
      }
    >
      {save.error && <ErrorNote error={save.error} />}
      <Saved path={save.data ?? null} />
      <ul ref={days} className={styles.days}>
        <AxisRow axis={axis} />
        {groups.map((group) => [
          group.place !== null && (
            <li key={`place:${group.place}`} className={styles.place}>
              {group.place || <Trans comment="Field calendar: caption of the sessions without a place">Ohne Ort</Trans>}
              <span className={styles.count}>
                <Plural value={group.sessions.length} one="# Einsatz" other="# Einsätze" />
              </span>
            </li>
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

/** The hours above the tracks, and the clock time under the pointer (text and place are set by `hoverAt`). */
function AxisRow(props: { axis: Axis }) {
  const { axis } = props;
  return (
    <li aria-hidden="true" className={styles.axis}>
      <div className={styles.hours}>
        {axis.ticks.map((tick) => {
          const at = position(axis, tick);
          // At the edges flush with the track, so the hour does not stick out of the sheet.
          const edge = at <= 0 ? "start" : at >= 100 ? "end" : undefined;
          return (
            <span key={tick} className={styles.hour} data-edge={edge} style={{ left: `${at}%` }}>
              {hourLabel(tick)}:00
            </span>
          );
        })}
        <span data-clock className={styles.clock} />
      </div>
    </li>
  );
}

/** Says where the graphic was saved and offers to show the file; always there, so screen readers hear the change. */
function Saved(props: { path: string | null }) {
  const platform = usePlatform();
  const { path } = props;
  const file = path?.split(/[\\/]/).pop() ?? "";
  return (
    <p role="status" className={path ? styles.saved : undefined} data-visually-hidden={path ? undefined : ""}>
      {path && (
        <>
          <span>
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
