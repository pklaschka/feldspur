/**
 * How the room shows the words a search found, the same wherever the hit lies: marked in a text one reads, selected in
 * a field one types in (a field cannot hold marks). Both stay until the next key or press (`useSearchMarkEnd`).
 */
import { useEffect, type RefObject } from "react";
import { findBestSearchedPlace, getHighlightedParts } from "../../platform/index.ts";
import { scrollToFieldSelection } from "./scrollToFieldSelection.ts";
import { transcription, type TranscriptionHighlight } from "./store.ts";

/** A text with the searched words marked (`<mark>`); as it is while nothing was searched (`null`). */
export function SearchedText(props: { text: string; searchedText: string | null }) {
  if (props.searchedText === null) return props.text;
  return getHighlightedParts(props.text, props.searchedText).map((textPart, partIndex) =>
    textPart.hit ? <mark key={partIndex}>{textPart.text}</mark> : textPart.text,
  );
}

/** What was searched for, where the opened search hit lies in this place; otherwise `null`. */
export function useSearchedText(place: TranscriptionHighlight): string | null {
  const placeKey = getPlaceKey(place);
  return transcription.useValue(({ searchMark }) =>
    searchMark && getPlaceKey(searchMark.foundIn) === placeKey ? searchMark.searchedText : null,
  );
}

/** Whether a jump has just led to this place, which is then tinted for a moment. */
export function useIsPlaceHighlighted(place: TranscriptionHighlight): boolean {
  const placeKey = getPlaceKey(place);
  return transcription.useValue(({ highlight }) => highlight !== null && getPlaceKey(highlight) === placeKey);
}

/**
 * Does `selectSearchedText` to a field when a search hit is opened that lies in it. Call it after whatever else puts the text cursor into the field as it opens.
 *
 * @param searchedText What was searched for (`useSearchedText`); `null` leaves the field as it is.
 */
export function useSearchedTextSelection(
  fieldRef: RefObject<HTMLInputElement | HTMLTextAreaElement | null>,
  searchedText: string | null,
): void {
  // Syncs the selection of the field (the page, outside React) with the search hit that was opened.
  useEffect(() => {
    if (fieldRef.current && searchedText !== null) selectSearchedText(fieldRef.current, searchedText);
  }, [fieldRef, searchedText]);
}

/**
 * Selects the place in a field where the most searched words stand side by side (`findBestSearchedPlace`), brings it into
 * view and focuses the field. A field without them stays as it is.
 */
export function selectSearchedText(field: HTMLInputElement | HTMLTextAreaElement, searchedText: string): void {
  const searchedPlace = findBestSearchedPlace(field.value, searchedText);
  if (!searchedPlace) return;
  field.setSelectionRange(searchedPlace.startIndex, searchedPlace.endIndex);
  field.focus({ preventScroll: true });
  scrollToFieldSelection(field);
}

/** One text per place, to compare two of them. */
function getPlaceKey(place: TranscriptionHighlight): string {
  return JSON.stringify(Object.entries(place).toSorted());
}
