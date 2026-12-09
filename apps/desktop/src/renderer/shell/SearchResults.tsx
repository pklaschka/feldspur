/**
 * What the search shows below its field: the hits, kept apart by session, and the line that says how many there are or
 * that there are none. The field and the keys are in `Search.tsx`.
 */
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { formatClock } from "@feldspur/core/time";
import { useEffect } from "react";
import type { ProjectInfo } from "../../shared/api.ts";
import { formatDate } from "../i18n/index.ts";
import { useOverflows } from "../ui/index.ts";
import { highlight, isClockQuery, type Hit, type HitGroup } from "./search.ts";

/** A hit with its place in the list (for the keys) and the session it is in. */
export interface ListedHit {
  hit: Hit;
  sessionId: string;
  index: number;
}

/** Numbers the hits through all groups, in the order they are shown. */
export function listHits(groups: readonly HitGroup[]): ListedHit[] {
  return groups
    .flatMap((group) => group.hits.map((hit) => ({ hit, sessionId: group.sessionId })))
    .map((entry, index) => ({ ...entry, index }));
}

/** Id of the option at this place; the field names it as the active one. */
export const optionId = (listId: string, index: number) => `${listId}-${index}`;

/**
 * The list of hits below the search field, grouped by session with the open session first, or the line that says that
 * nothing was found. Focus never moves into the list: it stays in the field, and the active hit is only marked and
 * scrolled into view.
 *
 * @param props.listed The hits of `groups`, numbered by `listHits`.
 * @param props.active Place of the active hit, as counted by `listHits`.
 * @param props.onPick Called with the hit that was clicked.
 */
export function HitList(props: {
  id: string;
  label: string;
  groups: readonly HitGroup[];
  listed: readonly ListedHit[];
  sessions: ProjectInfo["sessions"];
  query: string;
  active: number;
  onActive: (index: number) => void;
  onPick: (hit: ListedHit) => void;
}) {
  const { i18n } = useLingui();
  const [list, overflows] = useOverflows<HTMLDivElement>();
  useEffect(() => {
    document.getElementById(optionId(props.id, props.active))?.scrollIntoView?.({ block: "nearest" });
  }, [props.id, props.active]);
  return (
    <div
      ref={list}
      id={props.id}
      role="listbox"
      aria-label={props.label}
      tabIndex={overflows ? 0 : undefined}
      className="min-h-0 overflow-y-auto pb-1.5 empty:hidden"
    >
      {props.groups.map((group) => {
        const session = props.sessions.find((s) => s.id === group.sessionId);
        const headingId = `${props.id}-${group.sessionId}`;
        const count = group.total;
        return (
          <div key={group.sessionId} role="group" aria-labelledby={headingId}>
            <div className="flex items-baseline gap-3 px-4 pt-3 pb-1 text-[13px]">
              <span id={headingId} className="min-w-0 flex-1 truncate font-semibold">
                {session && formatDate(session.date, i18n.locale)} {session?.title}
              </span>
              <span className="flex-none text-muted">
                <Plural value={count} one="# Treffer" other="# Treffer" />
              </span>
            </div>
            {props.listed
              .filter((entry) => entry.sessionId === group.sessionId)
              .map((entry) => (
                <HitRow
                  key={entry.index}
                  id={optionId(props.id, entry.index)}
                  hit={entry.hit}
                  query={props.query}
                  active={entry.index === props.active}
                  onActive={() => props.onActive(entry.index)}
                  onPick={() => props.onPick(entry)}
                />
              ))}
          </div>
        );
      })}
    </div>
  );
}

function HitRow(props: {
  id: string;
  hit: Hit;
  query: string;
  active: boolean;
  onActive: () => void;
  onPick: () => void;
}) {
  const { hit } = props;
  return (
    <div
      id={props.id}
      role="option"
      aria-selected={props.active}
      className="grid cursor-pointer grid-cols-[4.5rem_4.25rem_1fr] items-baseline gap-x-3 px-4 py-1.5 aria-selected:bg-accent-soft"
      onPointerMove={() => props.active || props.onActive()}
      onClick={props.onPick}
    >
      <span className="truncate text-[13px] font-semibold">{hit.label}</span>
      <span className="text-[13px] text-muted tabular-nums">
        {hit.clockMs === null ? "–" : formatClock(hit.clockMs)}
      </span>
      <span className="line-clamp-2 min-w-0">
        {hit.speaker && <span className="mr-2 font-semibold">{hit.speaker}</span>}
        {highlight(hit.text, props.query).map((part, index) =>
          part.hit ? (
            <mark key={index} className="rounded-xs bg-warn-soft text-ink">
              {part.text}
            </mark>
          ) : (
            <span key={index}>{part.text}</span>
          ),
        )}
      </span>
    </div>
  );
}

/**
 * The line below the list: how many hits, that more exist than are shown, or that there are none and where was
 * searched. A live region, so a screen reader hears the result without leaving the field.
 *
 * The region is one element that stays while only its text and look change: a region that is put in with its text
 * already inside is often not announced.
 *
 * @param props.shown Number of hits in the list; smaller than `total` when the list was cut off.
 * @param props.sessionCount Number of sessions searched; 1 means “this session”.
 */
export function SearchStatus(props: { query: string; total: number; shown: number; sessionCount: number }) {
  const query = props.query.trim();
  const { total, shown, sessionCount } = props;
  const nothing = query !== "" && total === 0;
  const cut = total > shown;
  return (
    <div className={nothing ? "px-5 pt-4 pb-5" : undefined}>
      <p
        role="status"
        className={
          nothing
            ? "font-serif text-lg font-semibold"
            : cut
              ? "border-t border-line px-4 py-1.5 text-[13px] text-muted"
              : "sr-only"
        }
      >
        {!query ? null : nothing ? (
          <NothingFound query={query} sessionCount={sessionCount} />
        ) : cut ? (
          <Trans comment="Search: below a list that was cut off; {shown} hits are listed, {total} were found">
            Erste {shown} von {total} Treffern. Grenze die Suche ein, zum Beispiel mit einer Uhrzeit.
          </Trans>
        ) : (
          <Plural value={total} one="# Treffer." other="# Treffer." />
        )}
      </p>
      {nothing && (
        <p className="mt-1.5 max-w-[46ch] text-ink-2">
          {sessionCount === 1 ? (
            <Trans comment="Search, below “nothing found”: what was searched">
              Gesucht in Transkription, Notizen, Tagebuch, Quellen und Episoden dieses Einsatzes.
            </Trans>
          ) : (
            <Plural
              value={sessionCount}
              one="Gesucht in Transkription, Notizen, Tagebuch, Quellen und Episoden des einen Einsatzes."
              other="Gesucht in Transkription, Notizen, Tagebuch, Quellen und Episoden aller # Einsätze."
            />
          )}
        </p>
      )}
    </div>
  );
}

/** The sentence that nothing was found, worded for a time of day when the query is one. */
function NothingFound(props: { query: string; sessionCount: number }) {
  const { query, sessionCount } = props;
  if (isClockQuery(query)) {
    return sessionCount === 1 ? (
      <Trans comment="Search found nothing; {query} is the time of day that was typed, such as 10:15">
        Um {query} Uhr liegt in diesem Einsatz kein Eintrag.
      </Trans>
    ) : (
      <Trans comment="Search over all sessions found nothing; {query} is the time of day that was typed, such as 10:15">
        Um {query} Uhr liegt in keinem Einsatz ein Eintrag.
      </Trans>
    );
  }
  const short = query.length > 40 ? `${query.slice(0, 39).trimEnd()}…` : query;
  return (
    <Trans comment="Search found nothing; {short} is what was typed, cut off after 40 characters">
      Nichts gefunden für „{short}“.
    </Trans>
  );
}
