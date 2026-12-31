/**
 * States of the gallery for the frame of the room “Transkription”: the session still loading, one that cannot be
 * read, one without anything to transcribe or type up, and an address whose recording is gone.
 */
import { createFailure } from "../errors.tsx";
import { showApp } from "../acting.tsx";
import { SESSION_ID, SESSION_VIEW } from "../fixtures/index.ts";
import { TRANSCRIPTION_VIEW } from "./transcription-fixture.ts";
import type { GalleryState } from "../galleryState.ts";

const ROOM = `/session/${SESSION_ID}/transcription`;

/** The states of the room's frame, in the order of the overview. */
export const TRANSCRIPTION_ROOM_STATES: readonly GalleryState[] = [
  {
    id: "transcription-room-loading",
    group: "rooms/transcription",
    title: "Room “Transkription” while the session is still being read",
    showsLoadingPlaceholder: true,
    render: showApp(ROOM, { getSession: () => new Promise(() => {}) }),
  },
  {
    id: "transcription-room-error",
    group: "rooms/transcription",
    title: "Room “Transkription” of a session that cannot be read",
    render: showApp(ROOM, {
      getSession: () => Promise.reject(createFailure("main/project-lifecycle.cannotOpen", "outside")),
    }),
  },
  {
    id: "transcription-room-empty",
    group: "rooms/transcription",
    title: "Room “Transkription” of a session without recordings, diary and context",
    render: showApp(ROOM, {
      getSession: async () => ({ ...SESSION_VIEW, sources: [], transcriptLines: [], diaryEntries: [], scanPages: [] }),
    }),
  },
  {
    id: "transcription-room-missing",
    group: "rooms/transcription",
    title: "Room “Transkription” at the address of a recording that is gone: the hint beside the list",
    render: showApp(`${ROOM}?source=gone`, { getSession: async () => TRANSCRIPTION_VIEW }),
  },
];
