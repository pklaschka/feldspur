/**
 * States of the gallery for the photos of the room “Transkription”: the section “Fotos” of the list and the photo
 * sheet. The design shows no screen for them; the sheet follows `text-tagebuch`.
 */
import type { SessionView } from "../../../shared/api/index.ts";
import type { Platform } from "../../platform/index.ts";
import { showAfterSteps, showApp } from "../acting.tsx";
import { createFailure } from "../errors.tsx";
import { SESSION_ID } from "../fixtures/index.ts";
import {
  CONTEXT_PHOTO_ID,
  createDiaryStandIns,
  DIARY_TRANSCRIPTION_VIEW,
  VIEW_WITH_CONTEXT_FILE,
} from "./transcription-diary-fixture.ts";
import {
  DESCRIBED_PHOTO_ID,
  LONG_PHOTO_DESCRIPTION,
  STACKED_PHOTO_IDS,
  getViewWithChangedSources,
  PHOTO_VIEW,
  UNDESCRIBED_PHOTO_ID,
  VIEW_WITH_STACKED_PHOTOS,
  VIEW_WITH_MANY_PHOTOS,
} from "./transcription-photo-fixture.ts";
import type { GalleryState } from "../galleryState.ts";

/** The photos in the order of the sheet: the one without a time is the last. */
const lastPhoto = DIARY_TRANSCRIPTION_VIEW.sources.find(
  (source) => source.sourceKind === "photo" && source.startPlainDateTimeMs === null,
)!;

/** The states of the photos, in the order of the overview. */
export const TRANSCRIPTION_PHOTO_STATES: readonly GalleryState[] = [
  {
    id: "transcription-photo-described",
    group: "rooms/transcription",
    title:
      "Photo subject sheet: a photo with a description, the list of photos unfolded, the way to the next without one",
    render: showPhoto(DESCRIBED_PHOTO_ID),
  },
  {
    id: "transcription-photo-empty",
    group: "rooms/transcription",
    title:
      "Photo subject sheet: a photo without a description, the cursor in the field, stacking with the photo before and taking over its description offered below it",
    render: showPhoto(UNDESCRIBED_PHOTO_ID),
  },
  {
    id: "transcription-photo-offers-long",
    group: "rooms/transcription",
    title:
      "Photo subject sheet: the photo before has a long description, cut after three lines in the offers below the field and unfolded by “Ganz zeigen”",
    render: showPhoto(
      UNDESCRIBED_PHOTO_ID,
      getViewWithChangedSources(PHOTO_VIEW, { [DESCRIBED_PHOTO_ID]: { imageDescription: LONG_PHOTO_DESCRIPTION } }),
    ),
  },
  {
    id: "transcription-photo-offers-without-picture",
    group: "rooms/transcription",
    title:
      "Photo subject sheet: the photo before has neither its original nor a description, so only stacking is offered",
    render: showPhoto(
      UNDESCRIBED_PHOTO_ID,
      getViewWithChangedSources(PHOTO_VIEW, { [DESCRIBED_PHOTO_ID]: { file: "missing", imageDescription: "" } }),
    ),
  },
  {
    id: "transcription-photo-stacked",
    group: "rooms/transcription",
    title:
      "Photo subject sheet: a photo below the top one of a stack of three, with its tiles, “Nach oben legen” and “Aus dem Stapel lösen”",
    render: showPhoto(STACKED_PHOTO_IDS[0], VIEW_WITH_STACKED_PHOTOS),
  },
  {
    id: "transcription-photo-stack-top",
    group: "rooms/transcription",
    title: "Photo subject sheet: the photo on top of a stack of three, described; the list counts its photos",
    render: showPhoto(
      UNDESCRIBED_PHOTO_ID,
      getViewWithChangedSources(VIEW_WITH_STACKED_PHOTOS, {
        [UNDESCRIBED_PHOTO_ID]: { imageDescription: "Zwei Kinder am Zaun, dahinter das Gehege" },
      }),
    ),
  },
  {
    id: "transcription-photo-lightbox-stack",
    group: "rooms/transcription",
    title:
      "A photo of a stack in the lightbox from the photo subject sheet (“Groß ansehen”): the same lightbox as in “Zeitachse”, with the stack's thumbnail pager, “Bild 2 von 3” and the stack's description",
    render: showAfterSteps(
      [{ click: 'main section button[aria-haspopup="dialog"]' }],
      showPhoto(
        STACKED_PHOTO_IDS[0],
        getViewWithChangedSources(VIEW_WITH_STACKED_PHOTOS, {
          [UNDESCRIBED_PHOTO_ID]: { imageDescription: "Zwei Kinder am Zaun, dahinter das Gehege" },
        }),
      ),
    ),
  },
  {
    id: "transcription-photo-last",
    group: "rooms/transcription",
    title: "Photo subject sheet: the last photo, without a time; “Nächstes Motiv” is off",
    render: showPhoto(lastPhoto.id),
  },
  {
    id: "transcription-photo-missing",
    group: "rooms/transcription",
    title: "Photo subject sheet: the original is missing, the field still works",
    render: showPhoto(
      UNDESCRIBED_PHOTO_ID,
      getViewWithChangedSources(PHOTO_VIEW, { [UNDESCRIBED_PHOTO_ID]: { file: "missing" } }),
    ),
  },
  {
    id: "transcription-photo-save-failed",
    group: "rooms/transcription",
    title: "Photo subject sheet: saving failed, the text stays and the buttons wait",
    render: showAfterSteps(
      [{ type: "Zwei Kinder am Zaun", into: "main section textarea" }],
      showPhoto(UNDESCRIBED_PHOTO_ID, PHOTO_VIEW, {
        setImageDescription: () => Promise.reject(createFailure("main/project-lifecycle.cannotOpen", "outside")),
      }),
    ),
  },
  {
    id: "transcription-photo-many",
    group: "rooms/transcription",
    title: "List with more than 300 photos, the open one in sight",
    render: showPhoto("f-extra-200", VIEW_WITH_MANY_PHOTOS),
  },
  {
    id: "transcription-photo-context",
    group: "rooms/transcription",
    title: "Photo kept as context (K 3) with a description",
    render: showPhoto(
      CONTEXT_PHOTO_ID,
      getViewWithChangedSources(VIEW_WITH_CONTEXT_FILE, {
        [CONTEXT_PHOTO_ID]: { imageDescription: "Gelber Zettel hinter Glas, handschriftlich ergänzt." },
      }),
    ),
  },
];

/** The room with a photo open; every photo shows the stand-in picture of the gallery. */
function showPhoto(photoId: string, sessionView: SessionView = PHOTO_VIEW, calls: Partial<Platform> = {}) {
  return showApp(`/session/${SESSION_ID}/transcription?source=${photoId}`, {
    getSession: async () => sessionView,
    ...createDiaryStandIns(sessionView),
    ...calls,
  });
}
