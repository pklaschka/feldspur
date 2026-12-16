/**
 * One session's row in the field calendar (`FieldCalendar.tsx`). From left to right: a tick that decides whether the
 * session counts in the key figures, the day with name and place, the track, and the counted facts with the state of
 * the output.
 *
 * **The track** is a time line of one day. All rows share one axis (`Axis` from `calendar.ts`): a range of plain times
 * in ms since midnight of each session's own date, so 10:00 stands at the same place in every row even though the
 * days differ. A time before midnight is negative, one after the next midnight above 24 h (night shifts). Every place
 * in the track is a percentage of the axis's width (`getAxisPercent`): 0 % is `axis.startFromDayStartMs`, 100 % is `axis.endFromDayStartMs`.
 *
 * **The marks** come from the main process (`getCalendarMarks` in `packages/media/src/field-calendar.ts`), with their
 * times as the timeline counts them (session time, `PlainDateTimeMs`). `getFromDayStartMs` turns such a time into ms since midnight of the
 * session's date, `getAxisPercent` that into a percentage. Recordings (audio, video) are bars from start to end, photos and
 * diary entries points; each kind has its own lane, a fixed height in the track. The graphic saved as SVG draws the
 * same marks with the same arithmetic.
 *
 * **Columns:** the list (`.days` in `FieldCalendar.module.css`) sets the grid with named lines (`tick`, `day`,
 * `track`, `facts`); every row spans it and takes its columns over as a subgrid (`CalendarRow.module.css`). That keeps
 * the hours above in line with every track. Below 50rem track and facts stand under the day.
 */
import type { PlainDateTimeMs } from "@feldspur/core/time";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { getFromDayStartMs } from "@feldspur/media/field-calendar";
import type { MouseEvent, ReactNode } from "react";
import type { OverviewSession } from "../../shared/api.ts";
import { formatDate } from "../i18n/index.ts";
import { Badge, Checkbox, toCSSVars } from "../ui/index.ts";
import { CalendarMarkSign } from "./CalendarMarkSign.tsx";
import { getPlainDateTimeMsAt, getAxisPercent, type Axis } from "./calendar.ts";
import styles from "./CalendarRow.module.css";

/**
 * One session's row in the field calendar of the overview: a tick that decides whether the session counts in the key
 * figures, its day and name (a link into the session), the track that shows what was recorded when on the shared
 * clock axis, and the counted facts with the state of the output. A click into the track opens the session's timeline
 * at that time of day. Must stand in the list of `FieldCalendar`, whose columns it takes over.
 *
 * @param props See `CalendarRowProps`.
 */
export function CalendarRow(props: CalendarRowProps) {
  const { i18n, t } = useLingui();
  const { session, isChosen } = props;
  const sessionDateText = formatDate(session.date, i18n.locale);
  const sessionLabel = `${sessionDateText} ${session.title}`;
  return (
    <li className={styles.calendarRow}>
      <Checkbox checked={isChosen} onChange={props.onChosenChange}>
        <span data-visually-hidden>
          {t({
            comment: "Field calendar: name of the tick box of a session; {sessionLabel}: its date and name",
            message: `${sessionLabel} in die Kennwerte aufnehmen`,
          })}
        </span>
      </Checkbox>
      {/* The session without a room: the router opens its first room. */}
      <Link to="/session/$sessionId" params={{ sessionId: session.sessionId }} className={styles.session}>
        <span className={styles.title}>{session.title}</span>
        <span className={styles.day}>
          {sessionDateText}
          {session.place && ` · ${session.place}`}
        </span>
      </Link>
      <CalendarTrack {...props} sessionLabel={sessionLabel} />
      <div className={styles.sessionFacts}>
        <SessionFacts session={session} />
      </div>
    </li>
  );
}

/** What a row and its track need to know. */
interface CalendarRowProps {
  /** The session with its marks and counted facts, as the main process counted them for the overview. */
  session: OverviewSession;
  /** The axis all rows share (`getCalendarAxis`). */
  axis: Axis;
  /** Whether the session counts in the key figures and the graphic. */
  isChosen: boolean;
  /** Sets or removes the tick. */
  onChosenChange: (isChosen: boolean) => void;
  /** Opens the session's timeline at a point in session time (`PlainDateTimeMs`); `undefined` just opens it. */
  onOpenAt: (plainDateTimeMs: PlainDateTimeMs | undefined) => void;
  /**
   * Called as the pointer moves over the track, with the fraction of the axis under it: 0 at the left edge, 1 at the
   * right. `null` when it leaves. The list draws one line through all rows from it (`showHoverAt` in `FieldCalendar`).
   */
  onHover: (axisFraction: number | null) => void;
}

/**
 * The track of a session: a button over the whole width of the axis. Behind the marks a thin line for every hour of
 * `axis.ticks`, on top the line of the pointer (placed by the variable `--pointer-axis-percent` that the list sets). A click opens the
 * timeline at the time of day under the pointer (`getPlainDateTimeMsAt`); from the keyboard, which has no place, at the first mark.
 *
 * @param props.sessionLabel Date and name of the session, for the button's name.
 */
function CalendarTrack(props: CalendarRowProps & { sessionLabel: string }) {
  const { t } = useLingui();
  const { session, axis, isChosen, sessionLabel } = props;
  // Where in the track the pointer is, as a fraction of the axis (0 to 1); `null` while the track has no width.
  const getPointerAxisFraction = (event: MouseEvent<HTMLElement>) => {
    const trackBox = event.currentTarget.getBoundingClientRect();
    return trackBox.width > 0 ? Math.min(1, Math.max(0, (event.clientX - trackBox.left) / trackBox.width)) : null;
  };
  return (
    <button
      type="button"
      className={styles.track}
      // A click made with the keyboard has no place in the track (`detail` 0).
      onClick={(event) =>
        props.onOpenAt(getPlainDateTimeMsAt(session, axis, event.detail === 0 ? null : getPointerAxisFraction(event)))
      }
      onMouseMove={(event) => props.onHover(getPointerAxisFraction(event))}
      onMouseLeave={() => props.onHover(null)}
      aria-label={
        session.marks.length === 0
          ? t({
              comment:
                "Field calendar: name of a session's track without any material, a button; {sessionLabel}: its date and name. Must contain the visible text “Noch nichts auf der Zeitachse”.",
              message: `${sessionLabel}: Noch nichts auf der Zeitachse, Zeitachse öffnen`,
            })
          : t({
              comment:
                "Field calendar: name of a session's track, which is a button; {sessionLabel}: its date and name",
              message: `${sessionLabel}: Zeitachse an der angeklickten Uhrzeit öffnen`,
            })
      }
    >
      {axis.ticks.map((tick) => (
        <span
          key={tick}
          aria-hidden="true"
          className={styles.hourLine}
          style={toCSSVars({ "hour-axis-percent": `${getAxisPercent(axis, tick)}%` })}
        />
      ))}
      {/* Only the marks fade when the session does not count; text keeps its contrast. */}
      <span className={styles.marks} data-skipped={!isChosen || undefined}>
        <CalendarMarks session={session} axis={axis} />
      </span>
      {session.marks.length === 0 && (
        <span className={styles.emptyTrackSentence}>
          <Trans>Noch nichts auf der Zeitachse</Trans>
        </span>
      )}
      <span aria-hidden="true" data-pointer className={styles.pointer} />
    </button>
  );
}

/**
 * The marks of a session at their places in the track. A bar (audio, video) runs from the percentage of the axis where it
 * starts to the one where it ends; a point in time (photo, diary entry) has only a start. Lane, least width and
 * centring are decided in `CalendarMarkSign.module.css`.
 */
function CalendarMarks(props: { session: OverviewSession; axis: Axis }): ReactNode {
  const { session, axis } = props;
  return session.marks.map((calendarMark, markIndex) => {
    const startAxisPercent = getAxisPercent(axis, getFromDayStartMs(session.date, calendarMark.startPlainDateTimeMs));
    const isRecording = calendarMark.kind === "audio" || calendarMark.kind === "video";
    const endAxisPercent = isRecording
      ? getAxisPercent(axis, getFromDayStartMs(session.date, calendarMark.endPlainDateTimeMs))
      : undefined;
    // Marks have no identity of their own; the list is drawn anew as a whole.
    return (
      <CalendarMarkSign
        key={markIndex}
        kind={calendarMark.kind}
        startAxisPercent={startAxisPercent}
        endAxisPercent={endAxisPercent}
      />
    );
  });
}

/** Where a link to one of the session's rooms leads. */
const getRoomLinkTarget = (sessionId: string, room: string) =>
  ({ to: "/session/$sessionId/$room", params: { sessionId, room } }) as const;

/**
 * The facts of a session: how many sources and lines of output it has, then badges for what needs attention (clocks
 * not synced, sources far from the date) and for the state of the last export, each followed by a link to the room
 * that deals with it. A session without material only says so and links to collecting.
 */
function SessionFacts(props: { session: OverviewSession }) {
  const { session } = props;
  if (session.sources === 0) {
    return (
      <>
        <p className={styles.countedFacts}>
          <Trans>Noch kein Material</Trans>
        </p>
        <p>
          <Link {...getRoomLinkTarget(session.sessionId, "material")}>
            <Trans>Material einsammeln</Trans>
          </Link>
        </p>
      </>
    );
  }
  const sourceCount = session.sources;
  const lineCount = session.output.lines;
  return (
    <>
      <p className={styles.countedFacts}>
        <Plural
          comment="Field calendar, facts of a session: how many sources it has"
          value={sourceCount}
          one="# Quelle"
          other="# Quellen"
        />
        {" · "}
        <Plural
          comment="Field calendar, facts of a session: how many lines its session transcript has"
          value={lineCount}
          one="# Zeile"
          other="# Zeilen"
        />
      </p>
      <div className={styles.sessionBadges}>
        <AttentionBadges session={session} />
        <ExportStateBadge session={session} />
        {session.exported !== "current" && session.output.durationMs > 0 && (
          <Link {...getRoomLinkTarget(session.sessionId, "output")}>
            <Trans>Zur Ausgabe</Trans>
          </Link>
        )}
      </div>
    </>
  );
}

/**
 * What in a session needs a look on its time axis, as badges (clocks not synced, sources far from the date), followed
 * by the link to the time axis; nothing when all is well.
 */
function AttentionBadges(props: { session: OverviewSession }) {
  const { session } = props;
  const unsyncedCount = session.unsynced;
  const farFromDateCount = session.output.farFromDate;
  if (unsyncedCount === 0 && farFromDateCount === 0) return null;
  return (
    <>
      {unsyncedCount > 0 && (
        <Badge tone="warn">
          <Plural
            comment="Field calendar, badge of a session: how many device clocks are not synced yet"
            value={unsyncedCount}
            one="# Uhr ohne Abgleich"
            other="# Uhren ohne Abgleich"
          />
        </Badge>
      )}
      {/* What lies far from the date is not in the calendar (#226); here one sees that it is missing. */}
      {farFromDateCount > 0 && (
        <Badge tone="warn">
          <Plural
            comment="Field calendar, badge of a session: how many sources lie far from the session's date"
            value={farFromDateCount}
            one="# Quelle weit vom Datum"
            other="# Quellen weit vom Datum"
          />
        </Badge>
      )}
      <Link {...getRoomLinkTarget(session.sessionId, "timeline")}>
        <Trans>Zur Zeitachse</Trans>
      </Link>
    </>
  );
}

/** State of the last export as a badge: current, stale (changed since), missing from its folder, or never exported. */
function ExportStateBadge(props: { session: OverviewSession }) {
  switch (props.session.exported) {
    case "current":
      return (
        <Badge tone="good" icon="check">
          <Trans>Ausgabe aktuell</Trans>
        </Badge>
      );
    case "stale":
      return (
        <Badge tone="warn">
          <Trans>Ausgabe veraltet</Trans>
        </Badge>
      );
    case "missing":
      return (
        <Badge tone="warn">
          <Trans>Ausgabe fehlt im Ordner</Trans>
        </Badge>
      );
    case "none":
      return (
        <Badge>
          <Trans>noch nicht ausgegeben</Trans>
        </Badge>
      );
  }
}
