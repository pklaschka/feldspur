/**
 * One session's row in the field calendar (`FieldCalendar.tsx`). From left to right: a tick that decides whether the
 * session counts in the key figures, the day with name and place, the track, and the counted facts with the state of
 * the output.
 *
 * **The track** is a time line of one day. All rows share one axis (`Axis` from `calendar.ts`): a span of clock times
 * in ms since midnight of each session's own date, so 10:00 stands at the same place in every row even though the
 * days differ. A time before midnight is negative, one after the next midnight above 24 h (night shifts). Every place
 * in the track is a percentage of the axis's width (`position`): 0 % is `axis.fromMs`, 100 % is `axis.toMs`.
 *
 * **The marks** come from the main process (`calendarMarks` in `packages/media/src/field-calendar.ts`), with their
 * times as the timeline counts them (local ms since 1970). `ofDay` turns such a time into ms since midnight of the
 * session's date, `position` that into a percentage. Recordings (audio, video) are bars from start to end, photos and
 * diary entries points; each kind has its own lane, a fixed height in the track. The graphic saved as SVG draws the
 * same marks with the same arithmetic.
 *
 * **Columns:** the list (`FieldCalendar`) sets the grid (`CALENDAR_COLUMNS`); every row spans it and takes its
 * columns over as a subgrid (`CALENDAR_ROW`). That keeps the hours above in line with every track.
 */
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { ofDay, type CalendarKind } from "@feldspur/media/field-calendar";
import type { CSSProperties, MouseEvent, ReactNode } from "react";
import type { OverviewSession } from "../../shared/api.ts";
import { formatDate } from "../i18n/index.ts";
import { Badge, Checkbox } from "../ui/index.ts";
import { clockAt, position, type Axis } from "./calendar.ts";

/**
 * Columns of the calendar, set on the list: tick (as wide as it needs), day (13rem), track (the rest), facts (15rem).
 * Below a width of 50rem there are only two columns, the tick and the rest: track and facts then stand under the day
 * in the second column. Every row takes the list's columns over (`CALENDAR_ROW`), so the hours above line up with
 * every track.
 */
export const CALENDAR_COLUMNS =
  "grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 @[50rem]:grid-cols-[auto_13rem_minmax(0,1fr)_15rem]";

/** A row of the calendar: spans the list and uses its columns. */
export const CALENDAR_ROW = "col-span-full grid grid-cols-subgrid items-center gap-y-1.5";

/** The track's column: the third when wide, the second (under the day) when narrow. Also used for the hours above. */
export const CALENDAR_TRACK = "col-start-2 @[50rem]:col-start-3";
/** The facts' column: the fourth when wide, the second (under the track) when narrow. */
const FACTS = "col-start-2 @[50rem]:col-start-4";

/** Colour of each kind's sign (theme colours `k-*`). */
const KIND_COLOR = {
  audio: "bg-k-audio",
  video: "bg-k-video",
  photo: "bg-k-photo",
  diary: "bg-k-diary",
} as const satisfies Record<CalendarKind, string>;

/**
 * The lane of each kind: distance in px from the top of the 50 px high track to the top of the sign. From top to
 * bottom in the order of the legend, so the kinds never cover each other.
 */
const LANE_TOP = { audio: 6, video: 16, photo: 26, diary: 36 } as const satisfies Record<CalendarKind, number>;

/**
 * The sign of a kind: a bar for audio and video, a diamond for photos, a stroke for the diary. The shape tells the
 * kinds apart, the colour only supports it. In the track the sign is placed absolutely by `style` (see `Marks`).
 *
 * @param props.legend In the legend the sign stands in the text line, with a fixed width for the bar, instead of at a
 *   place in the track.
 * @param props.style Place and size in the track: `left`, `top` and, for a bar, `width`.
 */
export function CalendarMarkSign(props: { kind: CalendarKind; legend?: boolean; style?: CSSProperties }) {
  const { kind } = props;
  const bar = props.legend ? "h-[6px] w-4 rounded-full" : "h-[6px] rounded-full";
  const shape = kind === "photo" ? "size-[7px] rotate-45" : kind === "diary" ? "h-[9px] w-[2px]" : bar;
  return (
    <span
      aria-hidden="true"
      className={`${props.legend ? "inline-block" : "absolute"} ${shape} ${KIND_COLOR[kind]}`}
      style={props.style}
    />
  );
}

/**
 * One session's row in the field calendar of the overview: a tick that decides whether the session counts in the key
 * figures, its day and name (a link into the session), the track that shows what was recorded when on the shared
 * clock axis, and the counted facts with the state of the output. A click into the track opens the session's timeline
 * at that time of day. Must stand in the list of `FieldCalendar`, whose columns it takes over.
 *
 * @param props See `RowProps`.
 */
export function CalendarRow(props: RowProps) {
  const { i18n, t } = useLingui();
  const { session, chosen } = props;
  const date = formatDate(session.date, i18n.locale);
  const label = `${date} ${session.title}`;
  return (
    <li className={`${CALENDAR_ROW} border-t border-line py-2`}>
      <Checkbox checked={chosen} onChange={props.onToggle}>
        <span className="sr-only">
          {t({
            comment: "Field calendar: name of the tick box of a session; {label}: its date and name",
            message: `${label} in die Kennwerte aufnehmen`,
          })}
        </span>
      </Checkbox>
      <Link
        to="/session/$sessionId/$room"
        params={{ sessionId: session.sessionId, room: "material" }}
        className="min-w-0 rounded-md hover:underline"
      >
        <span className="block font-semibold wrap-anywhere">{session.title}</span>
        <span className="block text-[13px] text-muted tabular-nums">
          {date}
          {session.place && ` · ${session.place}`}
        </span>
      </Link>
      <Track {...props} label={label} />
      <div className={`${FACTS} grid gap-1`}>
        <Facts session={session} />
      </div>
    </li>
  );
}

/** What a row and its track need to know. */
interface RowProps {
  /** The session with its marks and counted facts, as the main process counted them for the overview. */
  session: OverviewSession;
  /** The axis all rows share (`calendarAxis`). */
  axis: Axis;
  /** Whether the session counts in the key figures and the graphic. */
  chosen: boolean;
  /** Sets or removes the tick. */
  onToggle: (chosen: boolean) => void;
  /** Opens the session's timeline at a time as the timeline counts it (local ms); `undefined` just opens it. */
  onOpenAt: (clock: number | undefined) => void;
  /**
   * Called as the pointer moves over the track, with the share of the axis under it: 0 at the left edge, 1 at the
   * right. `null` when it leaves. The list draws one line through all rows from it (`hoverAt` in `FieldCalendar`).
   */
  onHover: (share: number | null) => void;
}

/**
 * The track of a session: a button over the whole width of the axis. Behind the marks a thin line for every hour of
 * `axis.ticks`, on top the line of the pointer (placed by the variable `--at` that the list sets). A click opens the
 * timeline at the clock time under the pointer (`clockAt`); from the keyboard, which has no place, at the first mark.
 *
 * @param props.label Date and name of the session, for the button's name.
 */
function Track(props: RowProps & { label: string }) {
  const { t } = useLingui();
  const { session, axis, chosen, label } = props;
  // Where in the track the pointer is, as a share of its width (0 to 1); `null` while the track has no width.
  const shareOf = (event: MouseEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return box.width > 0 ? Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)) : null;
  };
  return (
    <button
      type="button"
      className={`relative ${CALENDAR_TRACK} h-[50px] w-full overflow-hidden rounded-md border border-line bg-panel-2`}
      // A click made with the keyboard has no place in the track (`detail` 0).
      onClick={(event) => props.onOpenAt(clockAt(session, axis, event.detail === 0 ? null : shareOf(event)))}
      onMouseMove={(event) => props.onHover(shareOf(event))}
      onMouseLeave={() => props.onHover(null)}
      aria-label={
        session.marks.length === 0
          ? t({
              comment:
                "Field calendar: name of a session's track without any material, a button; {label}: its date and name. Must contain the visible text “Noch nichts auf der Zeitachse”.",
              message: `${label}: Noch nichts auf der Zeitachse, Zeitachse öffnen`,
            })
          : t({
              comment: "Field calendar: name of a session's track, which is a button; {label}: its date and name",
              message: `${label}: Zeitachse an der angeklickten Uhrzeit öffnen`,
            })
      }
    >
      {axis.ticks.map((tick) => (
        <span
          key={tick}
          aria-hidden="true"
          className="absolute inset-y-0 w-px bg-line"
          style={{ left: `${position(axis, tick)}%` }}
        />
      ))}
      {/* Only the marks fade when the session does not count; text keeps its contrast. */}
      <span className={`absolute inset-0 ${chosen ? "" : "opacity-40"}`}>
        <Marks session={session} axis={axis} />
      </span>
      {session.marks.length === 0 && (
        <span className="absolute inset-0 grid place-items-center text-[13px] text-muted">
          <Trans>Noch nichts auf der Zeitachse</Trans>
        </span>
      )}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-(--at) hidden w-px bg-ink group-data-hover/days:block"
      />
    </button>
  );
}

/**
 * The marks of a session at their places in the track. A bar runs from the percentage of its start to that of its end,
 * at least 3 px wide so a short recording stays visible. A point stands centred on its percentage: the left edge moves
 * back by half the sign's width (photo 7 px, diary 2 px).
 */
function Marks(props: { session: OverviewSession; axis: Axis }): ReactNode {
  const { session, axis } = props;
  return session.marks.map((mark, index) => {
    const from = position(axis, ofDay(session.date, mark.fromMs));
    const to = position(axis, ofDay(session.date, mark.toMs));
    const top = LANE_TOP[mark.kind];
    const style =
      mark.kind === "audio" || mark.kind === "video"
        ? { left: `${from}%`, width: `max(3px, ${to - from}%)`, top }
        : // A point in time: centred on its place; the diary's stroke is taller than its lane and starts 1 px higher.
          { left: `calc(${from}% - ${mark.kind === "photo" ? 3.5 : 1}px)`, top: top - (mark.kind === "diary" ? 1 : 0) };
    // Marks have no identity of their own; the list is drawn anew as a whole.
    return <CalendarMarkSign key={index} kind={mark.kind} style={style} />;
  });
}

/** A link among the facts that leads to the room where a state is dealt with. */
const FACT_LINK = "text-[13px] text-accent underline underline-offset-2 hover:no-underline";

/**
 * The facts of a session: how many sources and lines of output it has, then badges for what needs attention (clocks
 * not synced, sources far from the date) and for the state of the last export, each followed by a link to the room
 * that deals with it. A session without material only says so and links to collecting.
 */
function Facts(props: { session: OverviewSession }) {
  const { session } = props;
  // Link target for a room of this session.
  const to = (room: string) =>
    ({ to: "/session/$sessionId/$room", params: { sessionId: session.sessionId, room } }) as const;
  if (session.sources === 0) {
    return (
      <>
        <p className="text-[13px] text-ink-2">
          <Trans>Noch kein Material</Trans>
        </p>
        <p>
          <Link {...to("material")} className={FACT_LINK}>
            <Trans>Material einsammeln</Trans>
          </Link>
        </p>
      </>
    );
  }
  const { sources, unsynced } = session;
  const { lines, farFromDate } = session.output;
  const open = unsynced > 0 || farFromDate > 0;
  return (
    <>
      <p className="text-[13px] text-ink-2 tabular-nums">
        <Plural value={sources} one="# Quelle" other="# Quellen" />
        {" · "}
        <Plural value={lines} one="# Zeile" other="# Zeilen" />
      </p>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {session.unsynced > 0 && (
          <Badge tone="warn">
            <Plural value={unsynced} one="# Uhr ohne Abgleich" other="# Uhren ohne Abgleich" />
          </Badge>
        )}
        {/* What lies far from the date is not in the calendar (#226); here one sees that it is missing. */}
        {session.output.farFromDate > 0 && (
          <Badge tone="warn">
            <Plural value={farFromDate} one="# Quelle weit vom Datum" other="# Quellen weit vom Datum" />
          </Badge>
        )}
        {open && (
          <Link {...to("timeline")} className={FACT_LINK}>
            <Trans>Zur Zeitachse</Trans>
          </Link>
        )}
        <ExportState session={session} />
        {session.exported !== "current" && session.output.durationMs > 0 && (
          <Link {...to("output")} className={FACT_LINK}>
            <Trans>Zur Ausgabe</Trans>
          </Link>
        )}
      </div>
    </>
  );
}

/** State of the last export as a badge: current, stale (changed since), missing from its folder, or never exported. */
function ExportState(props: { session: OverviewSession }) {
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
