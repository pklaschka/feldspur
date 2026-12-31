/**
 * What the search shows below its field: the hits, kept apart by session, and the line that says how many there are or
 * that there are none. The field and the keys are in `Search.tsx`.
 */
import { Plural, Trans } from "@lingui/react/macro";
import { toPlainTimeString } from "@feldspur/core/time";
import { Fragment, useEffect } from "react";
import type { ProjectInfo } from "../../../shared/api/index.ts";
import { getHighlightedParts, getTextFromSearchedPlace } from "../../platform/index.ts";
import { LineClampedText, NoValue, SessionDateAndTitle, useOverflows } from "../../ui/index.ts";
import type { Hit, HitGroup } from "./search.ts";
import { isPlainTimeStringQuery } from "./searchQuery.ts";
import styles from "./SearchResults.module.css";

/** A hit with its place in the list (for the keys) and the session it is in. */
export interface ListedHit {
  hit: Hit;
  sessionId: string;
  /** The hit's place through all groups, from 0. */
  listIndex: number;
}

/** Longest query, in characters, that “Nichts gefunden für …” repeats whole; a longer one ends in “…”. */
const SHOWN_QUERY_MAX_LENGTH = 40;
/** How many lines of the place a hit was found at the list shows at most. */
const HIT_TEXT_MAX_LINE_COUNT = 2;

/**
 * The list of hits below the search field, grouped by session with the open session first, or the line that says that
 * nothing was found. Focus never moves into the list: it stays in the field, and the active hit is only marked and
 * scrolled into view.
 *
 * @param props.listedHits The hits of `hitGroups`, numbered by `getListedHits`.
 * @param props.searchedQuery The query the hits were found for; its words are marked in them.
 * @param props.activeHitIndex Place of the active hit, as counted by `getListedHits`.
 * @param props.onPick Called with the hit that was clicked.
 */
export function HitList(props: {
  id: string;
  label: string;
  hitGroups: readonly HitGroup[];
  listedHits: readonly ListedHit[];
  sessions: ProjectInfo["sessions"];
  searchedQuery: string;
  activeHitIndex: number;
  onActiveHitIndexChange: (activeHitIndex: number) => void;
  onPick: (listedHit: ListedHit) => void;
}) {
  const [listboxRef, overflows] = useOverflows<HTMLDivElement>();
  // Syncs the scroll position of the list with the active hit.
  useEffect(() => {
    document.getElementById(getOptionId(props.id, props.activeHitIndex))?.scrollIntoView?.({ block: "nearest" });
  }, [props.id, props.activeHitIndex]);
  return (
    <div
      ref={listboxRef}
      id={props.id}
      role="listbox"
      aria-label={props.label}
      tabIndex={overflows ? 0 : undefined}
      className={styles.searchResults}
    >
      {props.hitGroups.map((hitGroup) => {
        const session = props.sessions.find((candidate) => candidate.id === hitGroup.sessionId);
        const headingId = `${props.id}-${hitGroup.sessionId}`;
        return (
          <div key={hitGroup.sessionId} role="group" aria-labelledby={headingId}>
            <HitGroupHeading headingId={headingId} session={session} groupHitCount={hitGroup.total} />
            {props.listedHits
              .filter((listedHit) => listedHit.sessionId === hitGroup.sessionId)
              .map((listedHit) => (
                <HitRow
                  key={listedHit.listIndex}
                  id={getOptionId(props.id, listedHit.listIndex)}
                  hit={listedHit.hit}
                  searchedQuery={props.searchedQuery}
                  isActive={listedHit.listIndex === props.activeHitIndex}
                  onActivate={() => props.onActiveHitIndexChange(listedHit.listIndex)}
                  onPick={() => props.onPick(listedHit)}
                />
              ))}
          </div>
        );
      })}
    </div>
  );
}

/**
 * The line below the list: how many hits, that more exist than are shown, or that there are none and where was
 * searched. A live region, so a screen reader reads out the result without leaving the field.
 *
 * The region is one element that stays while only its text and look change: a region that is put in with its text
 * already inside is often not announced.
 *
 * @param props.hitCount Number of hits found.
 * @param props.shownCount Number of hits in the list; smaller than `hitCount` when the list was cut off.
 * @param props.sessionCount Number of sessions searched; 1 means “this session”.
 */
export function SearchStatus(props: {
  searchedQuery: string;
  hitCount: number;
  shownCount: number;
  sessionCount: number;
}) {
  const trimmedQuery = props.searchedQuery.trim();
  const { hitCount, shownCount, sessionCount } = props;
  const isNothingFound = trimmedQuery !== "" && hitCount === 0;
  const isCut = hitCount > shownCount;
  return (
    <div data-state={isNothingFound ? "nothing" : isCut ? "cut" : "counted"} className={styles.status}>
      {/* The plain count is for screen readers only: the eye sees the list. */}
      <output data-visually-hidden={!(isNothingFound || isCut) || undefined}>
        {!trimmedQuery ? null : isNothingFound ? (
          <NothingFoundSentence trimmedQuery={trimmedQuery} sessionCount={sessionCount} />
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
      </output>
      {isNothingFound && (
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

/** Numbers the hits through all groups, in the order they are shown. */
export function getListedHits(hitGroups: readonly HitGroup[]): ListedHit[] {
  return hitGroups
    .flatMap((hitGroup) => hitGroup.hits.map((hit) => ({ hit, sessionId: hitGroup.sessionId })))
    .map((sessionHit, listIndex) => ({ ...sessionHit, listIndex }));
}

/** Id of the option at this place; the field names it as the active one. */
export function getOptionId(listId: string, listIndex: number) {
  return `${listId}-${listIndex}`;
}

/** Above the hits of one session: its day and name, and how many hits it has. */
function HitGroupHeading(props: {
  headingId: string;
  session: ProjectInfo["sessions"][number] | undefined;
  groupHitCount: number;
}) {
  const { session, groupHitCount } = props;
  return (
    <div className={styles.heading}>
      <strong id={props.headingId} className={styles.session}>
        {session && <SessionDateAndTitle session={session} isShort={false} />}
      </strong>
      <small className={styles.count}>
        <Plural
          comment="Search: beside a session's name above its hits; #: how many hits it has"
          value={groupHitCount}
          one="# Treffer"
          other="# Treffer"
        />
      </small>
    </div>
  );
}

/**
 * One hit as an option of the list: its kind, its clock time (a dash without one) and its text with the query's words
 * marked, from where they stand if that lies further on. Moving the pointer over it makes it the active hit; a click
 * picks it.
 */
function HitRow(props: {
  id: string;
  hit: Hit;
  searchedQuery: string;
  isActive: boolean;
  onActivate: () => void;
  onPick: () => void;
}) {
  const { hit } = props;
  const plainTimeString = hit.plainDateTimeMs === null ? null : toPlainTimeString(hit.plainDateTimeMs);
  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/interactive-supports-focus -- the focus stays in the search field, which walks the options via aria-activedescendant
    <div
      id={props.id}
      role="option"
      aria-selected={props.isActive}
      className={styles.hit}
      onPointerMove={() => props.isActive || props.onActivate()}
      onClick={props.onPick}
    >
      <b className={styles.kind}>{hit.label}</b>
      <span className={styles.plainTime}>
        {plainTimeString === null ? (
          <NoValue>
            <Trans comment="Read out by screen readers in place of a dash, where a search hit's time of day stands">
              ohne Uhrzeit
            </Trans>
          </NoValue>
        ) : (
          <time dateTime={plainTimeString}>{plainTimeString}</time>
        )}
      </span>
      <LineClampedText maxLineCount={HIT_TEXT_MAX_LINE_COUNT} className={styles.text}>
        {hit.speaker && <b className={styles.speaker}>{hit.speaker}</b>}
        {getHighlightedParts(getTextFromSearchedPlace(hit.text, props.searchedQuery), props.searchedQuery).map(
          (textPart, partIndex) =>
            textPart.hit ? (
              <mark key={partIndex}>{textPart.text}</mark>
            ) : (
              <Fragment key={partIndex}>{textPart.text}</Fragment>
            ),
        )}
      </LineClampedText>
    </div>
  );
}

/** The sentence that nothing was found, worded for a time of day when the query is one. */
function NothingFoundSentence(props: { trimmedQuery: string; sessionCount: number }) {
  const { trimmedQuery, sessionCount } = props;
  if (isPlainTimeStringQuery(trimmedQuery)) {
    const typedPlainTimeString = trimmedQuery;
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
    trimmedQuery.length > SHOWN_QUERY_MAX_LENGTH
      ? `${trimmedQuery.slice(0, SHOWN_QUERY_MAX_LENGTH - 1).trimEnd()}…`
      : trimmedQuery;
  return (
    <Trans comment="Search found nothing; {shownQuery} is what was typed, cut off after 40 characters">
      Nichts gefunden für „{shownQuery}“.
    </Trans>
  );
}
