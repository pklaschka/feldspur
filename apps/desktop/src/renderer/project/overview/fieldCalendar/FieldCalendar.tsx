/**
 * The field calendar of the overview: all sessions one below the other on one clock axis, so the days can be compared
 * (when was recorded, how long, where are gaps); on request grouped by place. A tick per session decides what counts
 * in the key figures (`Metrics.tsx`) and in the graphic, which the main process saves as SVG (`saveFieldCalendar`).
 *
 * **Structure:** a list (`<ul>`) whose grid sets the columns for all rows (`.days` in `FieldCalendar.module.css`).
 * Its first item is the row of hours above the tracks (`AxisRow`), then per place a caption (only when grouped) and
 * one `CalendarRow` per session, and last the link “Neuer Einsatz” (`NewSessionLinkItem`). Below the list the legend of
 * the kinds.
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
import { formatHourLabel, getCalendarAxis } from "@feldspur/media/field-calendar";
import { type RefObject, useRef, useState } from "react";
import type { OverviewSession } from "../../../../shared/api/index.ts";
import { useCommandInfo } from "../../../commands/index.ts";
import { ErrorNote, useErrorToast } from "../../../errors/index.ts";
import { getNameInPath } from "../../../model/index.ts";
import { readStored, usePlatform, writeStored } from "../../../platform/index.ts";
import { Button, Icon, LinkButton, Sheet, Switch, toCSSVars } from "../../../ui/index.ts";
import {
  type Axis,
  formatFromDayStartMsLabel,
  getAxisPercent,
  getCalendarDays,
  groupSessionsByPlace,
} from "../../model/index.ts";
import { CalendarRow } from "./CalendarRow.tsx";
import { SESSION_COMMANDS } from "../../commands.ts";
import { FieldCalendarLegend } from "./FieldCalendarLegend.tsx";
import styles from "./FieldCalendar.module.css";

/** Where this computer remembers whether the calendar is grouped by place (`"1"` or `"0"`). */
const BY_PLACE_KEY = "feldspur.overview-by-place";

/**
 * The sheet “Feldkalender”: the switch “Nach Ort gruppieren”, the button that saves the graphic, the list of rows on
 * the shared axis with the link “Neuer Einsatz” below the last session, and the legend.
 *
 * @param props.sessions All sessions, by date.
 * @param props.skippedSessionIds Ids of the sessions without a tick: they do not count in key figures and graphic.
 * @param props.onChosenChange Sets or removes a session's tick.
 * @param props.onOpenAt Opens a session's timeline at a time as the timeline counts it (local ms); `undefined` just
 *   opens it.
 */
export function FieldCalendar(props: {
  sessions: readonly OverviewSession[];
  skippedSessionIds: ReadonlySet<string>;
  onChosenChange: (sessionId: string, isChosen: boolean) => void;
  onOpenAt: (sessionId: string, plainDateTimeMs: PlainDateTimeMs | undefined) => void;
}) {
  const { t } = useLingui();
  const platform = usePlatform();
  const { sessions, skippedSessionIds } = props;
  const [isGroupedByPlace, setIsGroupedByPlace] = useState(() => readStored(BY_PLACE_KEY) === "1");
  const sessionGroups = isGroupedByPlace ? groupSessionsByPlace(sessions) : [{ place: null, sessions: [...sessions] }];
  // The axis spans all days, so it stays put while ticks are set and removed.
  const axis = getCalendarAxis(getCalendarDays(sessions));
  const chosenSessions = sessionGroups
    .flatMap((sessionGroup) => sessionGroup.sessions)
    .filter((session) => !skippedSessionIds.has(session.sessionId));
  const saveMutation = useMutation({
    // In the order shown, so grouped by place if that is on.
    mutationFn: () => platform.saveFieldCalendar(getCalendarDays(chosenSessions)),
  });
  const { dayListRef, showHoverAt } = usePointerLine(axis);
  return (
    <Sheet
      className={styles.fieldCalendar}
      heading={t({ comment: "Heading of the field calendar on the project overview", message: "Feldkalender" })}
      description={<Trans>Ein Klick in eine Spur öffnet die Zeitachse des Einsatzes an dieser Uhrzeit.</Trans>}
      actions={
        <FieldCalendarTools
          isGroupedByPlace={isGroupedByPlace}
          onGroupedByPlaceChange={(isOn) => {
            setIsGroupedByPlace(isOn);
            writeStored(BY_PLACE_KEY, isOn ? "1" : "0");
          }}
          canSave={chosenSessions.length > 0 && !saveMutation.isPending}
          onSave={() => saveMutation.mutate()}
        />
      }
    >
      {saveMutation.error && <ErrorNote error={saveMutation.error} />}
      <Saved path={saveMutation.data ?? null} />
      <CalendarDays
        ref={dayListRef}
        sessionGroups={sessionGroups}
        axis={axis}
        skippedSessionIds={skippedSessionIds}
        onChosenChange={props.onChosenChange}
        onOpenAt={props.onOpenAt}
        onHover={showHoverAt}
      />
      <FieldCalendarLegend />
    </Sheet>
  );
}

/**
 * The list of days: the row of hours, then one row per session, under a heading per place when grouped by place, and
 * last the link that creates a session.
 *
 * @param props.ref The list, on which the line under the pointer is drawn (`usePointerLine`).
 * @param props.onHover Called with the place of the pointer on the axis (0 to 1), `null` once it leaves a track.
 */
function CalendarDays({
  ref,
  sessionGroups,
  axis,
  skippedSessionIds,
  onChosenChange,
  onOpenAt,
  onHover,
}: {
  ref: RefObject<HTMLUListElement | null>;
  sessionGroups: readonly { place: string | null; sessions: readonly OverviewSession[] }[];
  axis: Axis;
  skippedSessionIds: ReadonlySet<string>;
  onChosenChange: (sessionId: string, isChosen: boolean) => void;
  onOpenAt: (sessionId: string, plainDateTimeMs: PlainDateTimeMs | undefined) => void;
  onHover: (axisFraction: number | null) => void;
}) {
  return (
    <ul ref={ref} className={styles.sessionRows}>
      <AxisRow axis={axis} />
      {sessionGroups.map((sessionGroup) => [
        sessionGroup.place !== null && (
          <PlaceHeading
            key={`place:${sessionGroup.place}`}
            place={sessionGroup.place}
            sessionCount={sessionGroup.sessions.length}
          />
        ),
        ...sessionGroup.sessions.map((session) => (
          <CalendarRow
            key={session.sessionId}
            session={session}
            axis={axis}
            isChosen={!skippedSessionIds.has(session.sessionId)}
            onChosenChange={(isChosen) => onChosenChange(session.sessionId, isChosen)}
            onOpenAt={(plainDateTimeMs) => onOpenAt(session.sessionId, plainDateTimeMs)}
            onHover={onHover}
          />
        )),
      ])}
      <NewSessionLinkItem />
    </ul>
  );
}

/**
 * The last entry of the list of days: the link “Neuer Einsatz” below the last session, in the column of the days, as
 * in the design (`uebersicht`). It runs the command, so it does what the key and the bar's button do.
 */
function NewSessionLinkItem() {
  const newSessionCommandInfo = useCommandInfo(SESSION_COMMANDS.newSession);
  return (
    <li className={styles.newSessionLinkItem}>
      <LinkButton
        className={styles.newSessionLink}
        disabled={!newSessionCommandInfo.active}
        aria-keyshortcuts={newSessionCommandInfo.ariaKeys}
        onClick={newSessionCommandInfo.run}
      >
        <Icon name="plus" />
        {newSessionCommandInfo.label}
      </LinkButton>
    </li>
  );
}

/** The head of the calendar: the switch “Nach Ort gruppieren” and the button that saves the graphic. */
function FieldCalendarTools(props: {
  isGroupedByPlace: boolean;
  onGroupedByPlaceChange: (isOn: boolean) => void;
  /** Whether there is a ticked session to draw and no save is running. */
  canSave: boolean;
  onSave: () => void;
}) {
  return (
    <div className={styles.calendarTools}>
      <Switch checked={props.isGroupedByPlace} onChange={props.onGroupedByPlaceChange}>
        <Trans comment="Field calendar: switch that groups the sessions by their place">Nach Ort gruppieren</Trans>
      </Switch>
      <Button size="sm" disabled={!props.canSave} onClick={props.onSave}>
        <Trans comment="Field calendar: saves the calendar as an SVG file">Als Grafik speichern…</Trans>
      </Button>
    </div>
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
    <li aria-hidden="true" className={styles.axisRow}>
      <div className={styles.hourLabels}>
        {axis.ticks.map((tick) => {
          const hourAxisPercent = getAxisPercent(axis, tick);
          // At the edges flush with the track, so the hour does not stick out of the sheet.
          const edge = hourAxisPercent <= 0 ? "start" : hourAxisPercent >= 100 ? "end" : undefined;
          return (
            // plain: hours since the start of the day, which run on past midnight (“+1 02:00”); `<time>` has no such time
            <span
              key={tick}
              className={styles.hourLabel}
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
  const fileName = path === null ? "" : getNameInPath(path);
  return (
    <p role="status" className={path ? styles.savedStatus : undefined} data-visually-hidden={!path || undefined}>
      {path && (
        <>
          <Trans comment="Field calendar: after saving the graphic; {fileName}: its file name">
            Gespeichert als {fileName}
          </Trans>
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
    <li className={styles.placeHeading}>
      {place || <Trans comment="Field calendar: caption of the sessions without a place">Ohne Ort</Trans>}
      <small className={styles.placeSessionCount}>
        <Plural
          comment="Field calendar: number of sessions at this place"
          value={sessionCount}
          one="# Einsatz"
          other="# Einsätze"
        />
      </small>
    </li>
  );
}

/**
 * The clock time under the pointer: one line through all days. Set as a variable on the list, so moving the pointer
 * redraws no row.
 *
 * @returns The ref for the list of days, and `showHoverAt(axisFraction)`, which places the line at the place on the
 *   axis from 0 (left edge) to 1 (right edge), as `CalendarRow` reports it, or hides it for `null`.
 */
function usePointerLine(axis: Axis) {
  const dayListRef = useRef<HTMLUListElement>(null);
  const showHoverAt = (axisFraction: number | null) => {
    const dayList = dayListRef.current;
    if (!dayList) return;
    if (axisFraction === null) return void delete dayList.dataset.hover;
    dayList.dataset.hover = "";
    dayList.style.setProperty("--pointer-axis-percent", `${axisFraction * 100}%`);
    const pointerLabelElement = dayList.querySelector("[data-pointer-label]");
    if (pointerLabelElement)
      pointerLabelElement.textContent = formatFromDayStartMsLabel(
        axis.startFromDayStartMs + axisFraction * (axis.endFromDayStartMs - axis.startFromDayStartMs),
      );
  };
  return { dayListRef, showHoverAt };
}
