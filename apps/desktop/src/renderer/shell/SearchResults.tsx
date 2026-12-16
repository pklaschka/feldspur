/**
 * What the search shows below its field: the hits, kept apart by session, and the line that says how many there are or
 * that there are none. The field and the keys are in `Search.tsx`.
 */
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { toPlainTimeString } from "@feldspur/core/time";
import { useEffect } from "react";
import type { ProjectInfo } from "../../shared/api.ts";
import { formatDate } from "../i18n/index.ts";
import { useOverflows } from "../ui/index.ts";
import { highlight, isPlainTimeStringQuery, type Hit, type HitGroup } from "./search.ts";
import styles from "./SearchResults.module.css";

/** Longest query, in characters, that “Nichts gefunden für …” repeats whole; a longer one ends in “…”. */
const SHOWN_QUERY_MAX_LENGTH = 40;

/** A hit with its place in the list (for the keys) and the session it is in. */
export interface ListedHit {
  hit: Hit;
  sessionId: string;
  index: number;
}

/** Numbers the hits through all groups, in the order they are shown. */
export function getListedHits(groups: readonly HitGroup[]): ListedHit[] {
  return groups
    .flatMap((group) => group.hits.map((hit) => ({ hit, sessionId: group.sessionId })))
    .map((entry, index) => ({ ...entry, index }));
}

/** Id of the option at this place; the field names it as the active one. */
export const getOptionId = (listId: string, index: number) => `${listId}-${index}`;

/**
 * The list of hits below the search field, grouped by session with the open session first, or the line that says that
 * nothing was found. Focus never moves into the list: it stays in the field, and the active hit is only marked and
 * scrolled into view.
 *
 * @param props.listed The hits of `groups`, numbered by `getListedHits`.
 * @param props.active Place of the active hit, as counted by `getListedHits`.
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
  const [listbox, overflows] = useOverflows<HTMLDivElement>();
  useEffect(() => {
    document.getElementById(getOptionId(props.id, props.active))?.scrollIntoView?.({ block: "nearest" });
  }, [props.id, props.active]);
  return (
    <div
      ref={listbox}
      id={props.id}
      role="listbox"
      aria-label={props.label}
      tabIndex={overflows ? 0 : undefined}
      className={styles.searchResults}
    >
      {props.groups.map((group) => {
        const session = props.sessions.find((candidate) => candidate.id === group.sessionId);
        const headingId = `${props.id}-${group.sessionId}`;
        return (
          <div key={group.sessionId} role="group" aria-labelledby={headingId}>
            <HitGroupHeading headingId={headingId} session={session} groupHitCount={group.total} />
            {props.listed
              .filter((entry) => entry.sessionId === group.sessionId)
              .map((entry) => (
                <HitRow
                  key={entry.index}
                  id={getOptionId(props.id, entry.index)}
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

/** Above the hits of one session: its day and name, and how many hits it has. */
function HitGroupHeading(props: {
  headingId: string;
  session: ProjectInfo["sessions"][number] | undefined;
  groupHitCount: number;
}) {
  const { i18n } = useLingui();
  const { session, groupHitCount } = props;
  return (
    <div className={styles.heading}>
      <span id={props.headingId} className={styles.session}>
        {session && formatDate(session.date, i18n.locale)} {session?.title}
      </span>
      <span className={styles.count}>
        <Plural
          comment="Search: beside a session's name above its hits; #: how many hits it has"
          value={groupHitCount}
          one="# Treffer"
          other="# Treffer"
        />
      </span>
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
      className={styles.hit}
      onPointerMove={() => props.active || props.onActive()}
      onClick={props.onPick}
    >
      <span className={styles.kind}>{hit.label}</span>
      <span className={styles.plainTime}>
        {hit.plainDateTimeMs === null ? "–" : toPlainTimeString(hit.plainDateTimeMs)}
      </span>
      <span className={styles.text}>
        {hit.speaker && <span className={styles.speaker}>{hit.speaker}</span>}
        {highlight(hit.text, props.query).map((part, index) =>
          part.hit ? <mark key={index}>{part.text}</mark> : <span key={index}>{part.text}</span>,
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
 * @param props.hitCount Number of hits found.
 * @param props.shownCount Number of hits in the list; smaller than `hitCount` when the list was cut off.
 * @param props.sessionCount Number of sessions searched; 1 means “this session”.
 */
export function SearchStatus(props: { query: string; hitCount: number; shownCount: number; sessionCount: number }) {
  const query = props.query.trim();
  const { hitCount, shownCount, sessionCount } = props;
  const nothing = query !== "" && hitCount === 0;
  const isCut = hitCount > shownCount;
  return (
    <div data-state={nothing ? "nothing" : isCut ? "cut" : "counted"} className={styles.status}>
      {/* The plain count is for screen readers only: the eye sees the list. */}
      <p role="status" data-visually-hidden={!(nothing || isCut) || undefined}>
        {!query ? null : nothing ? (
          <NothingFound query={query} sessionCount={sessionCount} />
        ) : isCut ? (
          <Trans comment="Search: below a list that was cut off; {shownCount} hits are listed, {hitCount} were found">
            Erste {shownCount} von {hitCount} Treffern. Grenze die Suche ein, zum Beispiel mit einer Uhrzeit.
          </Trans>
        ) : (
          <Plural
            comment="Search, for screen readers below the list: how many hits were found"
            value={hitCount}
            one="# Treffer."
            other="# Treffer."
          />
        )}
      </p>
      {nothing && (
        <p className={styles.searched}>
          {sessionCount === 1 ? (
            <Trans comment="Search, below “nothing found”: what was searched">
              Gesucht in Transkription, Notizen, Tagebuch, Quellen und Episoden dieses Einsatzes.
            </Trans>
          ) : (
            <Plural
              comment="Search, below “nothing found”: what was searched; #: how many sessions"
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
  if (isPlainTimeStringQuery(query)) {
    const typedPlainTimeString = query;
    return sessionCount === 1 ? (
      <Trans comment="Search found nothing; {typedPlainTimeString} is the time of day that was typed, such as 10:15">
        Um {typedPlainTimeString} Uhr liegt in diesem Einsatz kein Eintrag.
      </Trans>
    ) : (
      <Trans comment="Search over all sessions found nothing; {typedPlainTimeString} is the time of day that was typed, such as 10:15">
        Um {typedPlainTimeString} Uhr liegt in keinem Einsatz ein Eintrag.
      </Trans>
    );
  }
  const shownQuery =
    query.length > SHOWN_QUERY_MAX_LENGTH ? `${query.slice(0, SHOWN_QUERY_MAX_LENGTH - 1).trimEnd()}…` : query;
  return (
    <Trans comment="Search found nothing; {shownQuery} is what was typed, cut off after 40 characters">
      Nichts gefunden für „{shownQuery}“.
    </Trans>
  );
}
