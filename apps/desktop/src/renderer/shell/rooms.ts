/**
 * The five rooms of a session in the order of the header. The rooms do not know each other; only here and in the
 * header (`SessionHead.tsx`) do they stand side by side. The id (`id`) is part of the address (`router.tsx`).
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import type { ComponentType } from "react";
import type { SessionView } from "../../shared/api.ts";
import type { KeySheetPart, KeySheetRow } from "../commands/index.ts";
import type { OpenWorkContext, OpenWorkGroup } from "../platform/index.ts";
import { getMaterialOpenWorkGroups, MaterialRoom } from "../rooms/material/index.ts";
import { getExportOpenWorkGroups, ExportRoom } from "../rooms/export/index.ts";
import { PreviewRoom } from "../rooms/preview/index.ts";
import {
  TIMELINE_KEY_SHEET,
  TIMELINE_TASKS,
  getTimelineOpenWorkGroups,
  isTimelineWorkDone,
  TimelineRoom,
  type TimelineTaskId,
} from "../rooms/timeline/index.ts";
import { isTranscriptionWorkDone, TranscriptionRoom } from "../rooms/transcription/index.ts";

/** The words of the button in the header that leads on to a room (“Weiter zur Zeitachse”); translated when shown. */
export interface OnwardButtonText {
  /** The button's text. */
  label: MessageDescriptor;
  /** Its tooltip: what is done in the room it leads to, before the key that opens that room (design, header). */
  tooltip: MessageDescriptor;
}

/** A room of a session: id in the address, name in the header and its component. */
export interface RoomEntry {
  /** The room in the address (`/session/$sessionId/<id>`) and in the scope of its commands (`rooms/<id>`). */
  id: string;
  /** Name on the room's tab; translated when displayed (`t(room.label)`). */
  label: MessageDescriptor;
  /** The button in the room before, which leads on to this one; the first room has none. */
  onward?: OnwardButtonText;
  /**
   * The room as the place where work stopped, with the one file it works on (“Transkription von {fileLabel}”); only a
   * room that works on one file at a time has it, and only such a room keeps the file in the place (`place.ts`).
   */
  labelWithFile?: MessageDescriptor;
  /**
   * The room as the place where work stopped, with the task open in it (“Zeitachse · Tagebuch”), by the task's id in
   * the address; only a room whose tasks are part of its address has it, and only such a room keeps the task in the
   * place (`place.ts`).
   */
  taskPlaceLabels?: Readonly<Record<string, MessageDescriptor>>;
  /** Half a sentence on what happens in the room; the outlook of an empty project lists the five. */
  workSummary: MessageDescriptor;
  /**
   * Whether the room's work in a session is done, read from the session's view: then the button that leads on to the
   * next room is the header's main button. A room without it never makes the way on stand out.
   */
  isWorkDone?: (sessionView: SessionView) => boolean;
  /**
   * What is still to be done in the room for the session, as groups of the list “Offen” in the header
   * (`OpenWorkSheet`): each room names its own open work items, `shell` puts them together and counts them. A room
   * without it reports nothing.
   */
  getOpenWorkGroups?: (sessionView: SessionView, context: OpenWorkContext) => OpenWorkGroup[];
  /**
   * What the keyboard does in the room without a command of the registry behind it (typing anywhere lands in the row
   * for new lines): a row of its own at the end of the room's keys on the sheet “Alle Tasten”.
   */
  keySheetHint?: { keys: MessageDescriptor; label: MessageDescriptor };
  /**
   * How the room's commands stand on the sheet “Alle Tasten”: the rows that tell of several commands at once, and
   * the parts of the room whose commands have a scope and a heading of their own (the tasks of “Zeitachse”). Without
   * it every command of the room's scope has its own row, and those of other scopes are not listed.
   */
  keySheet?: { sharedKeyRows: readonly KeySheetRow[]; keySheetParts: readonly KeySheetPart[] };
  /**
   * The room's page, below the session's header; it loads the session's view itself. What is open in the other rooms
   * it reads with `useSessionOpenWork` (`platform`).
   */
  Component: ComponentType<{ sessionId: string }>;
}

/** The five rooms in the order of the header; the position also determines the digit key. */
export const ROOMS = [
  // lingui-set comment="Name of one of the five rooms (work steps) of a session, on its tab in the header"
  {
    id: "material",
    label: msg`Material`,
    workSummary: msg({
      comment: "Half a sentence after a room's name on what happens there",
      message: "Dateien des Tages einsammeln",
    }),
    getOpenWorkGroups: getMaterialOpenWorkGroups,
    Component: MaterialRoom,
  },
  {
    id: "timeline",
    label: msg`Zeitachse`,
    onward: {
      label: msg({ comment: "Button in the header: leads on to the next room", message: "Weiter zur Zeitachse" }),
      tooltip: msg({
        comment: "Tooltip of “Weiter zur Zeitachse” in the header, before the key that opens the room",
        message: "Alles da? Dann die Uhren abgleichen",
      }),
    },
    workSummary: msg({
      comment: "Half a sentence after a room's name on what happens there",
      message: "Geräte auf eine gemeinsame Zeit bringen",
    }),
    taskPlaceLabels: {
      clocks: msg({
        comment:
          "Start page, where work stopped: the room “Zeitachse” and, after the dot, the task open in it (the name of its tab)",
        message: "Zeitachse · Uhren",
      }),
      diary: msg({
        comment:
          "Start page, where work stopped: the room “Zeitachse” and, after the dot, the task open in it (the name of its tab)",
        message: "Zeitachse · Tagebuch",
      }),
      decisions: msg({
        comment:
          "Start page, where work stopped: the room “Zeitachse” and, after the dot, the task open in it (the name of its tab)",
        message: "Zeitachse · Zu entscheiden",
      }),
    } satisfies Record<TimelineTaskId, MessageDescriptor>,
    isWorkDone: isTimelineWorkDone,
    keySheet: TIMELINE_KEY_SHEET,
    getOpenWorkGroups: getTimelineOpenWorkGroups,
    Component: TimelineRoom,
  },
  {
    id: "transcription",
    label: msg`Transkription`,
    onward: {
      label: msg({ comment: "Button in the header: leads on to the next room", message: "Weiter zur Transkription" }),
      tooltip: msg({
        comment: "Tooltip of “Weiter zur Transkription” in the header, before the key that opens the room",
        message: "Mitschreiben und Tagebuch abtippen",
      }),
    },
    labelWithFile: msg({
      comment:
        "Start page, where work stopped: the room “Transkription” with the file being transcribed; {fileLabel}: its short label, like V-02",
      message: "Transkription von {fileLabel}",
    }),
    workSummary: msg({
      comment: "Half a sentence after a room's name on what happens there",
      message: "Aufnahmen abtippen",
    }),
    isWorkDone: isTranscriptionWorkDone,
    keySheetHint: {
      keys: msg({
        comment:
          "Sheet “Alle Tasten”, room “Transkription”, in the column of the keys: no key but simply starting to type",
        message: "Einfach lostippen",
      }),
      label: msg({
        comment:
          "Sheet “Alle Tasten”, room “Transkription”, after “Einfach lostippen”: what is typed outside a field lands in the row for a new transcript line",
        message: "Schreibt in die neue Zeile, auch ohne Klick ins Feld",
      }),
    },
    Component: TranscriptionRoom,
  },
  {
    id: "preview",
    label: msg`Vorschau`,
    onward: {
      label: msg({ comment: "Button in the header: leads on to the next room", message: "Weiter zur Vorschau" }),
      tooltip: msg({
        comment: "Tooltip of “Weiter zur Vorschau” in the header, before the key that opens the room",
        message: "Ansehen, wie alles zusammenkommt",
      }),
    },
    workSummary: msg({
      comment: "Half a sentence after a room's name on what happens there",
      message: "das Ergebnis abspielen, bevor es ausgegeben wird",
    }),
    // The room reports nothing to “Offen” and never makes “Weiter zur Ausgabe” the main button (design, `vorschau`).
    keySheetHint: {
      keys: msg({
        comment:
          "Sheet “Alle Tasten”, room “Vorschau”, in the column of the keys: the digit keys 1 to 9 and the digit 0",
        message: "1 … 9, 0",
      }),
      label: msg({
        comment:
          "Sheet “Alle Tasten”, room “Vorschau”, after “1 … 9, 0”: a digit lets only the device track with that number be heard, 0 all of them again",
        message: "Nur diese Spur hören; 0: alle hören",
      }),
    },
    Component: PreviewRoom,
  },
  {
    id: "export",
    label: msg`Ausgabe`,
    onward: {
      label: msg({ comment: "Button in the header: leads on to the next room", message: "Weiter zur Ausgabe" }),
      tooltip: msg({
        comment: "Tooltip of “Weiter zur Ausgabe” in the header, before the key that opens the room",
        message: "Stimmt es so? Dann ausgeben",
      }),
    },
    workSummary: msg({
      comment: "Half a sentence after a room's name on what happens there",
      message: "Einsatztranskript und Montagevideo erstellen",
    }),
    getOpenWorkGroups: getExportOpenWorkGroups,
    Component: ExportRoom,
  },
  // lingui-reset
] as const satisfies readonly RoomEntry[];

/** Id of one of the five rooms, as it stands in the address. */
export type RoomId = (typeof ROOMS)[number]["id"];

/** The room a session opens in when nothing names another: the first one. */
export const FIRST_ROOM: RoomId = ROOMS[0].id;

/** The room for an id from the address; unknown ids give `undefined`. */
export function findRoom(roomId: string): RoomEntry | undefined {
  return ROOMS.find((room) => room.id === roomId);
}

/**
 * The name of a room as a place where work stopped, untranslated: its name on the tab (“Zeitachse”), with the task
 * open in it (“Zeitachse · Tagebuch”) or with the file open in it (“Transkription von V-02”) where the room has a
 * wording for that.
 *
 * @param sourceLabel Short label of the file open in the room (“V-02”); `undefined` if the place names none.
 * @param taskId The task open in the room, as it stands in the address; `undefined` if the place names none.
 * @returns `undefined` for an id that names no room.
 */
export function findRoomPlaceLabel(
  roomId: string,
  sourceLabel: string | undefined,
  taskId: string | undefined,
): MessageDescriptor | undefined {
  const room = findRoom(roomId);
  if (!room) return undefined;
  const taskPlaceLabel = taskId === undefined ? undefined : room.taskPlaceLabels?.[taskId];
  if (taskPlaceLabel) return taskPlaceLabel;
  if (!room.labelWithFile || sourceLabel === undefined) return room.label;
  return { ...room.labelWithFile, values: { fileLabel: sourceLabel } };
}

/** The room that follows `roomId` in the order of work; `undefined` after the last one and for unknown ids. */
export function findRoomAfter(roomId: string): RoomEntry | undefined {
  const roomIndex = ROOMS.findIndex((room) => room.id === roomId);
  return roomIndex < 0 ? undefined : ROOMS[roomIndex + 1];
}

/**
 * The address of a room of a session, in the shape the router's `navigate` and `Link` take. The room “Zeitachse” has a
 * route of its own (its tasks are part of the address, `router.tsx`); without a task it shows the first one.
 *
 * @param timelineTaskId For the room “Zeitachse”: the task to open there; `undefined` for the first one.
 */
export function getRoomAddress(sessionId: string, roomId: string, timelineTaskId?: TimelineTaskId) {
  if (roomId === "timeline" && timelineTaskId) return { to: TIMELINE_TASKS[timelineTaskId].to, params: { sessionId } };
  if (roomId === "timeline") return { to: "/session/$sessionId/timeline", params: { sessionId } } as const;
  return { to: "/session/$sessionId/$room", params: { sessionId, room: roomId } } as const;
}
