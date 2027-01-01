/**
 * What was typed as an image's description and had not arrived in the project when its sheet was left: kept while the
 * session is open, so a save that fails on the way out loses nothing. The sheet opens with it again.
 */
import type { SourceView } from "../../../../../shared/api/index.ts";
import { askBeforeLosingText, createRoomStore } from "../../../../platform/index.ts";

/** A description on its way to the project, or one that did not get there. */
interface UnsavedImageDescriptionDraft {
  draft: string;
  /** What the project held as the sheet was left: a draft made on another text is out of date. */
  savedText: string;
}

/** What can happen to the drafts. */
type UnsavedImageDescriptionDraftsEvent =
  /** A sheet was left with something the project does not hold yet. */
  | { type: "keepDraft"; sourceId: string; unsavedDraft: UnsavedImageDescriptionDraft }
  /** The draft arrived. */
  | { type: "forgetDraft"; sourceId: string };

/** The store of these drafts, by the image's id; cleared when the session switches. */
export const unsavedImageDescriptionDrafts = createRoomStore<
  { unsavedDraftBySourceId: Record<string, UnsavedImageDescriptionDraft> },
  UnsavedImageDescriptionDraftsEvent
>("transcription/unsavedImageDescriptionDrafts", { unsavedDraftBySourceId: {} }, (state, event) => {
  if (event.type === "keepDraft") state.unsavedDraftBySourceId[event.sourceId] = event.unsavedDraft;
  else delete state.unsavedDraftBySourceId[event.sourceId];
});

// The sheet was left and the save failed: the text is nowhere but here.
askBeforeLosingText(() => Object.keys(unsavedImageDescriptionDrafts.get().unsavedDraftBySourceId).length > 0);

/** The draft kept for an image; `null` for none, and for one the project has moved on from since. */
export function findUnsavedImageDescriptionDraft(image: SourceView): string | null {
  const unsavedDraft = unsavedImageDescriptionDrafts.get().unsavedDraftBySourceId[image.id];
  return unsavedDraft?.savedText === image.imageDescription ? unsavedDraft.draft : null;
}
