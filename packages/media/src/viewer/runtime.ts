/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
/**
 * Behaviour of the viewer in the browser. The function is written into the HTML file via Function#toString and
 * called there. Therefore: no imports at runtime (types only), no references to other parts of this module, and only
 * language features and web APIs that all current browsers know (not only Chromium). What only some browsers can do
 * (file access, WebCodecs) is checked first.
 *
 * The DOM types apply to the whole package through the reference above; please do not use them in Node code anyway.
 *
 * Context: part of the viewer that the export writes. `getViewerScript`
 * (`packages/media/src/viewer/html.ts`) embeds the function. In the app the same function runs in the room “Vorschau”
 * (preview, issue #131): there the UI calls it in a frame of its own and gives it, with `ViewerHost`, a playback from
 * the originals instead of the montage video. The HTML skeleton with all IDs and the data (`viewerData`, type
 * `ViewerData`) come from `html.ts`, the look from `style.ts`. Structure below: helpers, state (`state`), lines,
 * context, images, timeline, video, audio tracks, search, view, keyboard shortcuts, start. There is no framework: the
 * script sets `data-` attributes and CSS variables, the CSS does the rest. Comments inside the function can end up in
 * the exported HTML file, so keep them sparse there.
 */
import type { ViewerData } from "./viewer-data.ts";
import type { Mp4AudioInfo, Mp4AudioTrack, readMp4Audio } from "./mp4-audio.ts";

/**
 * What the app gives the viewer instead of the video file (“Vorschau” (preview) step). The HTML file has no such thing.
 */
export interface ViewerHost {
  /** Playback with the properties and events of a `<video>`, as far as the viewer uses them. */
  video: HTMLVideoElement;
  /** Solo and mute: the audio tracks (index like `ViewerData.audio`) that should be audible; null = all. */
  mix: (tracks: number[] | null) => void;
  /**
   * The app runs the actions from its own commands (`ViewerHandle.run`): the viewer then leaves its key table alone.
   * Fields and dialogs keep their keys (Enter and Esc in the search and the time of day field).
   */
  handlesShortcuts?: boolean;
  /** Called whenever someone changed how the viewer sounds or how fast it plays. */
  onPlaybackSettingsChange?: (playbackSettings: ViewerPlaybackSettings) => void;
  /**
   * Shows a short message (“Der Einsatz läuft von … bis …”) where the app shows its own. Without it, and in full
   * screen, where nothing of the app is seen, the viewer shows the message itself.
   */
  showMessage?: (text: string) => void;
}

/**
 * How the montage sounds and how fast it plays in the viewer: speed, volume, and the device tracks switched to S and
 * M. Whether it is playing and at which position is not part of it.
 */
export interface ViewerPlaybackSettings {
  /** 1 is real time. */
  playbackRate: number;
  /** Position of the slider, 0 … 1. */
  volume: number;
  /** All sound is off. */
  isMuted: boolean;
  /**
   * Names of the device tracks switched to solo (`ViewerData.lanes[].title`). Names and not places: after a change of
   * the session a track can be in a different place. Two devices of the same name are switched together.
   */
  soloTrackTitles: string[];
  /** Names of the device tracks switched to mute. */
  mutedTrackTitles: string[];
}

/**
 * What is seen in the viewer, in seconds of the montage (the viewer's own scale): what the room “Vorschau” (preview)
 * is told by its embedded viewer and hands back with `ViewerHandle.restore`.
 */
export interface ViewerViewState {
  /** Playback position, in seconds from the start of the montage. */
  positionSeconds: number;
  /** “läuft mit”: the session transcript follows the playback. */
  isFollowing: boolean;
  /**
   * The line at the top of the session transcript: its position in seconds of the montage and its distance to the
   * upper edge of the list in px. `null`: none in particular, the current line counts.
   */
  topLine: { positionSeconds: number; offsetFromTopPx: number } | null;
  /**
   * The current line, as index in `SessionPreview.sessionTranscriptEntryOrigins` (`data-i`); `null`: none, or the
   * position alone decides. Several lines can begin at the same time (a recording and a photo), and the position would
   * always mean the last of them.
   */
  currentSessionTranscriptEntryIndex: number | null;
  /** The text in the search field of the session transcript, as typed; empty: nothing is searched for. */
  searchText: string;
  /** The section of the timeline that is zoomed in on, in seconds of the montage; `null`: the whole montage. */
  visibleTimelineRange: { fromSeconds: number; toSeconds: number } | null;
}

/** What `runViewer` hangs on `window.feldspur`, as far as the app's embedded viewer and the tests use it. */
export interface ViewerHandle {
  /**
   * `time`: position in s of the montage; `currentIndex`: index of the current line (`data-i`), −1 = none;
   * `searchText`: as typed; `viewFrom`, `viewTo`: visible section of the timeline in s of the montage.
   */
  state: {
    time: number;
    isPlaying: boolean;
    isFollowing: boolean;
    currentIndex: number;
    searchText: string;
    viewFrom: number;
    viewTo: number;
  };
  /**
   * Carries out an action.
   *
   * @param deviceTrackIndex Only for `soloTrack` and `muteTrack`: the device track of the timeline, counted from 0.
   *   With it `soloTrack` lets only this track be heard (as the digit keys do). Without it both apply to the track
   * that has the focus or is under the pointer.
   * @returns `false` if there was nothing to do (e.g. `soloTrack` without a track under the pointer).
   */
  run: (actionName: ViewerActionName, deviceTrackIndex?: number) => boolean;
  /** Jumps to a position (s of the montage). */
  seek: (seconds: number, options?: SeekOptions) => void;
  /** Restores a view seen before, without animation. */
  restore: (viewerViewState: ViewerViewState) => void;
  /** Takes over remembered playback settings; tracks that are not there any more are left out. */
  restorePlaybackSettings: (playbackSettings: ViewerPlaybackSettings) => void;
  /** Opens or closes the context column; without argument it toggles. */
  toggleContext: (shouldOpen?: boolean) => void;
}

/** How a jump lands (`ViewerHandle.seek`), beside its position. */
interface SeekOptions {
  /** Switches “läuft mit” (follows) back on. */
  shouldFollow?: boolean;
  /**
   * The line that is meant (`data-i`); without it, of several lines that begin there the last becomes the current one.
   */
  lineIndex?: number;
}

/**
 * What the viewer can do under a name. The viewer's own key table (in `runViewer`) and the commands of the app (room
 * “Vorschau” (preview)) both refer to these names; `ViewerHandle.run` carries one out. The one list for the script,
 * the room and the page in its frame. Only the type reaches `runViewer` (the function is embedded by itself and must
 * not refer to anything outside).
 */
export const VIEWER_ACTION_NAMES = {
  /** Plays, or pauses when playing. */
  togglePlayback: "togglePlayback",
  /** Five seconds back. */
  skipBack: "skipBack",
  /** Five seconds forward. */
  skipForward: "skipForward",
  /** Thirty seconds back (J). */
  skipFarBack: "skipFarBack",
  /** Thirty seconds forward (L). */
  skipFarForward: "skipFarForward",
  /** To the line of the session transcript before the current one. */
  showPreviousLine: "showPreviousLine",
  /** To the line of the session transcript after the current one. */
  showNextLine: "showNextLine",
  /** To the start of the episode before. */
  showPreviousEpisode: "showPreviousEpisode",
  /** To the start of the next episode. */
  showNextEpisode: "showNextEpisode",
  /** One step of playback rate down. */
  slowDown: "slowDown",
  /** One step of playback rate up. */
  speedUp: "speedUp",
  /** All sound off or on again. */
  toggleMute: "toggleMute",
  /** Only one device track is heard: the one named with the action, else the one under focus or pointer. */
  soloTrack: "soloTrack",
  /** One device track is not heard: the one named with the action, else the one under focus or pointer. */
  muteTrack: "muteTrack",
  /** Every device track is heard again. */
  hearAllTracks: "hearAllTracks",
  /** The video fills the screen, or leaves full screen. */
  toggleFullscreen: "toggleFullscreen",
  /** “läuft mit”: the session transcript follows the playback, or stops following. */
  toggleFollowing: "toggleFollowing",
  /** Shows or hides the column “Kontext”. */
  toggleContext: "toggleContext",
  /** Enlarges the time line. */
  zoomIn: "zoomIn",
  /** Shrinks the time line. */
  zoomOut: "zoomOut",
  /** Opens the search field of the session transcript and puts the focus there. */
  focusSearch: "focusSearch",
  /** Puts the focus into the field for the time of day. */
  focusPlainTime: "focusPlainTime",
  /** Opens the viewer's own dialog “Tastenkürzel”. Only in the exported file (?); the app shows its own key sheet. */
  showKeyboardShortcuts: "showKeyboardShortcuts",
} as const satisfies Record<string, string>;
/** Name of something the viewer's script can do (`VIEWER_ACTION_NAMES`). */
export type ViewerActionName = keyof typeof VIEWER_ACTION_NAMES;

/**
 * `data-action` of the button “Uhr abgleichen” on a line whose position is uncertain. Only in the app, and nothing the
 * script does itself: the page of the room “Vorschau” (preview) receives the click and takes the person to the clock.
 */
export const DEVICE_CLOCK_SYNC_ACTION_NAME = "syncDeviceClock";

/**
 * Entry point of the viewer, called once when the page loads. `readMp4` is `readMp4Audio`
 * (`packages/media/src/viewer/mp4-audio.ts`), passed as an argument because the function must not know anything from
 * outside. Times without suffix are seconds of video time here (like `video.currentTime`), the data in `viewerData` on
 * the other hand ms.
 */
export function runViewer(readMp4: typeof readMp4Audio, host?: ViewerHost): void {
  // ───── Helpers ─────
  const getElement = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const createElement = (tag: string, className?: string, text?: string | number) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = String(text);
    return node;
  };
  const padTwoDigits = (value: number) => String(value).padStart(2, "0");
  const viewerData = JSON.parse(getElement("feldspur-daten").textContent || "{}") as ViewerData;
  // Remember access to the video under the first two blocks of the montage ID: they stand for the video,
  // the third block only for the text state.
  const videoKey = viewerData.montageId.split("-").slice(0, 3).join("-");
  const DURATION_SECONDS = Math.max(0.001, viewerData.durationMs / 1000);
  const clamp = (seconds: number) => Math.min(DURATION_SECONDS, Math.max(0, seconds));
  /**
   * Position in whole ms, as the data counts: `m / 1000 * 1000` can come out just below `m`, and the start of an
   * episode would then still count as the card before it.
   */
  const toMontageMs = (seconds: number) => Math.round(seconds * 1000);
  /** Session time (`plainDateTimeMs`) at a position of the video (s); in a card it does not advance. */
  const getPlainDateTimeMsAt = (seconds: number) => {
    const montageMs = toMontageMs(seconds);
    const segment =
      viewerData.segments.find((viewerSegment) => montageMs >= viewerSegment.m0 && montageMs < viewerSegment.m1) ??
      viewerData.segments[viewerData.segments.length - 1];
    if (!segment) return 0;
    return segment.k === "c" ? segment.c0 : segment.c0 + Math.min(montageMs - segment.m0, segment.c1 - segment.c0);
  };
  /** Inverse of `getPlainDateTimeMsAt`: position (s) at a session time; in a skipped gap the start of what follows. */
  const getSecondsAtPlainDateTimeMs = (plainDateTimeMs: number) => {
    const segments = viewerData.segments;
    const segmentIndex = segments.findIndex((viewerSegment) => plainDateTimeMs < viewerSegment.c1);
    const segment = segments[segmentIndex];
    if (!segment) return DURATION_SECONDS;
    if (plainDateTimeMs <= segment.c0) return segment.m0 / 1000;
    if (segment.k === "c") return segment.m1 / 1000;
    return (segment.m0 + Math.min(plainDateTimeMs - segment.c0, segment.m1 - segment.m0)) / 1000;
  };
  /**
   * “1305”, “130530”, “905”, “13:05”, “13.05.30” → its distance from the start of a day and how exactly it was typed
   * (to the minute or to the second); null: not a time of day.
   */
  const parsePlainTime = (text: string) => {
    const typed = text.trim();
    let parts: string[];
    if (/^\d{1,6}$/.test(typed)) {
      const digits = typed.length <= 2 ? `${typed}00` : typed;
      parts = (digits.length % 2 ? `0${digits}` : digits).match(/\d\d/g) ?? [];
    } else if (/^\d{1,2}([:.]\d{1,2}){1,2}$/.test(typed)) parts = typed.split(/[:.]/);
    else return null;
    const hours = Number(parts[0]);
    const minutes = Number(parts[1] ?? 0);
    const seconds = Number(parts[2] ?? 0);
    if (hours > 23 || minutes > 59 || seconds > 59) return null;
    return {
      fromDayStartMs: ((hours * 60 + minutes) * 60 + seconds) * 1000,
      precisionDurationMs: parts.length > 2 ? 1000 : 60_000,
    };
  };
  const toPlainTimeString = (plainDateTimeMs: number, withSeconds = true) =>
    new Date(plainDateTimeMs).toISOString().slice(11, withSeconds ? 19 : 16);
  /**
   * The word behind a time of day, behind a space that does not break; once at the end of a span. Not at the ruler,
   * which is a scale, and never in the time of day field. The same as `CLOCK_WORD_ON_SCREEN` (`clock-word.shared.ts`): the
   * script embedded in the HTML file can refer to nothing outside of it.
   */
  const CLOCK_WORD = "\u00a0Uhr";
  const DAY_MS = 86_400_000;
  /** “14.09.”: the day of a moment, where a session runs past midnight. */
  const formatDay = (plainDateTimeMs: number) => {
    const [, month, day] = new Date(plainDateTimeMs).toISOString().slice(0, 10).split("-");
    return `${day}.${month}.`;
  };
  const toPlainTimeStringAt = (seconds: number, withSeconds = true) =>
    toPlainTimeString(getPlainDateTimeMsAt(seconds), withSeconds);
  const formatVideoTime = (seconds: number) => {
    const wholeSeconds = Math.floor(seconds);
    return `${Math.floor(wholeSeconds / 3600)}:${padTwoDigits(Math.floor(wholeSeconds / 60) % 60)}:${padTwoDigits(wholeSeconds % 60)}`;
  };
  const formatTimeMark = (seconds: number) => {
    const tenths = Math.round(seconds * 10);
    const wholeSeconds = Math.floor(tenths / 10);
    return `#${padTwoDigits(Math.floor(wholeSeconds / 3600))}:${padTwoDigits(Math.floor(wholeSeconds / 60) % 60)}:${padTwoDigits(wholeSeconds % 60)}-${tenths % 10}#`;
  };
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const formatPercent = (seconds: number) => `${(seconds / DURATION_SECONDS) * 100}%`;
  const app = getElement("app");
  const video = host ? host.video : getElement<HTMLVideoElement>("video-element");
  const transcriptList = getElement("transcript");
  const scroller = getElement("scroll");

  // ───── State ─────
  const state = {
    // Current position in seconds of video time.
    time: 0,
    isPlaying: false,
    rate: 1,
    // “Text läuft mit” (text follows): the session transcript scrolls to the current line.
    isFollowing: true,
    // Index of the current line in `entries`, −1 = none.
    currentIndex: -1,
    // What is searched for: as typed, and as `toSearchableText` folds it.
    searchText: "",
    query: "",
    hits: [] as { transcriptEntry: Entry; match: Range }[],
    hitIndex: -1,
    // Device tracks switched to solo and mute (index in `lanes`).
    solo: new Set<number>(),
    mute: new Set<number>(),
    // Audio tracks: only the mix · video known from earlier, access still to be confirmed · individual tracks granted.
    trackControl: (host ? "free" : "mix") as "mix" | "known" | "free",
    // Until then (performance.now) scrolling counts as triggered by the script and does not end following.
    scriptScrollUntil: 0,
    userMuted: false,
    volume: 1,
    // The montage video is not next to the HTML file or cannot be loaded.
    missing: false,
    // Visible section of the timeline (s) and its dimensions in px: width of the labels, width of the lane.
    viewFrom: 0,
    viewTo: DURATION_SECONDS,
    labelWidth: 0,
    trackWidth: 0,
    // Video file chosen by hand and, where the browser can, its file handle (for remembering access).
    picked: null as File | null,
    pickedHandle: null as FileSystemFileHandle | null,
    knownHandle: null as FileSystemFileHandle | null,
  };
  const RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];

  // ───── Lines (already in the page as HTML) ─────
  interface Entry {
    lineElement: HTMLElement;
    time: number;
    kind: string;
    /**
     * The searchable parts of the line's text, each with its text as written: one, or for a diary entry with context
     * buttons two (its own text before the buttons, its margin notes after them). None for an episode head.
     */
    bodies: { node: HTMLElement; text: string }[];
  }
  const entries: Entry[] = [...transcriptList.children].map((node) => {
    const lineElement = node as HTMLElement;
    const bodyNodes = lineElement.classList.contains("kind-episode")
      ? []
      : [...lineElement.querySelectorAll<HTMLElement>(".line-content > .body")];
    return {
      lineElement,
      time: Number(lineElement.dataset.m) / 1000,
      kind: (/\bkind-(\w+)/.exec(lineElement.className) ?? ["", ""])[1]!,
      bodies: bodyNodes.map((bodyNode) => ({ node: bodyNode, text: bodyNode.textContent ?? "" })),
    };
  });
  const hiddenKinds = new Set<string>();
  // The starts of recordings and the cards share one toggle (“Aufnahmebeginn, Zwischenzeiten”).
  const GROUP_OF: Record<string, string> = { start: "tech", card: "tech" };
  const isVisible = (entry: Entry) => !hiddenKinds.has(GROUP_OF[entry.kind] ?? entry.kind);
  entries.forEach((entry, entryIndex) =>
    entry.lineElement.addEventListener("click", (event) => {
      const selection = getSelection();
      if (
        (selection && !selection.isCollapsed) ||
        (event.target as HTMLElement).closest(".image, .context-ref, .edit, .link-button")
      )
        return;
      seek(entry.time, { shouldFollow: true, lineIndex: entryIndex });
    }),
  );

  /**
   * A text as the search compares it: without case, accents and quotation marks, “ß” as “ss” (as the searches of the
   * app do), the space that does not break before “Uhr” as the one people type. Unlike the app's search, which looks
   * for the words one by one and leaves out the punctuation around them, the search here takes what is typed as one
   * phrase. One letter can become two or none, so `starts` and `ends` say for each character where its letter is in the
   * text.
   */
  interface SearchableText {
    folded: string;
    starts: number[];
    ends: number[];
  }
  const searchableTexts = new Map<string, SearchableText>();
  function toSearchableText(text: string): SearchableText {
    const known = searchableTexts.get(text);
    if (known) return known;
    const searchableText: SearchableText = { folded: "", starts: [], ends: [] };
    // A letter with the accents that follow it as characters of their own (names from a Mac are written so).
    for (const { 0: letter, index } of text.matchAll(/\P{M}\p{M}*|\p{M}+/gu)) {
      const foldedLetter = letter
        // Splits a letter from its accents, so that the next line can drop them.
        .normalize("NFD")
        // Drops accents, every kind of quotation mark and soft hyphens.
        .replace(/\p{M}|["'`´„“”‟«»‚‘’‛‹›\u00ad]/gu, "")
        // Turns every kind of dash into a plain hyphen.
        .replace(/\p{Pd}/gu, "-")
        .toLowerCase()
        // Treats “ß” like “ss”; lowercasing has already turned “ẞ” into “ß”.
        .replace(/ß/g, "ss")
        // Turns a non-breaking space into an ordinary one.
        .replace(/\u00a0/g, " ");
      searchableText.folded += foldedLetter;
      for (let unitIndex = 0; unitIndex < foldedLetter.length; unitIndex++) {
        searchableText.starts.push(index);
        searchableText.ends.push(index + letter.length);
      }
    }
    searchableTexts.set(text, searchableText);
    return searchableText;
  }
  /**
   * Where the search text occurs in `text`, the text of `node`, as ranges that `highlight` colors.
   *
   * **Do not wrap the matches in `<mark>` elements, and never replace text nodes of a line once it is there.** That
   * crashed the whole window (December 2026, Electron 45.3.2, exit code 5), and only sometimes:
   *
   * - Lines out of sight are not laid out (`content-visibility: auto` in `style.ts`). If their text nodes are
   *   replaced meanwhile, the laid-out text Chromium still keeps for them refers to nodes that are gone.
   * - If a program reads the page through the accessibility interface, Chromium describes every piece of text with its
   *   neighbours on the line, meets such a gap, and a check of its own ends the process:
   *   `AXBlockFlowData::ComputeNeighbourOnLine`, `ax_block_flow_iterator.cc:184`.
   * - Such a program need not be a screen reader. On the Mac where it was found, a grammar checker and a dictation
   *   program were running, and no VoiceOver.
   *
   * To see it: replace the text nodes in such lines while they scroll fast, with the app started with
   * `--force-renderer-accessibility=complete`. Changing the `data` of a text node did no harm, nor did replacing text
   * where `content-visibility` was not used. Switching off Chromium's feature `AccessibilityBlockFlowIterator` is said
   * to only move the crash (https://github.com/github/app/issues/3200), and switching off accessibility would lock out
   * people who need it. `viewer-actions.test.ts` checks that a search leaves the nodes alone,
   * `preview-resilience.e2e.ts` searches in the running app with accessibility on.
   */
  function findMatches(node: HTMLElement, text: string): Range[] {
    const textNode = node.firstChild;
    if (!state.query || !textNode) return [];
    const { folded, starts, ends } = toSearchableText(text);
    const matches: Range[] = [];
    let from = 0;
    let searchFrom = 0;
    for (;;) {
      const index = folded.indexOf(state.query, searchFrom);
      if (index < 0) return matches;
      searchFrom = index + state.query.length;
      // The second “s” of an “ß” that is marked already is no hit of its own.
      if (starts[index]! < from) continue;
      from = ends[searchFrom - 1]!;
      const match = document.createRange();
      match.setStart(textNode, starts[index]!);
      match.setEnd(textNode, from);
      matches.push(match);
    }
  }
  /** Colors `matches` as `::highlight(name)` says. A browser without it still finds and counts, only uncolored. */
  function highlight(name: "search-match" | "current-search-match", matches: Range[]) {
    if (!("highlights" in CSS)) return;
    const highlighted = new Highlight(...matches);
    // The current match is also one of the other matches and is drawn on top of it.
    highlighted.priority = name === "current-search-match" ? 1 : 0;
    CSS.highlights.set(name, highlighted);
  }

  // Show and hide line kinds
  const GROUPS: [string, string, string][] = [
    ["line", "Mitschrift", "var(--ink-2)"],
    ["diary", "Tagebuch", "var(--session-transcript-diary-color)"],
    ["photo", "Fotos", "var(--session-transcript-photo-color)"],
    ["tech", "Aufnahmebeginn, Zwischenzeiten", "var(--session-transcript-start-color)"],
  ];
  for (const [group, label, color] of GROUPS) {
    const count = entries.filter((entry) => (GROUP_OF[entry.kind] ?? entry.kind) === group).length;
    if (!count) continue;
    const chip = createElement("label", "kind");
    const box = createElement("input") as HTMLInputElement;
    box.type = "checkbox";
    box.checked = true;
    box.dataset.n = String(count);
    box.dataset.k = group;
    chip.style.setProperty("--chip-color", color);
    chip.append(box, createElement("i"), label, createElement("span", "tabular-digits", count));
    box.addEventListener("change", () => {
      if (box.checked) hiddenKinds.delete(group);
      else hiddenKinds.add(group);
      transcriptList.classList.toggle(`no-${group}`, !box.checked);
      showFilterState();
      search();
    });
    getElement("chips").append(chip);
  }
  function showFilterState() {
    const uncheckedBoxes = [...getElement("chips").querySelectorAll<HTMLInputElement>("input:not(:checked)")];
    const hiddenCount = uncheckedBoxes.reduce(
      (hiddenSum, uncheckedBox) => hiddenSum + Number(uncheckedBox.dataset.n),
      0,
    );
    getElement("hidden-count").hidden = getElement("filtered").hidden = !uncheckedBoxes.length;
    getElement("hidden-count").textContent = `−${hiddenCount}`;
    getElement("filtered-text").textContent =
      hiddenCount === 1 ? "Eine Zeile ist ausgeblendet." : `${hiddenCount} Zeilen sind ausgeblendet.`;
  }
  getElement("show-all").addEventListener("click", () => {
    getElement("chips")
      .querySelectorAll<HTMLInputElement>("input")
      .forEach((box) => {
        box.checked = true;
        transcriptList.classList.remove(`no-${box.dataset.k}`);
      });
    hiddenKinds.clear();
    showFilterState();
    search();
  });

  // ───── Context ─────
  const contextButton = document.getElementById("context-button");
  const contextItems = [...document.querySelectorAll<HTMLElement>(".context-item")].map((item) => {
    const body = item.querySelector<HTMLElement>(".body");
    return { li: item, body, text: body?.textContent ?? "" };
  });
  function toggleContext(shouldOpen?: boolean) {
    if (!contextButton) return;
    const isOpen = shouldOpen ?? app.dataset.context !== "open";
    app.dataset.context = isOpen ? "open" : "closed";
    contextButton.setAttribute("aria-expanded", String(isOpen));
    if (isOpen) getElement("context-close").focus({ preventScroll: true });
    else contextButton.focus({ preventScroll: true });
    requestAnimationFrame(layoutTimeline);
  }
  function openContext(id: string) {
    toggleContext(true);
    const item = document.getElementById(id);
    if (!item) return;
    item.scrollIntoView({ block: "start", behavior: reducedMotion.matches ? "auto" : "smooth" });
    // The item a reference jumped to stays marked until another one is chosen.
    for (const contextItem of contextItems) contextItem.li.removeAttribute("aria-current");
    item.setAttribute("aria-current", "true");
  }
  contextButton?.addEventListener("click", () => toggleContext());
  getElement("context-close").addEventListener("click", () => toggleContext(false));
  document.querySelectorAll<HTMLElement>(".context-details button[data-m]").forEach((button) =>
    button.addEventListener("click", () => {
      seek(Number(button.dataset.m) / 1000, { shouldFollow: true });
      if (innerWidth <= 860) toggleContext(false);
    }),
  );
  document.querySelectorAll<HTMLElement>(".context-ref[data-ctx]").forEach((button) =>
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      openContext(button.dataset.ctx!);
    }),
  );

  // ───── Images large ─────
  document.querySelectorAll<HTMLButtonElement>("button.image").forEach((button) =>
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      const image = button.querySelector("img");
      if (!image) return;
      const caption = image.alt;
      getElement("lightbox-heading").textContent = caption.split(" · ")[0] ?? caption;
      const big = image.cloneNode() as HTMLImageElement;
      big.removeAttribute("loading");
      big.removeAttribute("width");
      big.removeAttribute("height");
      // Only in the app: the picture is still being drawn. The app fills in the copy here together with the one at the
      // line; until then the look shows the sentence instead of the empty picture.
      const pendingNote = document.createElement("p");
      pendingNote.className = "picture-pending";
      pendingNote.textContent = "Das Bild wird noch geladen …";
      // Screen readers have read that sentence and would not learn that the picture has taken its place.
      const lightboxStatus = getElement("lightbox-status");
      lightboxStatus.textContent = "";
      if (!big.hasAttribute("src"))
        big.addEventListener("load", () => {
          if (big.isConnected) lightboxStatus.textContent = "Das Bild ist geladen.";
        });
      getElement("lightbox-image").replaceChildren(big, pendingNote);
      getElement("lightbox-caption").textContent = caption;
      // What was marked on the page before must not reach into the dialog (Safari).
      getSelection()?.removeAllRanges();
      getElement<HTMLDialogElement>("lightbox").showModal();
    }),
  );
  document.querySelectorAll("dialog").forEach((dialog) => {
    const isBesideDialog = (event: MouseEvent) => {
      const box = dialog.getBoundingClientRect();
      const isInside =
        event.clientX >= box.left &&
        event.clientX <= box.right &&
        event.clientY >= box.top &&
        event.clientY <= box.bottom;
      return event.target === dialog && !isInside;
    };
    // A click beside the dialog closes it, but only one that also began there: whoever marks text and lets go of the
    // mouse beside the dialog has not clicked there. The browser reports that as a click on the dialog itself.
    let didPressBeginBeside = false;
    dialog.addEventListener("pointerdown", (event) => (didPressBeginBeside = isBesideDialog(event)));
    dialog.addEventListener("click", (event) => {
      const isClickBeside = didPressBeginBeside && isBesideDialog(event);
      if (isClickBeside || (event.target as HTMLElement).closest("[data-close]")) dialog.close();
    });
  });
  // The app has no dialog of its own for the keys: it shows its sheet “Alle Tasten” (all keys).
  const showKeyboardShortcuts = () => {
    const dialog = document.getElementById("keyboard-shortcuts") as HTMLDialogElement | null;
    if (!dialog) return false;
    dialog.showModal();
    return true;
  };
  getElement("keyboard-shortcuts-button").addEventListener("click", showKeyboardShortcuts);

  // ───── Timeline ─────
  const timeline = getElement("timeline");
  const episodeTrack = getElement("episodes");
  for (const segment of viewerData.segments) {
    const isEpisode = segment.k === "e";
    const segmentElement = createElement(
      isEpisode ? "button" : "div",
      `segment ${isEpisode ? "episode" : "gap"}`,
      isEpisode && segment.n ? `E${segment.n}` : "",
    );
    segmentElement.style.left = formatPercent(segment.m0 / 1000);
    segmentElement.style.width = `calc(${formatPercent((segment.m1 - segment.m0) / 1000)} - 2px)`;
    if (isEpisode) {
      (segmentElement as HTMLButtonElement).type = "button";
      segmentElement.title = `${segment.n ? `Episode ${segment.n}` : "Aufnahmen"}: ${toPlainTimeString(segment.c0)}–${toPlainTimeString(segment.c1)}${CLOCK_WORD}`;
      segmentElement.addEventListener("click", (event) => {
        event.stopPropagation();
        seek(segment.m0 / 1000, { shouldFollow: true });
      });
      segmentElement.dataset.m0 = String(segment.m0);
      segmentElement.dataset.m1 = String(segment.m1);
    } else
      segmentElement.title = `Zwischenzeit ${toPlainTimeString(segment.c0)}–${toPlainTimeString(segment.c1)}${CLOCK_WORD}`;
    episodeTrack.append(segmentElement);
  }
  // The time a diary entry refers to, as a bar that fades out towards its start; below the marks.
  for (const diaryEntryReferredRange of viewerData.diaryEntryReferredRanges ?? []) {
    const diaryEntryReferredRangeBar = createElement("i", "diary-entry-referred-range");
    diaryEntryReferredRangeBar.style.left = formatPercent(diaryEntryReferredRange.m0 / 1000);
    diaryEntryReferredRangeBar.style.width = formatPercent(
      (diaryEntryReferredRange.m1 - diaryEntryReferredRange.m0) / 1000,
    );
    // The entry's own times: the edges of the bar may fall on a card, where the time of day does not advance.
    diaryEntryReferredRangeBar.title = `Tagebucheintrag bezieht sich auf ${toPlainTimeString(diaryEntryReferredRange.c0, false)}–${toPlainTimeString(diaryEntryReferredRange.c1, false)}${CLOCK_WORD}`;
    getElement("marks").append(diaryEntryReferredRangeBar);
  }
  for (const entry of entries) {
    if (entry.kind !== "photo" && entry.kind !== "diary") continue;
    const tickMark = createElement("i", `tick ${entry.kind}`);
    tickMark.style.left = formatPercent(entry.time);
    tickMark.title = `${entry.lineElement.querySelector(".line-title")?.textContent?.replace(/:\s*$/, "") ?? ""} · ${toPlainTimeStringAt(entry.time, false)}${CLOCK_WORD}`;
    getElement("marks").append(tickMark);
  }
  const AUDIO_ICON_PATH = "M8 2.5a2 2 0 0 1 2 2v3.5a2 2 0 0 1-4 0V4.5a2 2 0 0 1 2-2ZM4 8a4 4 0 0 0 8 0M8 12v2.5";
  const VIDEO_ICON_PATH =
    "M3 5.5h7.5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1ZM11.5 8.2 15 6v6l-3.5-2.2";
  const waves: {
    path: Element;
    peaks: Uint8Array;
    secondsPerPeak: number;
    startSeconds: number;
    durationSeconds: number;
  }[] = [];
  // Device track the pointer came to last (index in `lanes`), −1 = none: the keys S and M apply to it. Once the focus
  // moves into a track, that one counts, until the pointer comes to a track again.
  let hoveredLaneIndex = -1;
  const lanes = viewerData.lanes.map((lane, laneIndex) => {
    const row = createElement("div", `timeline-row lane kind-${lane.sourceKind}`);
    row.dataset.lane = String(laneIndex);
    row.addEventListener("pointerenter", () => (hoveredLaneIndex = laneIndex));
    row.addEventListener("focusin", () => (hoveredLaneIndex = -1));
    row.addEventListener("pointerleave", () => {
      if (hoveredLaneIndex === laneIndex) hoveredLaneIndex = -1;
    });
    const labelCell = createElement("div", "timeline-label");
    labelCell.insertAdjacentHTML(
      "beforeend",
      `<span class="kind-badge"><svg class="svg-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="${lane.sourceKind === "video" ? VIDEO_ICON_PATH : AUDIO_ICON_PATH}"/></svg></span>`,
    );
    const name = createElement("span", "name", lane.title);
    name.title = lane.title + (lane.ref ? " (Referenzuhr)" : "");
    labelCell.append(name);
    if (lane.ref) labelCell.append(createElement("span", "reference-clock-mark", "Referenzuhr"));
    let soloButton: HTMLElement | null = null;
    let muteButton: HTMLElement | null = null;
    // Solo and mute button only if the device has its own audio track in the video (track 0 is the mix).
    if (lane.audio > 0) {
      soloButton = createElement("button", "track-button solo", "S");
      muteButton = createElement("button", "track-button mute", "M");
      for (const button of [soloButton, muteButton]) {
        (button as HTMLButtonElement).type = "button";
        button.setAttribute("aria-pressed", "false");
      }
      soloButton.setAttribute("aria-label", `Solo: nur ${lane.title} hören`);
      soloButton.title = "Solo: nur diese Spur hören (Taste S)";
      soloButton.dataset.tooltipParts = '["Solo: nur diese Spur hören ", ["S"]]';
      soloButton.dataset.viewerAction = "soloTrack";
      muteButton.setAttribute("aria-label", `Stumm: ${lane.title} nicht hören`);
      muteButton.title = "Stumm: diese Spur nicht hören (Taste M)";
      muteButton.dataset.tooltipParts = '["Stumm: diese Spur nicht hören ", ["M"]]';
      muteButton.dataset.viewerAction = "muteTrack";
      soloButton.addEventListener("click", () => {
        toggleSet(state.solo, laneIndex);
        applyMix();
        announceMissingVideo();
      });
      muteButton.addEventListener("click", () => {
        toggleSet(state.mute, laneIndex);
        applyMix();
        announceMissingVideo();
      });
      labelCell.append(soloButton, muteButton);
    }
    const track = createElement("div", "timeline-track");
    const zoomLayer = createElement("div", "zoom-inner");
    for (const clip of lane.clips) {
      const clipElement = createElement("div", "clip");
      clipElement.style.left = formatPercent(clip.m0 / 1000);
      clipElement.style.width = formatPercent((clip.m1 - clip.m0) / 1000);
      clipElement.title = `${clip.label} · ${clip.file} · ${toPlainTimeStringAt(clip.m0 / 1000)}–${toPlainTimeStringAt(clip.m1 / 1000 - 0.001)}${CLOCK_WORD}`;
      if (clip.w && clip.ws) {
        // Envelope of the recording; only the visible section is drawn (drawWaves).
        const binary = atob(clip.w);
        const data = new Uint8Array(binary.length);
        for (let byteIndex = 0; byteIndex < binary.length; byteIndex++) data[byteIndex] = binary.charCodeAt(byteIndex);
        const startSeconds = clip.m0 / 1000;
        const durationSeconds = Math.max(0.001, (clip.m1 - clip.m0) / 1000);
        clipElement.insertAdjacentHTML(
          "beforeend",
          '<svg preserveAspectRatio="none" aria-hidden="true"><path fill="none" stroke="currentColor" vector-effect="non-scaling-stroke" style="stroke-width:1.5px"/></svg>',
        );
        const svg = clipElement.firstElementChild!;
        svg.setAttribute("viewBox", `0 0 ${durationSeconds} 100`);
        waves.push({
          path: svg.firstElementChild!,
          peaks: data,
          secondsPerPeak: clip.ws / 1000,
          startSeconds,
          durationSeconds,
        });
      }
      clipElement.append(createElement("span", "", clip.label));
      zoomLayer.append(clipElement);
    }
    track.append(zoomLayer);
    row.append(labelCell, track);
    getElement("lanes").append(row);
    return { lane, row, soloButton, muteButton };
  });
  if (!viewerData.lanes.length) getElement("lanes-header").hidden = true;
  const toggleSet = (set: Set<number>, value: number) => (set.has(value) ? set.delete(value) : set.add(value));
  const isAudible = (laneIndex: number) =>
    !state.mute.has(laneIndex) && (!state.solo.size || state.solo.has(laneIndex));
  const controllable = lanes.filter((laneRow) => laneRow.lane.audio > 0);
  // Device tracks exist only if the video has them (from two devices with audio).
  getElement("track-control-button").hidden = controllable.length < 2;
  // In the app “Zu hören: …” is shown in the legend; with a single audio track there is nothing to say.
  if (host) getElement("mix-state").parentElement!.hidden = controllable.length < 2;

  const seekSlider = getElement<HTMLInputElement>("seek");
  seekSlider.max = String(Math.floor(DURATION_SECONDS));
  seekSlider.addEventListener("input", () => seek(Number(seekSlider.value)));

  // Zoom: visible section `viewFrom`…`viewTo` (s). The lanes only shift their content (`.zoom-inner`).
  const MIN_VIEW_LENGTH = Math.min(DURATION_SECONDS, 20);
  function setView(fromSeconds: number, toSeconds: number) {
    const viewLength = Math.min(DURATION_SECONDS, Math.max(MIN_VIEW_LENGTH, toSeconds - fromSeconds));
    let start = fromSeconds;
    if (start + viewLength > DURATION_SECONDS) start = DURATION_SECONDS - viewLength;
    if (start < 0) start = 0;
    state.viewFrom = start;
    state.viewTo = start + viewLength;
    timeline.style.setProperty("--zoom-offset", `${(-start / viewLength) * 100}%`);
    timeline.style.setProperty("--zoom-width", `${(DURATION_SECONDS / viewLength) * 100}%`);
    const zoom = DURATION_SECONDS / viewLength;
    timeline.dataset.zoom = zoom < 1.01 ? "1" : "n";
    getElement("zoom-level").textContent = ` · ${zoom < 10 ? zoom.toFixed(1).replace(".", ",") : Math.round(zoom)}×`;
    // The episodes' labels stay visible even if their start sticks out of the section on the left.
    episodeTrack.querySelectorAll<HTMLElement>(".segment.episode").forEach((episodeElement) => {
      const cut = ((state.viewFrom - Number(episodeElement.dataset.m0) / 1000) / viewLength) * state.trackWidth;
      episodeElement.style.paddingLeft = cut > 0 ? `${cut + 11}px` : "";
    });
    drawGrid();
    queueWaves();
    placeHead();
  }
  function zoomAt(factor: number, at: number) {
    const viewLength = state.viewTo - state.viewFrom;
    const next = Math.min(DURATION_SECONDS, Math.max(MIN_VIEW_LENGTH, viewLength * factor));
    const pointerFraction = (at - state.viewFrom) / viewLength;
    setView(at - pointerFraction * next, at - pointerFraction * next + next);
  }
  /** Waveforms: one bar per BAR_PX, only in the visible section (and a bit beyond). */
  const BAR_PX = 1.6;
  function drawWaves() {
    if (!state.trackWidth) return;
    const viewLength = state.viewTo - state.viewFrom;
    for (const wave of waves) {
      // Bar width in seconds: bound to a fixed grid so nothing flickers when shifting.
      const bar = Math.max(wave.secondsPerPeak, (viewLength / state.trackWidth) * BAR_PX);
      const firstBar = Math.max(0, Math.floor((state.viewFrom - viewLength * 0.5 - wave.startSeconds) / bar));
      const endBar = Math.min(
        Math.ceil(wave.durationSeconds / bar),
        Math.ceil((state.viewTo + viewLength * 0.5 - wave.startSeconds) / bar),
      );
      let path = "";
      for (let barIndex = firstBar; barIndex < endBar; barIndex++) {
        const fromIndex = Math.floor((barIndex * bar) / wave.secondsPerPeak);
        const toIndex = Math.min(
          wave.peaks.length,
          Math.max(fromIndex + 1, Math.floor(((barIndex + 1) * bar) / wave.secondsPerPeak)),
        );
        let peak = 0;
        for (let waveIndex = fromIndex; waveIndex < toIndex; waveIndex++)
          if (wave.peaks[waveIndex]! > peak) peak = wave.peaks[waveIndex]!;
        const halfHeight = (0.05 + (peak / 255) * 0.95) * 46;
        path += `M${((barIndex + 0.5) * bar).toFixed(3)} ${(50 - halfHeight).toFixed(1)}V${(50 + halfHeight).toFixed(1)}`;
      }
      wave.path.setAttribute("d", path);
      // Zoomed in far, the bars get wider so no comb appears.
      (wave.path as SVGElement).style.strokeWidth =
        `${Math.max(1.5, (bar / viewLength) * state.trackWidth - 0.6).toFixed(2)}px`;
    }
  }
  let waveFrame = 0;
  const queueWaves = () => {
    if (waveFrame) return;
    waveFrame = requestAnimationFrame(() => {
      waveFrame = 0;
      drawWaves();
    });
  };
  const STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 14400];
  function drawGrid() {
    const grid = getElement("grid");
    grid.textContent = "";
    if (!state.trackWidth) return;
    const viewLength = state.viewTo - state.viewFrom;
    const step =
      STEPS.find((stepSeconds) => (stepSeconds / viewLength) * state.trackWidth >= 78) ?? STEPS[STEPS.length - 1]!;
    // In real time round by time of day (full quarter hours), otherwise by video time.
    const offset = viewerData.realtime ? (getPlainDateTimeMsAt(0) / 1000) % step : 0;
    for (let time = Math.ceil((state.viewFrom + offset) / step) * step - offset; time <= state.viewTo; time += step) {
      const tickX = ((time - state.viewFrom) / viewLength) * state.trackWidth;
      if (tickX < 30 || tickX > state.trackWidth - 20) continue;
      const line = createElement("i");
      line.style.left = `${tickX}px`;
      const plainDateTimeMs = getPlainDateTimeMsAt(time);
      // Midnight names the day that begins, and stands out: it is not one more time of day. Without a date nobody knows
      // the day yet.
      const isMidnight = viewerData.realtime && viewerData.date !== "" && plainDateTimeMs % DAY_MS === 0;
      const plainTimeText = isMidnight ? formatDay(plainDateTimeMs) : toPlainTimeString(plainDateTimeMs, step < 60);
      const labelText = viewerData.realtime ? plainTimeText : formatVideoTime(time);
      const labelElement = createElement("span", "tabular-digits", labelText);
      labelElement.style.left = `${tickX}px`;
      line.classList.toggle("midnight", isMidnight);
      labelElement.classList.toggle("midnight", isMidnight);
      grid.append(line, labelElement);
    }
  }
  /** Measures the timeline again (after resizing, full screen, expanding and collapsing) and redraws. */
  function layoutTimeline() {
    const timelineRect = timeline.getBoundingClientRect();
    const trackRect = episodeTrack.parentElement!.parentElement!.getBoundingClientRect();
    state.labelWidth = trackRect.left - timelineRect.left;
    state.trackWidth = trackRect.width;
    timeline.style.setProperty("--label-width", `${state.labelWidth}px`);
    timeline.style.setProperty("--track-width", `${state.trackWidth}px`);
    getElement("stage").style.setProperty("--label-width", `${state.labelWidth}px`);
    drawGrid();
    queueWaves();
    placeHead();
  }
  function placeHead() {
    const viewLength = state.viewTo - state.viewFrom;
    const playheadX = ((state.time - state.viewFrom) / viewLength) * state.trackWidth;
    const playhead = getElement("playhead");
    playhead.style.visibility = playheadX < -1 || playheadX > state.trackWidth + 1 ? "hidden" : "visible";
    playhead.style.transform = `translateX(${playheadX}px)`;
  }
  /** When playing and jumping, the playhead stays in the section. */
  function keepInView() {
    const viewLength = state.viewTo - state.viewFrom;
    if (viewLength >= DURATION_SECONDS) return;
    if (state.time < state.viewFrom || state.time > state.viewTo - viewLength * 0.04)
      setView(state.time - viewLength * 0.1, state.time + viewLength * 0.9);
  }
  const getTimeAtPointer = (event: { clientX: number }) => {
    const rect = timeline.getBoundingClientRect();
    return clamp(
      state.viewFrom +
        ((event.clientX - rect.left - state.labelWidth) / (state.trackWidth || 1)) * (state.viewTo - state.viewFrom),
    );
  };
  let drag: "seek" | "pan" | null = null;
  let panFrom = { x: 0, viewFrom: 0, y: 0, stageScrollTop: 0 };
  const LEFT_BUTTON = 0;
  const MIDDLE_BUTTON = 1;
  /** The middle mouse button in the bit mask `PointerEvent.buttons`. */
  const MIDDLE_BUTTON_FLAG = 4;
  let isMiddleButtonPan = false;
  function startPan(event: PointerEvent) {
    drag = "pan";
    panFrom = {
      x: event.clientX,
      viewFrom: state.viewFrom,
      y: event.clientY,
      stageScrollTop: getElement("stage").scrollTop,
    };
    timeline.classList.add("panning");
  }
  timeline.addEventListener("pointerdown", (event) => {
    const target = event.target as HTMLElement;
    // The middle button shifts from everywhere, also from an episode and between the tracks, as on the time axis of
    // the app.
    if (event.button === MIDDLE_BUTTON) {
      event.preventDefault();
      timeline.setPointerCapture(event.pointerId);
      isMiddleButtonPan = true;
      startPan(event);
      return;
    }
    if (event.button !== LEFT_BUTTON || !target.closest(".timeline-track") || target.closest("button")) return;
    timeline.setPointerCapture(event.pointerId);
    if (target.closest("#ruler")) {
      startPan(event);
      return;
    }
    drag = "seek";
    seek(getTimeAtPointer(event));
  });
  // The middle button's `mousedown` would still start the browser's own scrolling with a round cursor.
  timeline.addEventListener("mousedown", (event) => {
    if (event.button === MIDDLE_BUTTON) event.preventDefault();
  });
  timeline.addEventListener("pointermove", (event) => {
    // Let go while another button was held: that reports a move, not a `pointerup`.
    if (isMiddleButtonPan && (event.buttons & MIDDLE_BUTTON_FLAG) === 0) endDrag();
    if (drag === "pan") {
      // Many device tracks: up and down, the stage scrolls along.
      if (isMiddleButtonPan) getElement("stage").scrollTop = panFrom.stageScrollTop - (event.clientY - panFrom.y);
      const viewLength = state.viewTo - state.viewFrom;
      const fromSeconds = panFrom.viewFrom - ((event.clientX - panFrom.x) / (state.trackWidth || 1)) * viewLength;
      setView(fromSeconds, fromSeconds + viewLength);
      return;
    }
    if (drag === "seek") seek(getTimeAtPointer(event));
    const tip = getElement("tooltip");
    if (!(event.target as HTMLElement).closest(".timeline-track") && !drag) {
      tip.style.display = "none";
      return;
    }
    const time = getTimeAtPointer(event);
    tip.style.display = "block";
    tip.style.left = `${state.labelWidth + ((time - state.viewFrom) / (state.viewTo - state.viewFrom)) * state.trackWidth}px`;
    tip.textContent = `${toPlainTimeStringAt(time)}${CLOCK_WORD} · Video ${formatVideoTime(time)}`;
  });
  function endDrag() {
    drag = null;
    isMiddleButtonPan = false;
    timeline.classList.remove("panning");
  }
  timeline.addEventListener("pointerup", endDrag);
  timeline.addEventListener("pointercancel", endDrag);
  timeline.addEventListener("lostpointercapture", endDrag);
  timeline.addEventListener("pointerleave", () => (getElement("tooltip").style.display = "none"));
  // Mouse wheel zooms (without Ctrl), Shift+wheel or sideways swiping shifts.
  timeline.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
      const dx = event.deltaX * unit;
      const dy = event.deltaY * unit;
      const viewLength = state.viewTo - state.viewFrom;
      if (event.shiftKey || Math.abs(dx) > Math.abs(dy)) {
        const panSeconds = ((event.shiftKey && !dx ? dy : dx) / (state.trackWidth || 1)) * viewLength;
        setView(state.viewFrom + panSeconds, state.viewTo + panSeconds);
        return;
      }
      zoomAt(Math.exp(dy * 0.0016), getTimeAtPointer(event));
    },
    { passive: false },
  );
  /** Where buttons and keys zoom in: the current position if it is seen, otherwise the middle. */
  const getZoomCenter = () =>
    state.time >= state.viewFrom && state.time <= state.viewTo ? state.time : (state.viewFrom + state.viewTo) / 2;
  getElement("zoom-in").addEventListener("click", () => zoomAt(0.5, getZoomCenter()));
  getElement("zoom-out").addEventListener("click", () => zoomAt(2, getZoomCenter()));
  getElement("zoom-all").addEventListener("click", () => setView(0, DURATION_SECONDS));
  addEventListener("resize", layoutTimeline);
  // Playhead, grid and waves compute in px with the measured width, the content of the lanes sits in %. If
  // the width of the lanes changes without a new window size (scroll bar, labels on the left, notice bars, granting
  // the individual tracks), it must be measured again, otherwise everything in px slips against the content.
  let layoutFrame = 0;
  new ResizeObserver(() => {
    if (layoutFrame) return;
    layoutFrame = requestAnimationFrame(() => {
      layoutFrame = 0;
      layoutTimeline();
    });
  }).observe(episodeTrack.parentElement!.parentElement!);

  // ───── Video ─────
  function setMissing(on: boolean) {
    state.missing = on;
    app.dataset.video = on ? "missing" : "ok";
    if (on) setPlayingUI(false);
  }
  video.addEventListener("error", () => setMissing(true));
  video.querySelector("source")?.addEventListener("error", () => setMissing(true));
  function takeVideoMetadata() {
    setMissing(false);
    const duration = video.duration;
    const warn = getElement("warn");
    if (Number.isFinite(duration) && Math.abs(duration - DURATION_SECONDS) > 2) {
      getElement("warn-text").textContent =
        `Das Video ist ${formatVideoTime(duration)} lang, erwartet sind ${formatVideoTime(DURATION_SECONDS)}. Vielleicht gehört es zu einer anderen Ausgabe: Die Zeilen passen dann nicht zum Bild.`;
      warn.hidden = false;
    } else warn.hidden = true;
    if (Math.abs(video.currentTime - state.time) > 0.3) video.currentTime = state.time;
  }
  video.addEventListener("loadedmetadata", takeVideoMetadata);
  const PLAYBACK_ICONS = {
    play: '<path d="M4.5 2.5v11l9-5.5z"/>',
    pause: '<path d="M4 2.5h3v11H4zM9 2.5h3v11H9z"/>',
  };
  function setPlayingUI(on: boolean) {
    state.isPlaying = on;
    getElement("video").dataset.playing = String(on);
    const playButton = getElement("play");
    playButton.setAttribute("aria-label", on ? "Anhalten" : "Abspielen");
    if (!host) {
      // The app gives its own tooltip. The parts first: an open tooltip is rewritten as soon as the title changes.
      playButton.dataset.tooltipParts = on ? '["Anhalten ", ["Leertaste"]]' : '["Abspielen ", ["Leertaste"]]';
      playButton.title = on ? "Anhalten (Leertaste)" : "Abspielen (Leertaste)";
    }
    getElement("play-icon").innerHTML = PLAYBACK_ICONS[on ? "pause" : "play"];
  }
  // Playing always goes through the <video>; `state.isPlaying` and the audio playback follow its events below.
  function setPlaying(on: boolean) {
    if (state.missing) return;
    if (on) {
      if (state.time >= DURATION_SECONDS - 0.05) seek(0);
      void video.play().catch(() => setPlayingUI(false));
      engine?.audioContext.resume().catch(() => {});
    } else video.pause();
  }
  video.addEventListener("play", () => {
    setPlayingUI(true);
    requestAnimationFrame(tick);
  });
  video.addEventListener("pause", () => {
    setPlayingUI(false);
    stopEngine();
    // Where it came to a stop: in a covered window no frame has shown the position meanwhile.
    state.time = clamp(video.currentTime);
    updateForPosition();
  });
  video.addEventListener("ended", () => setPlayingUI(false));
  video.addEventListener("playing", () => restartEngine());
  video.addEventListener("waiting", () => stopEngine());
  video.addEventListener("seeking", () => stopEngine());
  video.addEventListener("seeked", () => {
    // After a jump the own playback is silent for a moment; many jumps in a row are no fault (`checkIsAudible`).
    if (engine) engine.silentCheckCount = 0;
    if (!video.paused) restartEngine();
  });
  video.addEventListener("ratechange", () => applyMix());
  video.addEventListener("timeupdate", () => {
    if (!state.isPlaying) {
      state.time = video.currentTime;
      updateForPosition();
    }
  });
  function tick() {
    if (!state.isPlaying) return;
    state.time = clamp(video.currentTime);
    updateForPosition();
    keepInView();
    requestAnimationFrame(tick);
  }
  /** How far (s) a position to restore may be before its current line: shots begin on whole frames, lines do not. */
  const FRAME_ROUNDING_SECONDS = 0.05;
  /** A view was restored: its place in the text holds, also when the fonts arrive after it. */
  let isViewRestored = false;
  /**
   * Restores a view seen before (the preview in the app after changing rooms). Nothing is animated, because one was
   * already there; until the text is in place, it stays invisible.
   */
  function restore(viewerViewState: ViewerViewState) {
    const { positionSeconds, isFollowing, topLine, currentSessionTranscriptEntryIndex } = viewerViewState;
    const { searchText, visibleTimelineRange } = viewerViewState;
    isViewRestored = true;
    state.isFollowing = false;
    if (visibleTimelineRange) setView(visibleTimelineRange.fromSeconds, visibleTimelineRange.toSeconds);
    if (searchText !== state.searchText) {
      queryInput.value = searchText;
      search();
      setSearchOpen(!!searchText);
    }
    chosenLineIndex = currentSessionTranscriptEntryIndex ?? -1;
    const secondsUntilChosenLine = (entries[chosenLineIndex]?.time ?? positionSeconds) - positionSeconds;
    const isJustBeforeChosenLine = secondsUntilChosenLine > 0 && secondsUntilChosenLine <= FRAME_ROUNDING_SECONDS;
    state.time = clamp(isJustBeforeChosenLine ? positionSeconds + secondsUntilChosenLine : positionSeconds);
    seekVideo();
    keepInView();
    // Determine the current line; it does not scroll there yet.
    updateForPosition();
    state.isFollowing = isFollowing;
    getElement("sheet").dataset.follows = String(isFollowing);
    getElement("follow").setAttribute("aria-checked", String(isFollowing));
    const anchor = topLine
      ? entries.find((entry) => entry.time >= topLine.positionSeconds - 0.0005 && isVisible(entry))?.lineElement
      : undefined;
    const current = state.currentIndex >= 0 ? entries[state.currentIndex]!.lineElement : undefined;
    const item = anchor ?? (isFollowing ? current : undefined);
    if (!item) return updateBackButton();
    scroller.style.visibility = "hidden";
    scrollLineTo(item, anchor && topLine ? topLine.offsetFromTopPx : getFollowOffset(), (wasSuperseded) => {
      // If the text was following and the current line is still outside the calm area, go there, also without
      // animation. Not when something else has scrolled the text since: then that place holds.
      if (isFollowing && current && anchor && !wasSuperseded) {
        const top = getOffsetInScroller(current);
        if (
          top <= Math.max(scroller.clientHeight * 0.12, 70) ||
          top + current.offsetHeight >= scroller.clientHeight * 0.7
        )
          return scrollLineTo(current, getFollowOffset(), () => {
            scroller.style.visibility = "";
            updateBackButton();
          });
      }
      scroller.style.visibility = "";
      updateBackButton();
    });
  }
  /** How far apart (s) two lines may begin and still count as beginning together. */
  const SAME_TIME_SECONDS = 0.005;
  // Line someone chose (index in `entries`), −1 = none. Several lines can begin at the same time; the position alone
  // would always mean the last of them, and « could never get past it.
  let chosenLineIndex = -1;
  /** How far apart overlapping seeks are kept: too little to see or hear. */
  const OVERLAPPING_SEEK_SHIFT_SECONDS = 0.0001;
  /** After this many overlapping seeks the shifts start over, so the video is off by less than a millisecond. */
  const OVERLAPPING_SEEK_SHIFT_COUNT = 10;
  let overlappingSeekCount = 0;
  /**
   * Puts the video at `state.time`. Chromium can lose a seek back to the point it is still on its way to, and the
   * picture then stays as it was: seeks that overlap are kept a fraction of a millisecond apart.
   */
  function seekVideo() {
    if (state.missing || video.readyState === 0) return;
    if (video.seeking) overlappingSeekCount = (overlappingSeekCount + 1) % OVERLAPPING_SEEK_SHIFT_COUNT;
    const shiftSeconds = video.seeking ? overlappingSeekCount * OVERLAPPING_SEEK_SHIFT_SECONDS : 0;
    video.currentTime = state.time + shiftSeconds;
  }
  /** Jumps to position `seconds`. */
  function seek(seconds: number, { shouldFollow = false, lineIndex = -1 }: SeekOptions = {}) {
    state.time = clamp(seconds);
    chosenLineIndex = lineIndex;
    seekVideo();
    keepInView();
    // First determine the current line, then follow: otherwise the text scrolls to the previous line.
    updateForPosition();
    if (shouldFollow) setFollow(true, true);
  }
  /** Until the page stands for the first time: what then scrolls is decided at “Start” below. */
  let isOpening = true;
  /** Update everything that depends on the current position: clock, playhead, episode, current line. */
  function updateForPosition() {
    // While someone types a time of day, the running one does not overwrite it.
    if (plainTimeFieldState === "running" || plainTimeFieldState === "runningInFocus") showRunningPlainTime();
    getElement("current-video-time").textContent = formatVideoTime(state.time);
    seekSlider.value = String(Math.floor(state.time));
    seekSlider.setAttribute(
      "aria-valuetext",
      `${toPlainTimeStringAt(state.time)}${CLOCK_WORD}, Video ${formatVideoTime(state.time)}`,
    );
    placeHead();
    const montageMs = toMontageMs(state.time);
    episodeTrack.querySelectorAll<HTMLElement>(".segment.episode").forEach((episodeElement) => {
      const on = montageMs >= Number(episodeElement.dataset.m0) && montageMs < Number(episodeElement.dataset.m1);
      if (on) episodeElement.setAttribute("aria-current", "true");
      else episodeElement.removeAttribute("aria-current");
    });
    // Current line: the last visible line that has already begun (episode heads do not count).
    let low = 0;
    let high = entries.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (entries[mid]!.time <= state.time + SAME_TIME_SECONDS) low = mid + 1;
      else high = mid;
    }
    let current = low - 1;
    while (current >= 0 && (entries[current]!.kind === "episode" || !isVisible(entries[current]!))) current--;
    const chosenLine = entries[chosenLineIndex];
    if (
      chosenLine &&
      isVisible(chosenLine) &&
      chosenLineIndex < current &&
      entries[current]!.time - chosenLine.time <= SAME_TIME_SECONDS
    )
      current = chosenLineIndex;
    if (current !== state.currentIndex) {
      if (state.currentIndex >= 0) entries[state.currentIndex]?.lineElement.removeAttribute("aria-current");
      state.currentIndex = current;
      if (current >= 0) entries[current]!.lineElement.setAttribute("aria-current", "true");
      if (state.isFollowing && !isOpening) scrollToCurrent(false);
      noteAnchor();
    }
    updateBackButton();
  }
  const getOffsetInScroller = (item: HTMLElement) =>
    item.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
  /** Where the current line is kept while following: a good quarter below the top edge. */
  const getFollowOffset = () => Math.max(scroller.clientHeight * 0.28, 76);
  /** Counts the calls of `scrollLineTo`, so that one still adjusting notices that a later one took over. */
  let lastScrollLineRun = 0;
  /**
   * Put the line `item` immediately at `want` px below the top edge of the text. Lines outside the view have only
   * an estimated height (content-visibility, images load late); as soon as they are drawn, the target shifts.
   * Therefore it is adjusted without animation in the next frames until the line stays put.
   */
  function scrollLineTo(item: HTMLElement, want: number, done?: (wasSuperseded: boolean) => void) {
    scrollTarget = null;
    // A later call takes over: two of them adjusting towards different lines would move the text back and forth
    // frame by frame, and neither would see its line stay still.
    const scrollLineRun = ++lastScrollLineRun;
    // Lines out of view have only estimated heights (content-visibility); only once shown do they get their real one,
    // and the line moves. Therefore keep adjusting until it stays still for two frames (at most about 1 s).
    let rounds = 0;
    let calm = 0;
    const adjust = () => {
      if (scrollLineRun !== lastScrollLineRun) return done?.(true);
      const distance = getOffsetInScroller(item) - want;
      if (Math.abs(distance) >= 1) {
        state.scriptScrollUntil = performance.now() + 300;
        const scrollTopBefore = scroller.scrollTop;
        scroller.scrollTop += distance;
        // At the end of a text (or in one that fits as a whole) the line cannot get any nearer.
        calm = Math.abs(scroller.scrollTop - scrollTopBefore) < 1 ? calm + 1 : 0;
      } else calm++;
      if (calm < 2 && ++rounds < 60) requestAnimationFrame(adjust);
      else done?.(false);
    };
    adjust();
  }
  function scrollToCurrent(always: boolean) {
    const item = state.currentIndex >= 0 ? entries[state.currentIndex]!.lineElement : null;
    if (!item) return;
    const top = getOffsetInScroller(item);
    const height = scroller.clientHeight;
    // Only shift when the line leaves the calm area: that way the text does not move most of the time.
    if (!always && top > Math.max(height * 0.12, 70) && top + item.offsetHeight < height * 0.7) return;
    const want = getFollowOffset();
    // Do not animate long distances: across estimated heights a smooth scroll lands off target and would have to
    // jump at the end. Smooth only when the target is almost in view already.
    if (reducedMotion.matches || Math.abs(top - want) > height * 1.5) return scrollLineTo(item, want);
    const maxScrollTop = scroller.scrollHeight - height;
    const wantedScrollTop = Math.max(0, Math.min(scroller.scrollTop + top - want, maxScrollTop));
    // Already as near as the text allows: nothing would move, and no `scrollend` would ever release `scrollTarget`.
    if (Math.abs(wantedScrollTop - scroller.scrollTop) < 1) return;
    scrollSmoothlyTo(item, want);
  }
  /** The line smooth scrolling is on its way to, and how far (px) below the top edge of the text it should end up. */
  let scrollTarget: { lineElement: HTMLElement; want: number } | null = null;
  function scrollSmoothlyTo(item: HTMLElement, want: number) {
    if (reducedMotion.matches) return scrollLineTo(item, want);
    // One still adjusting towards another line would hold the text back.
    lastScrollLineRun++;
    scrollTarget = { lineElement: item, want };
    state.scriptScrollUntil = performance.now() + 900;
    scroller.scrollTo({ top: Math.max(0, scroller.scrollTop + getOffsetInScroller(item) - want), behavior: "smooth" });
    // Safari before 26.2 never says that scrolling ended; without it the text would no longer keep its place either.
    if (!("onscrollend" in scroller)) setTimeout(settleScrolling, 900);
  }
  // Lines outside the view have only an estimated height (content-visibility, images load late). If the
  // line is not where it should be after scrolling, adjust once without animation.
  function settleScrolling() {
    const target = scrollTarget;
    scrollTarget = null;
    if (target && Math.abs(getOffsetInScroller(target.lineElement) - target.want) >= 24)
      scrollLineTo(target.lineElement, target.want);
  }
  scroller.addEventListener("scrollend", settleScrolling);
  function setFollow(on: boolean, quiet?: boolean) {
    state.isFollowing = on;
    getElement("sheet").dataset.follows = String(on);
    getElement("follow").setAttribute("aria-checked", String(on));
    if (on) scrollToCurrent(!quiet);
    updateBackButton();
  }
  /** Button “back to the current position”: only without following and when the current line is out of view. */
  function updateBackButton() {
    const item = state.currentIndex >= 0 ? entries[state.currentIndex]!.lineElement : null;
    const button = getElement("back");
    if (!item) {
      button.classList.remove("show");
      return;
    }
    const top = getOffsetInScroller(item);
    const isOutOfView = top + item.offsetHeight < 30 || top > scroller.clientHeight - 10;
    button.classList.toggle("show", !state.isFollowing && isOutOfView);
    button.dataset.dir = top < 0 ? "up" : "down";
    getElement("back-text").textContent = `· ${toPlainTimeStringAt(state.time)}${CLOCK_WORD}`;
  }
  // Following ends only when someone scrolls themselves (wheel, finger, scroll bar, page keys).
  let userAt = -1e9;
  const noteUserScroll = () => {
    userAt = performance.now();
    state.scriptScrollUntil = 0;
    // Whoever scrolls takes over from `scrollLineTo`, which would otherwise pull the text back for up to a second.
    lastScrollLineRun++;
    scrollTarget = null;
  };
  for (const eventName of ["wheel", "touchstart", "touchmove"])
    scroller.addEventListener(eventName, noteUserScroll, { passive: true });
  // Scroll bar: the click hits the scroll area itself. A click on a line is not scrolling.
  scroller.addEventListener("pointerdown", (event) => event.target === scroller && noteUserScroll(), { passive: true });
  scroller.addEventListener("keydown", (event) => {
    if (["PageUp", "PageDown", "Home", "End"].includes(event.key)) noteUserScroll();
  });
  scroller.addEventListener(
    "scroll",
    () => {
      const now = performance.now();
      if (state.isFollowing && now > state.scriptScrollUntil && now - userAt < 1500) setFollow(false);
      else updateBackButton();
      noteAnchor();
    },
    { passive: true },
  );
  // Own scroll anchor: if the height of the text changes (a line is drawn for the first time and replaces its
  // estimated height, an image loads, the window changes size), the topmost visible line stays where it was; while the
  // text follows, the current line does, as otherwise what grows above it would push it out of view.
  // The browser's anchor does not work reliably here, because the lines outside the view are skipped.
  let anchor: { li: HTMLElement; dy: number } | null = null;
  let noting = false;
  function noteAnchor() {
    if (noting) return;
    noting = true;
    requestAnimationFrame(() => {
      noting = false;
      const scrollerTop = scroller.getBoundingClientRect().top;
      const currentEntry = state.isFollowing ? entries[state.currentIndex] : undefined;
      const currentTop = currentEntry ? getOffsetInScroller(currentEntry.lineElement) : -1;
      const anchorEntry =
        currentTop >= 0 && currentTop < scroller.clientHeight
          ? currentEntry
          : entries.find(
              (entry) =>
                entry.lineElement.offsetParent !== null &&
                entry.lineElement.getBoundingClientRect().bottom > scrollerTop,
            );
      anchor = anchorEntry ? { li: anchorEntry.lineElement, dy: getOffsetInScroller(anchorEntry.lineElement) } : null;
    });
  }
  new ResizeObserver(() => {
    // During smooth scrolling `scrollend` catches up; an intervention here would cancel the scrolling.
    if (!anchor || scrollTarget || noting) return;
    const scrollOffset = getOffsetInScroller(anchor.li) - anchor.dy;
    if (Math.abs(scrollOffset) < 1) return;
    state.scriptScrollUntil = Math.max(state.scriptScrollUntil, performance.now() + 100);
    scroller.scrollTop += scrollOffset;
  }).observe(transcriptList);
  getElement("back").addEventListener("click", () => setFollow(true));
  getElement("follow").addEventListener("click", () => setFollow(!state.isFollowing));
  getElement("play").addEventListener("click", () => setPlaying(!state.isPlaying));
  // On the video, a click plays or pauses, and a double click toggles full screen without affecting the playback. The
  // app does the same in its room “Transkription”; `useVideoClickHandlers.ts` explains why a click waits for a second
  // press.
  const SECOND_PRESS_WAIT_DURATION_MS = 200;
  let shownPlaybackActionSign: HTMLElement | null = null;
  function hidePlaybackActionSign() {
    shownPlaybackActionSign?.remove();
    shownPlaybackActionSign = null;
  }
  /**
   * Shows briefly, in the middle of the video, whether a click plays or pauses it (in the app: `PlaybackActionSign`). Each
   * click gets a new element, so its animation starts from the beginning.
   */
  function showPlaybackActionSign(playbackAction: keyof typeof PLAYBACK_ICONS) {
    hidePlaybackActionSign();
    shownPlaybackActionSign = createElement("span", "playback-action-sign");
    shownPlaybackActionSign.setAttribute("aria-hidden", "true");
    shownPlaybackActionSign.dataset.playbackAction = playbackAction;
    shownPlaybackActionSign.innerHTML = `<svg viewBox="0 0 16 16">${PLAYBACK_ICONS[playbackAction]}</svg>`;
    shownPlaybackActionSign.addEventListener("animationend", hidePlaybackActionSign);
    getElement("video").append(shownPlaybackActionSign);
  }
  let waitingVideoClickTimer = 0;
  let hasFirstVideoClickToggled = false;
  // `detail` keeps counting rapid clicks, so every even count is the second one of a double click.
  const isSecondClick = ({ detail: clickCount }: MouseEvent) => clickCount > 0 && clickCount % 2 === 0;
  const isOnMissingVideo = (event: MouseEvent) => !!(event.target as HTMLElement).closest(".video-missing");
  getElement("video").addEventListener("mousedown", (event) => {
    if (!isSecondClick(event)) return;
    clearTimeout(waitingVideoClickTimer);
    hidePlaybackActionSign();
  });
  getElement("video").addEventListener("click", (event) => {
    if (isOnMissingVideo(event)) return;
    if (isSecondClick(event)) {
      if (hasFirstVideoClickToggled) setPlaying(!state.isPlaying);
      hasFirstVideoClickToggled = false;
      return;
    }
    clearTimeout(waitingVideoClickTimer);
    hasFirstVideoClickToggled = false;
    const isToPlay = !state.isPlaying;
    showPlaybackActionSign(isToPlay ? "play" : "pause");
    waitingVideoClickTimer = setTimeout(() => {
      if (state.isPlaying === isToPlay) return;
      hasFirstVideoClickToggled = true;
      setPlaying(isToPlay);
    }, SECOND_PRESS_WAIT_DURATION_MS) as unknown as number;
  });
  getElement("video").addEventListener("dblclick", (event) => {
    if (!isOnMissingVideo(event)) toggleFullscreen();
  });
  /** To the line before (−1) or after (1) the current one; episode heads and hidden lines do not count. */
  function stepLine(direction: number) {
    let lineIndex = state.currentIndex;
    do lineIndex += direction;
    while (entries[lineIndex] && (entries[lineIndex]!.kind === "episode" || !isVisible(entries[lineIndex]!)));
    if (!entries[lineIndex]) return false;
    seek(entries[lineIndex]!.time, { shouldFollow: true, lineIndex });
    return true;
  }
  getElement("previous-line").addEventListener("click", () => stepLine(-1));
  getElement("next-line").addEventListener("click", () => stepLine(1));

  // Time of day field: typing a time and Enter jumps there.
  const plainTimeInput = getElement<HTMLInputElement>("current-plain-time");
  /**
   * What the field shows. “running”: the running time, without the focus. “held”: someone is in the field, the text
   * does not change. “typed”: a time was typed and not gone to yet. “runningInFocus”: the running time again although
   * the field has the focus (`togglePlaybackFromPlainTime`).
   *
   * Not told by `document.activeElement`: that stays the field while another window is in front, and the time would
   * stop.
   */
  let plainTimeFieldState: "running" | "held" | "typed" | "runningInFocus" = "running";
  function setPlainTimeError(text: string) {
    getElement("current-plain-time-error").textContent = text;
    if (text) {
      plainTimeInput.setAttribute("aria-invalid", "true");
      plainTimeInput.setAttribute("aria-describedby", "current-plain-time-error");
      showToast(text);
    } else {
      plainTimeInput.removeAttribute("aria-invalid");
      plainTimeInput.removeAttribute("aria-describedby");
    }
  }
  /**
   * The session time a typed time of day means (`PlainDateTimeMs`): on every day the session touches there can be one,
   * and the first from the current position on counts, otherwise the first of all. A time in a skipped gap is used only
   * if no other day shows this time. A minute typed without seconds means everything within it: if the session, or an
   * episode after a skipped gap, begins some seconds into it, that beginning is meant.
   */
  function findTypedPlainDateTimeMs(typedPlainTime: { fromDayStartMs: number; precisionDurationMs: number }) {
    const { fromDayStartMs, precisionDurationMs } = typedPlainTime;
    const segments = viewerData.segments;
    const startPlainDateTimeMs = segments[0]!.c0;
    const endPlainDateTimeMs = segments[segments.length - 1]!.c1;
    const candidates: number[] = [];
    for (let day = Math.floor(startPlainDateTimeMs / DAY_MS); day <= Math.floor(endPlainDateTimeMs / DAY_MS); day++) {
      const plainDateTimeMs = day * DAY_MS + fromDayStartMs;
      if (plainDateTimeMs + precisionDurationMs > startPlainDateTimeMs && plainDateTimeMs <= endPlainDateTimeMs)
        candidates.push(plainDateTimeMs);
    }
    const shownCandidates = candidates.flatMap((candidate) => {
      const shownSegment = segments.find(
        ({ k: kind, c0, c1 }) => kind !== "c" && candidate + precisionDurationMs > c0 && candidate <= c1,
      );
      return shownSegment ? [Math.max(shownSegment.c0, candidate)] : [];
    });
    const reachable = shownCandidates.length ? shownCandidates : candidates;
    // As exactly as typed: the time the field shows means this moment, not the same time on the next day.
    const now = Math.floor(getPlainDateTimeMsAt(state.time) / precisionDurationMs) * precisionDurationMs;
    return reachable.find((candidate) => candidate >= now) ?? reachable[0];
  }
  /**
   * Whether a time of day outside the session is nearer to its start than to its end. Past midnight both are possible:
   * for a session from 22:00 to 02:00, 21:00 is before it and 03:00 after it.
   */
  function isNearerToStart(fromDayStartMs: number, startPlainDateTimeMs: number, endPlainDateTimeMs: number) {
    const getPlainDateTimeMsOnDateOf = (plainDateTimeMs: number) =>
      Math.floor(plainDateTimeMs / DAY_MS) * DAY_MS + fromDayStartMs;
    const beforeStartDurationMs = startPlainDateTimeMs - getPlainDateTimeMsOnDateOf(startPlainDateTimeMs);
    const afterEndDurationMs = getPlainDateTimeMsOnDateOf(endPlainDateTimeMs) - endPlainDateTimeMs;
    if (beforeStartDurationMs < 0) return false;
    return afterEndDurationMs < 0 || beforeStartDurationMs <= afterEndDurationMs;
  }
  /** The field as a clock. It can have the focus: its text stays selected then, so the next digit replaces it. */
  function showRunningPlainTime() {
    const plainTimeString = toPlainTimeStringAt(state.time);
    if (plainTimeInput.value === plainTimeString) return;
    plainTimeInput.value = plainTimeString;
    if (plainTimeFieldState === "runningInFocus") plainTimeInput.select();
  }
  /** Goes to the typed time of day. Returns whether it is one; if not, the field says so. */
  function goToTypedPlainTime(): boolean {
    const typedPlainTime = parsePlainTime(plainTimeInput.value);
    if (!typedPlainTime) {
      setPlainTimeError("Das ist keine Uhrzeit. Tippe etwa 1305.");
      return false;
    }
    setPlainTimeError("");
    plainTimeFieldState = "held";
    const first = viewerData.segments[0];
    const last = viewerData.segments[viewerData.segments.length - 1];
    if (!first || !last) return true;
    const targetPlainDateTimeMs = findTypedPlainDateTimeMs(typedPlainTime);
    if (targetPlainDateTimeMs === undefined) {
      seek(isNearerToStart(typedPlainTime.fromDayStartMs, first.c0, last.c1) ? 0 : DURATION_SECONDS, {
        shouldFollow: true,
      });
      showToast(`Der Einsatz läuft von ${viewerData.sessionStartText} bis ${viewerData.sessionEndText}${CLOCK_WORD}.`);
    } else {
      // The message about the time typed before does not fit any more.
      hideToast();
      const targetSeconds = getSecondsAtPlainDateTimeMs(targetPlainDateTimeMs);
      // A line may begin within the typed second (a photo named after its second is in the middle of it): the line that
      // shows this time is meant, not the one before it.
      const lineInThatSecond = entries.find((entry) => entry.time >= targetSeconds && entry.time < targetSeconds + 1);
      seek(lineInThatSecond?.time ?? targetSeconds, { shouldFollow: true });
      const reachedPlainDateTimeMs = getPlainDateTimeMsAt(state.time);
      if (reachedPlainDateTimeMs - targetPlainDateTimeMs >= 1000)
        showToast(
          `${toPlainTimeString(targetPlainDateTimeMs, false)}${CLOCK_WORD} liegt in einer Zwischenzeit. Weiter bei ${toPlainTimeString(reachedPlainDateTimeMs, false)}${CLOCK_WORD}.`,
        );
    }
    plainTimeInput.value = toPlainTimeStringAt(state.time);
    selectWholePlainTime();
    return true;
  }
  /**
   * Space in the field plays and pauses, as everywhere else; no time of day contains one. A time typed but not yet
   * confirmed is gone to first and played from there, also while something is playing.
   */
  function togglePlaybackFromPlainTime() {
    if (plainTimeFieldState !== "typed") setPlaying(!state.isPlaying);
    else if (goToTypedPlainTime()) setPlaying(true);
    else return;
    // From here on the field shows the running time, until someone goes on typing in it.
    plainTimeFieldState = "runningInFocus";
    selectWholePlainTime();
  }
  /** Someone works in the field: the running time leaves its text alone. */
  function holdPlainTime() {
    if (plainTimeFieldState !== "typed") plainTimeFieldState = "held";
  }
  /**
   * The whole time is selected, so the next digit replaces it. The next click into the field keeps it so: a caret in
   * the full field (eight characters are all it takes) would leave typing without any effect, and Enter would go to
   * the time that was already there. Only a second click places the caret.
   */
  let isWholePlainTimeSelected = false;
  function selectWholePlainTime() {
    isWholePlainTimeSelected = true;
    plainTimeInput.select();
  }
  plainTimeInput.addEventListener("focus", () => {
    holdPlainTime();
    selectWholePlainTime();
  });
  plainTimeInput.addEventListener("click", () => {
    if (!isWholePlainTimeSelected) return;
    isWholePlainTimeSelected = false;
    const keepSelected = () => {
      const isCaret = plainTimeInput.selectionStart === plainTimeInput.selectionEnd;
      if (isCaret && plainTimeFieldState !== "typed") plainTimeInput.select();
    };
    keepSelected();
    // WebKit takes the selection away only after the click (WebKit bug 22691).
    setTimeout(keepSelected);
  });
  plainTimeInput.addEventListener("pointerdown", holdPlainTime);
  plainTimeInput.addEventListener("input", () => {
    plainTimeFieldState = "typed";
    isWholePlainTimeSelected = false;
    setPlainTimeError("");
  });
  plainTimeInput.addEventListener("blur", () => {
    plainTimeFieldState = "running";
    setPlainTimeError("");
    plainTimeInput.value = toPlainTimeStringAt(state.time);
  });
  plainTimeInput.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    if (event.key === " " && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      if (!event.repeat) togglePlaybackFromPlainTime();
      return;
    }
    // Moving the caret or deleting: the text must not change under it.
    if (!["Shift", "Control", "Alt", "Meta", "Tab"].includes(event.key)) holdPlainTime();
    if (event.key === "Enter") {
      event.preventDefault();
      goToTypedPlainTime();
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      // Leaving the field puts the running time of day back (`blur`).
      getElement("play").focus();
    }
  });
  // Held rather than looked up again: the timer can run out after the page is gone.
  const toastElement = getElement("toast");
  let toastTimer = 0;
  /** How long a message of the viewer stays, in ms: long enough to look up from the field and read a sentence. */
  const TOAST_DURATION_MS = 6000;
  function showToast(text: string) {
    if (host?.showMessage && !document.fullscreenElement) return host.showMessage(text);
    toastElement.textContent = text;
    toastElement.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, TOAST_DURATION_MS) as unknown as number;
  }
  function hideToast() {
    clearTimeout(toastTimer);
    toastElement.classList.remove("show");
  }
  getElement("copy").addEventListener("click", async () => {
    // With a plain space before “Uhr”: the text goes into other documents, where one that does not break is not found
    // by a search for “10:41:07 Uhr”.
    const sessionName = [viewerData.title, viewerData.date].filter(Boolean).join(" ");
    const citation = `${sessionName} · ${toPlainTimeStringAt(state.time)} Uhr · ${formatTimeMark(state.time)} · ${viewerData.montageId}`;
    try {
      history.replaceState(null, "", `#t=${Math.floor(state.time)}`);
    } catch {
      // Some browsers do not allow this with file://; the position is then only in the copied text.
    }
    try {
      await navigator.clipboard.writeText(citation);
      showToast(`Stelle kopiert: ${citation}`);
    } catch {
      showToast(citation);
    }
  });
  function setRate(rate: number) {
    state.rate = rate;
    video.playbackRate = rate;
    // At least one decimal place: “Tempo 1,0×”, “Tempo 0,75×”.
    getElement("rate-value").textContent =
      `${(Number.isInteger(rate * 10) ? rate.toFixed(1) : String(rate)).replace(".", ",")}×`;
  }
  const stepRate = (direction: number) => {
    const rate = RATES[RATES.indexOf(state.rate) + direction];
    if (!rate) return false;
    setRate(rate);
    return true;
  };
  getElement("rate").addEventListener("click", () => setRate(RATES[(RATES.indexOf(state.rate) + 1) % RATES.length]!));
  /**
   * The gain for a position of the volume slider. Hearing judges in ratios: used as the gain itself, the upper half of
   * the slider would hardly be heard; squared, quiet recordings are gone in its lowest quarter already. In between,
   * each half of the way down takes away 8 dB.
   */
  const toListeningGain = (sliderVolume: number) => sliderVolume ** (4 / 3);
  function applyVolume() {
    // If the viewer plays the device tracks itself, the video stays muted, otherwise the mix would be heard twice.
    const soundSource = findSoundSource();
    video.muted = state.userMuted || soundSource === "ownPlayback" || soundSource === "nothing";
    video.volume = toListeningGain(state.volume);
    if (engine) engine.master.gain.value = state.userMuted ? 0 : toListeningGain(state.volume);
    getElement("mute").setAttribute("aria-pressed", String(state.userMuted));
  }
  const toggleMute = () => {
    state.userMuted = !state.userMuted;
    applyVolume();
    reportPlaybackSettings();
  };
  getElement("mute").addEventListener("click", toggleMute);
  /** Tells the style how far the volume slider is filled: Chromium offers no part of its own for that. */
  function showVolume() {
    const volumeSlider = getElement<HTMLInputElement>("volume");
    volumeSlider.style.setProperty("--volume", `${volumeSlider.value}%`);
  }
  getElement<HTMLInputElement>("volume").addEventListener("input", (event) => {
    showVolume();
    state.volume = Number((event.target as HTMLInputElement).value) / 100;
    applyVolume();
    reportPlaybackSettings();
  });
  getElement("tracks-button").addEventListener("click", () => {
    const isOpen = getElement("stage").dataset.tracks !== "open";
    getElement("stage").dataset.tracks = isOpen ? "open" : "closed";
    getElement("tracks-button").setAttribute("aria-expanded", String(isOpen));
    layoutTimeline();
  });

  // Full screen: image and control bar.
  const videoStage = getElement("video-stage");
  /** Turns a phone to landscape while the video fills its screen; a montage taller than wide stays as it is held. */
  async function turnToLandscape() {
    if (video.videoWidth <= video.videoHeight) return;
    const orientation = screen.orientation as { lock?: (orientation: string) => Promise<void> } | undefined;
    // Only browsers on phones and tablets can, and not all of them (iOS): everywhere else nothing happens. Leaving
    // full screen gives the orientation free again.
    await orientation?.lock?.("landscape");
  }
  function toggleFullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else if (videoStage.requestFullscreen) {
      void videoStage
        .requestFullscreen()
        .then(turnToLandscape)
        .catch(() => {});
    }
  }
  if (!document.fullscreenEnabled) getElement("fullscreen").hidden = true;
  getElement("fullscreen").addEventListener("click", toggleFullscreen);
  document.addEventListener("fullscreenchange", () => {
    getElement("fullscreen").setAttribute("aria-label", document.fullscreenElement ? "Vollbild verlassen" : "Vollbild");
    // In full screen only what is inside the video stage is drawn: a message has to be placed there to be read.
    (document.fullscreenElement ? videoStage : getElement("sheet")).append(getElement("toast"));
    requestAnimationFrame(layoutTimeline);
  });

  // Video missing: choose it yourself. The chosen file then also counts as granting the individual tracks.
  async function pickVideo(): Promise<{ file: File; handle: FileSystemFileHandle | null } | null> {
    const pickerWindow = window as unknown as {
      showOpenFilePicker?: (options: unknown) => Promise<FileSystemFileHandle[]>;
    };
    if (pickerWindow.showOpenFilePicker) {
      try {
        const [fileHandle] = await pickerWindow.showOpenFilePicker({
          id: "feldspur-viewer",
          types: [{ description: "Montagevideo", accept: { "video/mp4": [".mp4"] } }],
        });
        return fileHandle ? { file: await fileHandle.getFile(), handle: fileHandle } : null;
      } catch (error) {
        if ((error as Error).name === "AbortError") return null;
      }
    }
    return new Promise((resolve) => {
      const input = createElement("input") as HTMLInputElement;
      input.type = "file";
      input.accept = "video/mp4,.mp4";
      input.addEventListener("change", () => {
        const file = input.files?.[0];
        resolve(file ? { file, handle: null } : null);
      });
      input.addEventListener("cancel", () => resolve(null));
      input.click();
    });
  }
  getElement("pick-video").addEventListener("click", async (event) => {
    event.stopPropagation();
    const got = await pickVideo();
    if (!got) return;
    state.picked = got.file;
    state.pickedHandle = got.handle;
    video.src = URL.createObjectURL(got.file);
  });

  // ───── Audio tracks ─────
  // Default: the mix (track 1), as every player plays it. Only after access is granted does the viewer play
  // the device tracks itself: read the file (readMp4), decode packets with WebCodecs, output via Web Audio in sync
  // with the (then muted) video. Browsers on WebKit (Safari) can switch to another track of the video themselves
  // (`audioTracks`), but play only one at a time; there the file is needed only for several devices together.
  interface NativeTrack {
    enabled: boolean;
  }
  const getNativeTracks = () =>
    (video as unknown as { audioTracks?: { length: number; [trackIndex: number]: NativeTrack } }).audioTracks;
  /** The browser offers to switch the video's audio tracks itself, but does not do it (`switchBrowserTrack`). */
  let isBrowserSwitchingBroken = false;
  /**
   * Whether the browser switches the video's audio tracks itself. Checked again each time: WebKit fills the list step
   * by step, also after the video has reported its length.
   */
  function hasBrowserTracks() {
    const trackCount = getNativeTracks()?.length ?? 0;
    return !host && !isBrowserSwitchingBroken && trackCount > 1 && trackCount === viewerData.audio.length;
  }
  const canUseEngine = () =>
    typeof (window as unknown as { AudioDecoder?: unknown }).AudioDecoder === "function" &&
    typeof AudioContext === "function";

  /** Two seconds of a device track, ready to play. */
  interface DecodedBlock {
    buffer: AudioBuffer;
    /** Where it begins, in seconds of the video. */
    start: number;
  }
  /** Own audio playback of the device tracks from the granted video file. */
  interface Engine {
    file: File;
    mp4AudioInfo: Mp4AudioInfo;
    audioContext: AudioContext;
    master: GainNode;
    /** One gain node per audio track of the file (index like `mp4AudioInfo.audio`). */
    gains: GainNode[];
    /** Measures what the device tracks really give (`checkIsAudible`). */
    meter: AnalyserNode;
    /** Blocks requested so far, key “track:block”; `null`: the track has nothing there. */
    cache: Map<string, Promise<DecodedBlock | null>>;
    /** The same blocks as soon as they are decoded; one that failed never gets here. */
    decodedBlocks: Map<string, DecodedBlock | null>;
    /** Checks in a row (every 200 ms) that found nothing to hear where there should be something. */
    silentCheckCount: number;
    sources: Set<AudioBufferSourceNode>;
    scheduled: Set<string>;
    /**
     * The video time `videoSeconds` plays at the audio time `audioSeconds` (seconds of `audioContext`); null = stopped.
     */
    anchor: { audioSeconds: number; videoSeconds: number } | null;
    /** Counts up at every stop: blocks requested for an earlier run are discarded. */
    generation: number;
    timer: number;
  }
  let engine: Engine | null = null;
  // The audio is decoded and scheduled in blocks of this many seconds.
  const BLOCK = 2;

  /**
   * Where the sound comes from. `mix`: the video's first track, also when a choice of tracks cannot be played.
   * `app`: the app plays the originals (`ViewerHost.mix`). `nothing`: every device is muted. `ownPlayback`: decoded
   * from the granted file; only at normal speed, as it cannot go faster or slower. `browserTrack`: one device track,
   * switched to by the browser.
   */
  function findSoundSource(): "mix" | "app" | "nothing" | "ownPlayback" | "browserTrack" {
    if (state.trackControl !== "free" || (!state.solo.size && !state.mute.size)) return "mix";
    if (host) return "app";
    const wantedTracks = getWantedTracks();
    if (!wantedTracks.length) return "nothing";
    if (engine && state.rate === 1) return "ownPlayback";
    return hasBrowserTracks() && wantedTracks.length === 1 ? "browserTrack" : "mix";
  }
  /** Several devices together, but not all: the browser's own tracks cannot do that, only the granted file can. */
  const isVideoFileNeeded = () =>
    hasBrowserTracks() &&
    !engine &&
    state.trackControl === "free" &&
    getWantedTracks().length > 1 &&
    getWantedTracks().length < controllable.length;
  /**
   * Whether a choice of these devices can need the file (`isVideoFileNeeded`) and the browser could read it. With two
   * devices every choice is one of them or both, which the browser plays by itself.
   */
  const canVideoFileBeNeeded = () => hasBrowserTracks() && controllable.length > 2 && canUseEngine();
  function createEngine(file: File, mp4AudioInfo: Mp4AudioInfo): Engine {
    const audioContext = new AudioContext({ latencyHint: "playback" });
    const master = audioContext.createGain();
    master.connect(audioContext.destination);
    // Before the volume: a volume of zero is not a fault.
    const meter = audioContext.createAnalyser();
    meter.connect(master);
    const gains = mp4AudioInfo.audio.map(() => {
      const gain = audioContext.createGain();
      gain.connect(meter);
      return gain;
    });
    return {
      file,
      mp4AudioInfo,
      audioContext,
      master,
      meter,
      gains,
      cache: new Map(),
      decodedBlocks: new Map(),
      silentCheckCount: 0,
      sources: new Set(),
      scheduled: new Set(),
      anchor: null,
      generation: 0,
      timer: 0,
    };
  }
  const findLowerBound = (values: Float64Array, target: number) => {
    let low = 0;
    let high = values.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (values[mid]! < target) low = mid + 1;
      else high = mid;
    }
    return low;
  };
  /** Decodes one block; `null` if the track has no packets there. Throws if the browser cannot decode it. */
  async function decodeBlock(engine: Engine, track: Mp4AudioTrack, blockIndex: number): Promise<DecodedBlock | null> {
    const startSeconds = blockIndex * BLOCK;
    const fromIndex = findLowerBound(track.times, startSeconds);
    const toIndex = findLowerBound(track.times, startSeconds + BLOCK);
    if (toIndex <= fromIndex) return null;
    // Two packets before it to let the decoder settle; their output is discarded.
    const decodeFrom = Math.max(0, fromIndex - 2);
    let from = Infinity;
    let to = 0;
    for (let packetIndex = decodeFrom; packetIndex < toIndex; packetIndex++) {
      from = Math.min(from, track.offsets[packetIndex]!);
      to = Math.max(to, track.offsets[packetIndex]! + track.sizes[packetIndex]!);
    }
    const bytes = new Uint8Array(await engine.file.slice(from, to).arrayBuffer());
    // The time is noted at once: in WebKit (Safari) an `AudioData` says 0 after `close()`.
    const decoded: { audioData: AudioData; startSeconds: number }[] = [];
    let failed: unknown = null;
    const decoder = new AudioDecoder({
      output: (audioData) => decoded.push({ audioData, startSeconds: audioData.timestamp / 1e6 }),
      error: (err) => (failed = err),
    });
    decoder.configure({
      codec: track.codec,
      sampleRate: track.sampleRate,
      numberOfChannels: track.channels,
      ...(track.audioSpecificConfig ? { description: track.audioSpecificConfig } : {}),
    });
    for (let packetIndex = decodeFrom; packetIndex < toIndex; packetIndex++) {
      const offset = track.offsets[packetIndex]! - from;
      decoder.decode(
        new EncodedAudioChunk({
          type: "key",
          timestamp: Math.round(track.times[packetIndex]! * 1e6),
          duration: Math.round(track.durations[packetIndex]! * 1e6),
          data: bytes.subarray(offset, offset + track.sizes[packetIndex]!),
        }),
      );
    }
    await decoder.flush().catch((err) => (failed = err));
    if (decoder.state !== "closed") decoder.close();
    const chunks = decoded.filter((chunk) => chunk.startSeconds >= track.times[fromIndex]! - 0.0005);
    const firstChunk = chunks[0];
    if (failed || !firstChunk) {
      for (const { audioData } of decoded) audioData.close();
      throw failed ?? new Error("The decoder gave no audio");
    }
    const { numberOfChannels, sampleRate } = firstChunk.audioData;
    const frameCount = chunks.reduce((frameSum, { audioData }) => frameSum + audioData.numberOfFrames, 0);
    const buffer = engine.audioContext.createBuffer(numberOfChannels, frameCount, sampleRate);
    let frameOffset = 0;
    for (const { audioData } of chunks) {
      for (let channel = 0; channel < numberOfChannels; channel++) {
        const samples = new Float32Array(audioData.numberOfFrames);
        audioData.copyTo(samples, { planeIndex: channel, format: "f32-planar" });
        buffer.copyToChannel(samples, channel, frameOffset);
      }
      frameOffset += audioData.numberOfFrames;
    }
    for (const { audioData } of decoded) audioData.close();
    return { buffer, start: firstChunk.startSeconds };
  }
  function loadBlock(engine: Engine, trackIndex: number, blockIndex: number) {
    const key = `${trackIndex}:${blockIndex}`;
    let pending = engine.cache.get(key);
    if (!pending) {
      const decoding = decodeBlock(engine, engine.mp4AudioInfo.audio[trackIndex]!, blockIndex).then((decodedBlock) => {
        // A block dropped from the cache meanwhile would stay here for good.
        if (engine.cache.get(key) === decoding) engine.decodedBlocks.set(key, decodedBlock);
        return decodedBlock;
      });
      pending = decoding;
      engine.cache.set(key, pending);
      // At most about one minute of audio per track in memory.
      if (engine.cache.size > 30 * engine.mp4AudioInfo.audio.length) {
        const oldestKey = engine.cache.keys().next().value!;
        engine.cache.delete(oldestKey);
        engine.decodedBlocks.delete(oldestKey);
      }
    }
    return pending;
  }
  /** Whether a wanted track has sound around `videoSeconds`, or should have it but is not decoded. */
  function isSoundExpected(engine: Engine, videoSeconds: number) {
    const blockIndex = Math.floor(Math.max(0, videoSeconds) / BLOCK);
    return getWantedTracks().some((trackIndex) => {
      const decodedBlock = engine.decodedBlocks.get(`${trackIndex}:${blockIndex}`);
      if (!decodedBlock) return decodedBlock === undefined;
      const { buffer, start } = decodedBlock;
      const nowIndex = (videoSeconds - start) * buffer.sampleRate;
      const aroundNow = buffer
        .getChannelData(0)
        .subarray(Math.max(0, nowIndex - buffer.sampleRate / 10), Math.max(0, nowIndex + buffer.sampleRate / 10));
      return aroundNow.some((sample) => Math.abs(sample) > 0.001);
    });
  }
  /** After so many silent checks in a row (five seconds) the own playback counts as failed. */
  const MAX_SILENT_CHECK_COUNT = 25;
  /**
   * Compares what is to be heard with what comes out. A browser that decodes nothing, or plays nothing, must not leave
   * someone listening to silence and taking it for a quiet recording: then it is said, and the mix comes back.
   */
  function checkIsAudible(active: Engine, videoSeconds: number) {
    const samples = new Float32Array(active.meter.fftSize);
    active.meter.getFloatTimeDomainData(samples);
    if (samples.some((sample) => sample !== 0)) active.silentCheckCount = 0;
    else if (isSoundExpected(active, videoSeconds)) active.silentCheckCount++;
    if (active.silentCheckCount < MAX_SILENT_CHECK_COUNT) return true;
    active.silentCheckCount = 0;
    // The next try decodes from scratch.
    active.cache.clear();
    active.decodedBlocks.clear();
    hearAllTracks();
    showToast("Dieser Browser spielt die gewählten Tonspuren nicht ab. Zu hören ist wieder die Mischung.");
    return false;
  }
  /** Audio tracks that should be audible right now (indices in the video). */
  const getWantedTracks = () =>
    lanes
      .filter((laneRow, laneIndex) => laneRow.lane.audio > 0 && isAudible(laneIndex))
      .map((laneRow) => laneRow.lane.audio);
  /** Schedules the next seconds of audio (every 200 ms) and restarts when image and audio drift apart. */
  function scheduleAudio() {
    const active = engine;
    if (!active || !active.anchor) return;
    const now = active.audioContext.currentTime;
    const videoNow = active.anchor.videoSeconds + (now - active.anchor.audioSeconds);
    if (!checkIsAudible(active, videoNow)) return;
    if (Math.abs(video.currentTime - videoNow) > 0.12 && now > active.anchor.audioSeconds + 0.3) {
      restartEngine();
      return;
    }
    const gen = active.generation;
    const firstBlock = Math.floor(Math.max(0, videoNow) / BLOCK);
    const lastBlock = Math.floor((videoNow + 4) / BLOCK);
    for (const trackIndex of getWantedTracks())
      for (let blockIndex = firstBlock; blockIndex <= lastBlock; blockIndex++) {
        const key = `${trackIndex}:${blockIndex}`;
        if (active.scheduled.has(key)) continue;
        active.scheduled.add(key);
        const playBlock = (decoded: DecodedBlock | null) => {
          if (!decoded || active.generation !== gen || !active.anchor) return;
          const when = active.anchor.audioSeconds + (decoded.start - active.anchor.videoSeconds);
          const source = active.audioContext.createBufferSource();
          source.buffer = decoded.buffer;
          source.connect(active.gains[trackIndex]!);
          const soon = active.audioContext.currentTime + 0.02;
          if (when >= soon) source.start(when);
          else if (soon - when < decoded.buffer.duration) source.start(soon, soon - when);
          else return;
          active.sources.add(source);
          source.addEventListener("ended", () => active.sources.delete(source));
        };
        // A block that cannot be decoded stays silent; `checkIsAudible` notices if nothing comes at all.
        loadBlock(active, trackIndex, blockIndex).then(playBlock, () => {});
      }
  }
  function stopEngine() {
    const active = engine;
    if (!active) return;
    active.generation++;
    active.anchor = null;
    clearInterval(active.timer);
    for (const source of active.sources) {
      try {
        source.stop();
      } catch {
        // already ended
      }
    }
    active.sources.clear();
    active.scheduled.clear();
  }
  function restartEngine() {
    stopEngine();
    const active = engine;
    if (!active || findSoundSource() !== "ownPlayback" || video.paused) return;
    void active.audioContext.resume().catch(() => {});
    const lead = 0.15;
    active.anchor = { audioSeconds: active.audioContext.currentTime + lead, videoSeconds: video.currentTime + lead };
    scheduleAudio();
    active.timer = setInterval(scheduleAudio, 200) as unknown as number;
  }

  let browserTrackTimer = 0;
  /** Lets the browser play the video's audio track `wantedTrackIndex`, and only this one. */
  function switchBrowserTrack(wantedTrackIndex: number) {
    const browserTracks = getNativeTracks();
    if (!hasBrowserTracks() || !browserTracks) return;
    const isWantedTrackPlaying = () =>
      Array.from({ length: browserTracks.length }, (_, trackIndex) => browserTracks[trackIndex]!.enabled).every(
        (isEnabled, trackIndex) => isEnabled === (trackIndex === wantedTrackIndex),
      );
    clearTimeout(browserTrackTimer);
    if (isWantedTrackPlaying()) return;
    // The wanted one last: Safari knows only one chosen track, and switching off the chosen one chooses none.
    const enableOnly = (enabledTrackIndex: number) => {
      for (let trackIndex = 0; trackIndex < browserTracks.length; trackIndex++)
        if (trackIndex !== enabledTrackIndex) browserTracks[trackIndex]!.enabled = false;
      browserTracks[enabledTrackIndex]!.enabled = true;
    };
    enableOnly(wantedTrackIndex);
    // Did the browser take it? If not, the way over the granted file remains.
    browserTrackTimer = setTimeout(() => {
      if (isWantedTrackPlaying()) return;
      enableOnly(0);
      isBrowserSwitchingBroken = true;
      setTrackControl("mix");
      showToast(
        canUseEngine()
          ? "Dieser Browser schaltet die Tonspuren nicht selbst um. Gib dafür das Video frei."
          : "Dieser Browser schaltet die Tonspuren nicht um. Zu hören ist die Mischung.",
      );
    }, 1000) as unknown as number;
  }

  /** Applies solo and mute: buttons, labels, the browser's audio tracks or own playback. */
  function applyMix() {
    const solos = lanes.filter((_, laneIndex) => state.solo.has(laneIndex));
    const mutes = lanes.filter((_, laneIndex) => state.mute.has(laneIndex));
    const custom = state.trackControl === "free" && (solos.length > 0 || mutes.length > 0);
    lanes.forEach((item, laneIndex) => {
      item.soloButton?.setAttribute("aria-pressed", String(state.solo.has(laneIndex)));
      item.muteButton?.setAttribute("aria-pressed", String(state.mute.has(laneIndex)));
      item.row.dataset.audible = String(!custom || (item.lane.audio > 0 && isAudible(laneIndex)));
    });
    // Invisible and not gone: it keeps its room, otherwise the timeline would grow and the picture shrink with S and M.
    getElement("mix-reset").style.visibility = solos.length || mutes.length ? "" : "hidden";
    const formatNames = (laneList: typeof lanes) => laneList.map((laneRow) => laneRow.lane.title).join(", ");
    const soundSource = findSoundSource();
    getElement("mix-state").textContent = isVideoFileNeeded()
      ? canUseEngine()
        ? "Zu hören: Mischung, das Video ist nicht freigegeben"
        : "Zu hören: Mischung, dieser Browser spielt nur ein Gerät oder alle"
      : soundSource === "mix" && custom && state.rate !== 1
        ? `Bei ${String(state.rate).replace(".", ",")}× ist die Mischung zu hören`
        : solos.length
          ? `Nur ${formatNames(solos)}`
          : mutes.length
            ? `Stumm: ${formatNames(mutes)}`
            : state.trackControl === "free"
              ? "Zu hören: alle Geräte"
              : "Zu hören: Mischung";
    switchBrowserTrack(soundSource === "browserTrack" ? getWantedTracks()[0]! : 0);
    if (engine) {
      engine.silentCheckCount = 0;
      engine.gains.forEach(
        (gainNode, trackIndex) => (gainNode.gain.value = getWantedTracks().includes(trackIndex) ? 1 : 0),
      );
    }
    host?.mix(custom ? getWantedTracks() : null);
    applyVolume();
    restartEngine();
    reportPlaybackSettings();
  }
  function reportPlaybackSettings() {
    const getTitles = (laneIndices: Set<number>) =>
      lanes.filter((_, laneIndex) => laneIndices.has(laneIndex)).map((laneRow) => laneRow.lane.title);
    host?.onPlaybackSettingsChange?.({
      playbackRate: state.rate,
      volume: state.volume,
      isMuted: state.userMuted,
      soloTrackTitles: getTitles(state.solo),
      mutedTrackTitles: getTitles(state.mute),
    });
  }
  function restorePlaybackSettings(playbackSettings: ViewerPlaybackSettings) {
    state.userMuted = playbackSettings.isMuted;
    state.volume = playbackSettings.volume;
    getElement<HTMLInputElement>("volume").value = String(Math.round(playbackSettings.volume * 100));
    showVolume();
    lanes.forEach(({ lane }, laneIndex) => {
      if (lane.audio <= 0) return;
      if (playbackSettings.soloTrackTitles.includes(lane.title)) state.solo.add(laneIndex);
      if (playbackSettings.mutedTrackTitles.includes(lane.title)) state.mute.add(laneIndex);
    });
    if (RATES.includes(playbackSettings.playbackRate)) setRate(playbackSettings.playbackRate);
    applyMix();
  }
  /**
   * After a choice of tracks: says so if only the file can play that choice. No dialog: whoever gets here has gone on
   * without the video in the wizard.
   */
  function announceMissingVideo() {
    if (!isVideoFileNeeded()) return;
    showToast(
      canUseEngine()
        ? "Für diese Auswahl braucht Safari das Video: Gib es über „Einzelspuren“ frei. Zu hören ist die Mischung."
        : "Dieser Browser spielt nur ein Gerät oder alle zusammen. Zu hören ist die Mischung.",
    );
  }
  const hearAllTracks = () => {
    state.solo.clear();
    state.mute.clear();
    applyMix();
  };
  getElement("mix-reset").addEventListener("click", hearAllTracks);
  /**
   * Solo or mute from the keyboard. With `givenLaneIndex` (digit keys) only that track is heard; without it the key
   * applies to the device track that has the focus or is under the pointer, whichever came last.
   */
  function switchTrack(set: Set<number>, givenLaneIndex?: number) {
    const focusedRow = document.activeElement?.closest<HTMLElement>(".lane");
    const pointedLaneIndex = hoveredLaneIndex < 0 && focusedRow ? Number(focusedRow.dataset.lane) : hoveredLaneIndex;
    const laneIndex = givenLaneIndex ?? pointedLaneIndex;
    const laneRow = lanes[laneIndex];
    if (!laneRow || laneRow.lane.audio <= 0) return false;
    if (state.trackControl !== "free") {
      showToast("Einzelne Tonspuren gibt es nach der Freigabe: „Erweiterte Tonspurkontrolle“ unter dem Video.");
      return true;
    }
    if (givenLaneIndex === undefined) toggleSet(set, laneIndex);
    else {
      const isOnlyOne = set.has(laneIndex) && set.size === 1;
      set.clear();
      if (!isOnlyOne) set.add(laneIndex);
    }
    applyMix();
    announceMissingVideo();
    return true;
  }

  // The wizard “Erweiterte Tonspurkontrolle” (advanced audio track control)
  const trackControlDialog = getElement<HTMLDialogElement>("track-control");
  function setTrackControl(mode: "mix" | "known" | "free") {
    state.trackControl = mode;
    app.dataset.trackControl = mode;
    if (mode !== "free") {
      state.solo.clear();
      state.mute.clear();
    }
    getElement("track-control-button-label").textContent =
      mode === "free" ? "Einzelspuren" : "Erweiterte Tonspurkontrolle";
    getElement("track-control-button").title =
      mode === "free"
        ? "Jedes Gerät lässt sich einzeln hören. Klick zeigt die Kurzanleitung."
        : "Jedes Gerät einzeln hören, stumm oder solo schalten";
    applyMix();
    layoutTimeline();
  }
  function showTrackControlStep(stepNumber: number) {
    trackControlDialog.dataset.at = String(stepNumber);
    [...getElement("track-control-steps").children].forEach((item, index) => {
      item.classList.toggle("done", index + 1 < stepNumber);
      if (index + 1 === stepNumber) item.setAttribute("aria-current", "step");
      else item.removeAttribute("aria-current");
    });
    if (stepNumber !== 2) getElement("track-control-error").hidden = true;
  }
  function openTrackControlDialog(stepNumber: number) {
    showTrackControlStep(stepNumber);
    // Where the browser switches the tracks itself, granting is a step only if a choice can need it, and then from the
    // start; at the end it is named only if it took place.
    const isGrantShown =
      !hasBrowserTracks() || !!engine || stepNumber === 2 || (stepNumber === 1 && canVideoFileBeNeeded());
    getElement("track-control-steps").children[1]!.toggleAttribute("hidden", !isGrantShown);
    getElement("track-control-why").hidden = !isGrantShown;
    // Whether the browser really plays the track it switched to, the page cannot measure: the way over the file stays.
    getElement("track-control-grant").hidden = isGrantShown || !canUseEngine();
    getElement("track-control-limits").textContent = isGrantShown
      ? "Bei anderem Tempo als 1× ist wieder die Mischung zu hören."
      : canVideoFileBeNeeded()
        ? "Ohne das Video spielt Safari nur ein Gerät allein oder alle zusammen. Gib es frei, um mehrere, aber nicht alle zugleich zu hören, oder wenn ein Gerät falsch klingt."
        : controllable.length > 2
          ? "Dieser Browser spielt nur ein Gerät oder alle zusammen."
          : canUseEngine()
            ? "Klingt ein Gerät falsch oder gar nicht, gib das Video frei."
            : "";
    // Without the file such a browser plays one device or all: the guide must not promise a choice of several.
    const isLimitedWithoutVideo = !isGrantShown && controllable.length > 2;
    getElement("track-control-several-solo").hidden = isLimitedWithoutVideo;
    getElement("track-control-done-heading").textContent = isLimitedWithoutVideo
      ? "Du kannst jedes Gerät einzeln hören"
      : "Die Einzelspuren sind frei";
    for (const element of trackControlDialog.querySelectorAll<HTMLElement>("[data-for-browser]"))
      element.hidden = (element.dataset.forBrowser === "safari") !== canVideoFileBeNeeded();
    getElement("track-control-without-video").hidden = !canVideoFileBeNeeded();
    const supported = hasBrowserTracks() || canUseEngine();
    getElement("track-control-unsupported").hidden = supported;
    getElement("track-control-next").hidden = !supported;
    if (!trackControlDialog.open) trackControlDialog.showModal();
    // Not every browser knows focusVisible yet; without it, it shows the focus ring after a key press, which is fine.
    (
      trackControlDialog.querySelector<HTMLElement>(`.wizard-footer[data-step="${stepNumber}"] .fill`) ??
      getElement("track-control-pick-file")
    ).focus({
      focusVisible: false,
    } as FocusOptions);
  }
  function showTrackControlError(head: string, got: string) {
    getElement("track-control-error-heading").textContent = head;
    getElement("track-control-chosen-file").textContent = got;
    getElement("track-control-error").hidden = false;
  }
  getElement("track-control-found").textContent =
    `${viewerData.audio.length} Tonspuren gefunden: ${viewerData.audio.join(", ")}.`;

  // Remember access (only Chrome and Edge can store a file handle), in IndexedDB (nothing else is stored).
  function requestVideoStore<T>(
    mode: IDBTransactionMode,
    makeRequest: (store: IDBObjectStore) => IDBRequest,
  ): Promise<T | undefined> {
    return new Promise((resolve) => {
      try {
        const openRequest = indexedDB.open("feldspur-viewer", 1);
        openRequest.onupgradeneeded = () => openRequest.result.createObjectStore("videos");
        openRequest.onerror = () => resolve(undefined);
        openRequest.onsuccess = () => {
          try {
            const request = makeRequest(openRequest.result.transaction("videos", mode).objectStore("videos"));
            request.onsuccess = () => resolve(request.result as T);
            request.onerror = () => resolve(undefined);
          } catch {
            resolve(undefined);
          }
        };
      } catch {
        resolve(undefined);
      }
    });
  }

  /**
   * The montage ID (its two blocks for the video) a montage video names in its comment (`formatChapterFile`); null for
   * a montage video from before it did, undefined for a file that says nothing about it (re-encoded elsewhere).
   */
  function findMontageVideoId({ comment }: Mp4AudioInfo): string | null | undefined {
    const montageComment = /^Feldspur-Montage(?:, Montage-ID (FS-\w+-\w+))?/.exec(comment);
    return montageComment ? (montageComment[1] ?? null) : undefined;
  }

  /**
   * Whether this is the montage video the page belongs to. Length and number of audio tracks alone do not tell: another
   * session can have the same, and its sound would then play to this picture.
   */
  function isExpectedVideo(mp4AudioInfo: Mp4AudioInfo): boolean {
    const montageVideoId = findMontageVideoId(mp4AudioInfo);
    return (
      (montageVideoId === undefined || montageVideoId === videoKey) &&
      mp4AudioInfo.audio.length === viewerData.audio.length &&
      Math.abs(mp4AudioInfo.durationSeconds - DURATION_SECONDS) <= 2
    );
  }

  /** What the wizard says about a video, so that chosen and expected one can be compared. */
  const formatVideoFacts = (
    fileName: string,
    durationSeconds: number,
    audioTrackCount: number,
    montageVideoId: string | null | undefined,
  ) =>
    [
      fileName,
      formatVideoTime(durationSeconds),
      `${audioTrackCount} Tonspuren`,
      ...(montageVideoId ? [`Montage-ID ${montageVideoId}`] : []),
    ].join(" · ");
  getElement("track-control-expected-file").textContent = formatVideoFacts(
    viewerData.mediaFile,
    DURATION_SECONDS,
    viewerData.audio.length,
    videoKey,
  );

  /**
   * Access: checks whether `file` is the expected montage video (`isExpectedVideo`) and whether the browser can decode
   * the audio, and then grants the individual tracks. `quiet`: without messages in the wizard (when
   * recognizing it again after loading). `handle` is remembered for next time, if present.
   */
  async function grantTracks(file: File, handle: FileSystemFileHandle | null, quiet = false): Promise<boolean> {
    getElement("track-control-wait").hidden = quiet;
    getElement("track-control-error").hidden = true;
    let mp4AudioInfo: Mp4AudioInfo | null = null;
    try {
      mp4AudioInfo = await readMp4(
        async (offset, length) => new Uint8Array(await file.slice(offset, offset + length).arrayBuffer()),
        file.size,
      );
    } catch {
      mp4AudioInfo = null;
    }
    getElement("track-control-wait").hidden = true;
    if (!mp4AudioInfo || !isExpectedVideo(mp4AudioInfo)) {
      if (!quiet)
        showTrackControlError(
          "Das ist ein anderes Video.",
          mp4AudioInfo
            ? formatVideoFacts(
                file.name,
                mp4AudioInfo.durationSeconds,
                mp4AudioInfo.audio.length,
                findMontageVideoId(mp4AudioInfo),
              )
            : `${file.name} · kein MP4-Video`,
        );
      return false;
    }
    const track = mp4AudioInfo.audio[1] ?? mp4AudioInfo.audio[0]!;
    const support = await AudioDecoder.isConfigSupported({
      codec: track.codec,
      sampleRate: track.sampleRate,
      numberOfChannels: track.channels,
      ...(track.audioSpecificConfig ? { description: track.audioSpecificConfig } : {}),
    }).catch(() => ({ supported: false }));
    if (!support.supported) {
      if (!quiet) showTrackControlError("Dieser Browser kann den Ton nicht lesen.", `${file.name} · ${track.codec}`);
      return false;
    }
    if (engine) {
      stopEngine();
      void engine.audioContext.close().catch(() => {});
    }
    engine = createEngine(file, mp4AudioInfo);
    if (handle) await requestVideoStore("readwrite", (store) => store.put(handle, videoKey));
    setTrackControl("free");
    return true;
  }
  /** The file behind a remembered access; `null` when it is no longer there (moved, renamed or deleted since). */
  const getFileOfHandle = (handle: { getFile: () => Promise<File> }) => handle.getFile().catch(() => null);
  async function grantTracksAndShow(file: File, handle: FileSystemFileHandle | null) {
    if (await grantTracks(file, handle)) openTrackControlDialog(3);
  }
  getElement("track-control-button").addEventListener("click", () =>
    // Straight to granting only where the browser can read the file at all.
    openTrackControlDialog(isVideoFileNeeded() && canUseEngine() ? 2 : state.trackControl === "free" ? 3 : 1),
  );
  /** Frees the tracks as far as the browser plays them itself. */
  function goOnWithoutVideo() {
    setTrackControl("free");
    openTrackControlDialog(3);
  }
  getElement("track-control-without-video").addEventListener("click", goOnWithoutVideo);
  getElement("track-control-next").addEventListener("click", () => {
    if (hasBrowserTracks() && !canVideoFileBeNeeded()) goOnWithoutVideo();
    else if (state.picked) {
      showTrackControlStep(2);
      void grantTracksAndShow(state.picked, state.pickedHandle);
    } else openTrackControlDialog(2);
  });
  getElement("track-control-previous").addEventListener("click", () => showTrackControlStep(1));
  getElement("track-control-grant").addEventListener("click", () => openTrackControlDialog(2));
  getElement("track-control-pick-file").addEventListener("click", async () => {
    const got = await pickVideo();
    if (got) await grantTracksAndShow(got.file, got.handle);
  });
  getElement("track-control-allow-again").addEventListener("click", async () => {
    const handle = state.knownHandle as unknown as {
      requestPermission?: (options: unknown) => Promise<string>;
      getFile: () => Promise<File>;
    } | null;
    if (!handle?.requestPermission) return;
    const permission = await handle.requestPermission({ mode: "read" }).catch(() => "denied");
    if (permission !== "granted") return;
    const file = await getFileOfHandle(handle);
    if (file && (await grantTracks(file, state.knownHandle, true)))
      showToast("Einzelspuren sind wieder frei. S und M stehen an den Gerätespuren.");
    else openTrackControlDialog(2);
  });
  {
    const dropZone = getElement("track-control-drop-zone");
    for (const eventName of ["dragenter", "dragover"])
      dropZone.addEventListener(eventName, (event) => {
        event.preventDefault();
        dropZone.classList.add("over");
      });
    dropZone.addEventListener("dragleave", () => dropZone.classList.remove("over"));
    dropZone.addEventListener("drop", async (event) => {
      event.preventDefault();
      dropZone.classList.remove("over");
      const item = event.dataTransfer?.items[0] as
        | (DataTransferItem & { getAsFileSystemHandle?: () => Promise<FileSystemHandle | null> })
        | undefined;
      const handlePromise = item?.getAsFileSystemHandle?.().catch(() => null);
      const file = event.dataTransfer?.files[0];
      if (!file) return;
      const handle = await handlePromise;
      await grantTracksAndShow(file, handle && handle.kind === "file" ? (handle as FileSystemFileHandle) : null);
    });
  }

  // ───── Search ─────
  function search() {
    state.searchText = getElement<HTMLInputElement>("search-query").value;
    state.query = toSearchableText(state.searchText.trim()).folded;
    state.hits = entries
      .filter(isVisible)
      .flatMap((transcriptEntry) =>
        transcriptEntry.bodies.flatMap((body) =>
          findMatches(body.node, body.text).map((match) => ({ transcriptEntry, match })),
        ),
      );
    const contextMatches = contextItems.flatMap((item) => (item.body ? findMatches(item.body, item.text) : []));
    highlight("search-match", [...state.hits.map((hit) => hit.match), ...contextMatches]);
    highlight("current-search-match", []);
    getElement("marks")
      .querySelectorAll(".hit")
      .forEach((hitMark) => hitMark.remove());
    for (const hit of state.hits) {
      const tick = createElement("i", "tick hit");
      tick.style.left = formatPercent(hit.transcriptEntry.time);
      getElement("marks").append(tick);
    }
    const hasQuery = !!state.query;
    getElement("search-previous").hidden = getElement("search-next").hidden = !hasQuery || !state.hits.length;
    getElement("hit-legend").hidden = !hasQuery || !state.hits.length;
    state.hitIndex = -1;
    getElement("search-count").textContent = hasQuery
      ? (state.hits.length ? `${state.hits.length} Treffer` : "kein Treffer") +
        (contextMatches.length ? ` · ${contextMatches.length} im Kontext` : "")
      : "";
    getElement("empty").style.display = entries.some(
      (entry) => entry.kind !== "episode" && entry.kind !== "end" && isVisible(entry),
    )
      ? "none"
      : "block";
    // Invalid value, so `updateForPosition` determines the current line again (visibility may have changed). It no
    // longer knows the line that was current, so that line loses its mark here.
    entries[state.currentIndex]?.lineElement.removeAttribute("aria-current");
    state.currentIndex = -2;
    updateForPosition();
  }
  function goToHit(direction: number) {
    if (!state.hits.length) return;
    state.hitIndex = (state.hitIndex + direction + state.hits.length) % state.hits.length;
    const hit = state.hits[state.hitIndex]!;
    highlight("current-search-match", [hit.match]);
    getElement("search-count").textContent = `${state.hitIndex + 1} von ${state.hits.length}`;
    if (state.isFollowing) setFollow(false);
    scrollSmoothlyTo(hit.transcriptEntry.lineElement, scroller.clientHeight * 0.3);
  }
  const queryInput = getElement<HTMLInputElement>("search-query");
  // Only in the app: the field is folded away behind the magnifier button and opens in its place.
  const searchButton = document.getElementById("search-button");
  const searchField = queryInput.closest<HTMLElement>(".search")!;
  function setSearchOpen(isOpen: boolean) {
    if (!searchButton) return;
    searchField.hidden = !isOpen;
    searchButton.hidden = isOpen;
    searchButton.setAttribute("aria-expanded", String(isOpen));
  }
  function focusSearch() {
    // In full screen only the video is there: the field would take the typing unseen.
    if (document.fullscreenElement) {
      void document.exitFullscreen().then(focusSearch, () => {});
      return;
    }
    setSearchOpen(true);
    queryInput.focus();
    queryInput.select();
  }
  searchButton?.addEventListener("click", focusSearch);
  // With text the field stays open; empty it folds away as soon as the focus leaves it. Not within the event: the
  // browser is still moving the focus out of the field then.
  searchField.addEventListener("focusout", () => {
    setTimeout(() => {
      if (!queryInput.value && !searchField.contains(document.activeElement)) setSearchOpen(false);
    });
  });
  // The cross in the field empties it and says so with `search`: whoever clicks it is through with searching.
  queryInput.addEventListener("search", () => {
    setTimeout(() => {
      if (!searchButton || queryInput.value || searchField.hidden) return;
      setSearchOpen(false);
      searchButton.focus();
    });
  });
  queryInput.addEventListener("input", search);
  queryInput.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    if (event.key === "Enter") {
      event.preventDefault();
      goToHit(event.shiftKey ? -1 : 1);
    }
    if (event.key === "Escape") {
      event.stopPropagation();
      if (searchButton && queryInput.value) {
        // First Esc empties the field, the second one folds it away.
        queryInput.value = "";
        search();
        return;
      }
      queryInput.value = "";
      search();
      setSearchOpen(false);
      if (searchButton) searchButton.focus();
      else queryInput.blur();
    }
  });
  getElement("search-next").addEventListener("click", () => goToHit(1));
  getElement("search-previous").addEventListener("click", () => goToHit(-1));

  // ───── View ─────
  // Toggle group (font size, time in the margin, light/dark): exactly one button is pressed.
  function setUpToggleGroup(id: string, onChoose: (value: string) => void) {
    getElement(id).addEventListener("click", (event) => {
      const button = (event.target as HTMLElement).closest("button");
      if (!button) return;
      getElement(id)
        .querySelectorAll("button")
        .forEach((groupButton) => groupButton.setAttribute("aria-pressed", String(groupButton === button)));
      onChoose(button.dataset.value ?? "");
    });
  }
  setUpToggleGroup("font-size", (fontScale) => document.documentElement.style.setProperty("--font-scale", fontScale));
  setUpToggleGroup("line-time-format", (lineTimeFormat) => (transcriptList.dataset.lineTime = lineTimeFormat));
  setUpToggleGroup("theme", (value) => {
    if (value) document.documentElement.dataset.theme = value;
    else delete document.documentElement.dataset.theme;
  });
  document.addEventListener("click", (event) => {
    const viewMenu = getElement<HTMLDetailsElement>("view-menu");
    if (viewMenu.open && !viewMenu.contains(event.target as Node)) viewMenu.open = false;
  });

  // ───── Actions and keys (following Feldspur: F8/F9 = 5 s, F7 = speed) ─────
  const showEpisode = (direction: number) => {
    const episodeStarts = viewerData.segments
      .filter((segment) => segment.k === "e")
      .map((segment) => segment.m0 / 1000);
    const episodeStart =
      direction < 0
        ? episodeStarts.filter((candidate) => candidate < state.time - 2).pop()
        : episodeStarts.find((candidate) => candidate > state.time + 0.5);
    if (episodeStart === undefined) return false;
    seek(episodeStart, { shouldFollow: true });
    return true;
  };
  // An action returns false if there was nothing to do; a letter or digit then stays with the browser.
  const VIEWER_ACTIONS: Record<ViewerActionName, (deviceTrackIndex?: number) => boolean | void> = {
    togglePlayback: () => setPlaying(!state.isPlaying),
    skipBack: () => seek(state.time - 5),
    skipForward: () => seek(state.time + 5),
    skipFarBack: () => seek(state.time - 30),
    skipFarForward: () => seek(state.time + 30),
    showPreviousLine: () => stepLine(-1),
    showNextLine: () => stepLine(1),
    showPreviousEpisode: () => showEpisode(-1),
    showNextEpisode: () => showEpisode(1),
    slowDown: () => stepRate(-1),
    speedUp: () => stepRate(1),
    toggleMute,
    soloTrack: (deviceTrackIndex) => switchTrack(state.solo, deviceTrackIndex),
    // Without a device track under the pointer M switches the whole sound, as it always did.
    muteTrack: (deviceTrackIndex) => {
      if (state.trackControl !== "free" || !switchTrack(state.mute, deviceTrackIndex)) toggleMute();
    },
    hearAllTracks,
    toggleFullscreen,
    toggleFollowing: () => setFollow(!state.isFollowing),
    toggleContext: () => (contextButton ? toggleContext() : false),
    zoomIn: () => zoomAt(0.5, getZoomCenter()),
    zoomOut: () => zoomAt(2, getZoomCenter()),
    focusSearch,
    focusPlainTime: () => {
      plainTimeInput.focus();
      plainTimeInput.select();
    },
    showKeyboardShortcuts,
  };
  const run = (actionName: ViewerActionName, deviceTrackIndex?: number) =>
    !!VIEWER_ACTIONS[actionName] && VIEWER_ACTIONS[actionName](deviceTrackIndex) !== false;
  // Keys of the viewer on its own (the HTML file); letters in lower case, “Shift+” only where it makes a difference.
  const ACTION_OF_KEY: Record<string, ViewerActionName> = {
    " ": "togglePlayback",
    k: "togglePlayback",
    ArrowLeft: "skipBack",
    ArrowRight: "skipForward",
    F8: "skipBack",
    F9: "skipForward",
    j: "skipFarBack",
    l: "skipFarForward",
    ArrowUp: "showPreviousLine",
    ArrowDown: "showNextLine",
    n: "showNextEpisode",
    "Shift+n": "showPreviousEpisode",
    F7: "slowDown",
    "Shift+F7": "speedUp",
    s: "soloTrack",
    m: "muteTrack",
    "0": "hearAllTracks",
    f: "toggleFullscreen",
    t: "toggleFollowing",
    c: "toggleContext",
    "+": "zoomIn",
    "=": "zoomIn",
    "-": "zoomOut",
    "/": "focusSearch",
    g: "focusPlainTime",
    "?": "showKeyboardShortcuts",
  };
  // A held key goes on only where that leads somewhere; what switches on and off would flicker.
  const REPEATABLE_ACTIONS = new Set<ViewerActionName>([
    "skipBack",
    "skipForward",
    "skipFarBack",
    "skipFarForward",
    "showPreviousLine",
    "showNextLine",
    "showPreviousEpisode",
    "showNextEpisode",
    "slowDown",
    "speedUp",
    "zoomIn",
    "zoomOut",
  ]);
  /**
   * Notes in `data-focus-origin` at the root how the control with the focus got it: after a click the space bar still
   * belongs to the video, only a control reached with the keyboard is pressed by it. The app reads the attribute, too
   * (`keyForwarding.ts`). `:focus-visible` does not tell: Chrome and Safari switch it on with the next key press.
   */
  const FOCUS_ORIGINS = { pointer: "pointer", keyboard: "keyboard" };
  let lastInputOrigin = FOCUS_ORIGINS.keyboard;
  const noteFocusOrigin = () => (document.documentElement.dataset.focusOrigin = lastInputOrigin);
  addEventListener(
    "pointerdown",
    () => {
      lastInputOrigin = FOCUS_ORIGINS.pointer;
      // Also for a control that has the focus already: no `focusin` follows.
      noteFocusOrigin();
    },
    { capture: true },
  );
  addEventListener("keydown", () => (lastInputOrigin = FOCUS_ORIGINS.keyboard), { capture: true });
  addEventListener("focusin", noteFocusOrigin, { capture: true });
  const PRESSED_BY_SPACE_SELECTOR = "button, summary, a, input[type=checkbox]";
  // Firefox presses a button when the space bar comes up, whatever became of the key press.
  let isSpaceTaken = false;
  document.addEventListener("keyup", (event) => {
    // Only the space bar itself ends it: another key may come up while it is still held.
    if (event.key !== " ") return;
    if (isSpaceTaken) event.preventDefault();
    isSpaceTaken = false;
  });
  document.addEventListener("keydown", (event) => {
    if (host?.handlesShortcuts || event.defaultPrevented || event.isComposing) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "f") {
      event.preventDefault();
      focusSearch();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (document.querySelector("dialog[open]")) return;
    const target = event.target as HTMLElement;
    if (event.key === "Escape") {
      const viewMenu = getElement<HTMLDetailsElement>("view-menu");
      if (viewMenu.open) viewMenu.open = false;
      else if (app.dataset.context === "open") toggleContext(false);
      return;
    }
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    // A key that belongs to the control with the focus stays there: space on a button reached with the keyboard,
    // arrows on a slider.
    const isSpaceOnControl = key === " " && !!target.closest(PRESSED_BY_SPACE_SELECTOR);
    if (isSpaceOnControl && document.documentElement.dataset.focusOrigin !== FOCUS_ORIGINS.pointer) return;
    if (!isSpaceOnControl && target.closest("input:not([type=range]), textarea, select")) return;
    if (isSpaceOnControl) isSpaceTaken = true;
    // Up and down on the position slider step by line, as everywhere on the page.
    const slider = key.startsWith("Arrow") ? target.closest("input[type=range]") : null;
    if (slider && (slider !== seekSlider || key === "ArrowLeft" || key === "ArrowRight")) return;
    const isDeviceTrackDigit = /^[1-9]$/.test(key) && (lanes[Number(key) - 1]?.lane.audio ?? 0) > 0;
    const actionName = isDeviceTrackDigit
      ? "soloTrack"
      : ((event.shiftKey ? ACTION_OF_KEY[`Shift+${key}`] : undefined) ?? ACTION_OF_KEY[key]);
    if (!actionName) return;
    if (event.repeat && !REPEATABLE_ACTIONS.has(actionName)) return event.preventDefault();
    const isDone = run(actionName, isDeviceTrackDigit ? Number(key) - 1 : undefined);
    // Named keys never go on to the browser, even with nothing left to do: at the slowest speed F7 would ask about
    // caret browsing in Firefox, at the last line an arrow would scroll the text away.
    if (isDone || key.length > 1) event.preventDefault();
  });

  // ───── Start ─────
  // An address with “#t=seconds” opens at this position (the button “Stelle kopieren” (copy position) sets it). Before
  // the video is asked: it is put there with its metadata.
  const match = /^#t=(\d+)/.exec(location.hash);
  if (match) state.time = clamp(Number(match[1]));
  // A long page is read more slowly than the head of the video beside it: its events are over by now.
  if (video.error) setMissing(true);
  else if (!host && video.readyState >= HTMLMediaElement.HAVE_METADATA) takeVideoMetadata();
  // The search takes both keys; the list of the keys names the one of this computer.
  const searchModifierKey = document.getElementById("search-modifier-key");
  if (searchModifierKey && /^(Mac|iP)/.test(navigator.platform)) searchModifierKey.textContent = "⌘";
  getElement("video-duration").textContent = ` von ${formatVideoTime(DURATION_SECONDS)}`;
  layoutTimeline();
  setView(0, DURATION_SECONDS);
  applyMix();
  updateForPosition();
  isOpening = false;
  // At the very beginning the text stays at its top: the details of the session are there.
  const scrollToOpenedPosition = () => {
    if (state.time === 0) return;
    state.scriptScrollUntil = performance.now() + 500;
    scrollToCurrent(true);
  };
  scrollToOpenedPosition();
  void document.fonts?.ready.then(() => {
    layoutTimeline();
    if (!isViewRestored && state.isFollowing) scrollToOpenedPosition();
  });
  // Already granted once? Then only ask briefly (Chrome, Edge).
  if (!host && controllable.length >= 2 && "showOpenFilePicker" in window && canUseEngine())
    void requestVideoStore<FileSystemFileHandle>("readonly", (store) => store.get(videoKey)).then(async (handle) => {
      if (!handle) return;
      state.knownHandle = handle;
      const queryPermission = (handle as unknown as { queryPermission?: (options: unknown) => Promise<string> })
        .queryPermission;
      const permission = queryPermission
        ? await queryPermission.call(handle, { mode: "read" }).catch(() => "prompt")
        : "prompt";
      const file = permission === "granted" ? await getFileOfHandle(handle) : null;
      if (file && (await grantTracks(file, handle, true))) return;
      setTrackControl("known");
    });
  // For tests and for looking things up in the console.
  (window as unknown as { feldspur: unknown }).feldspur = {
    state,
    viewerData,
    run,
    seek,
    restore,
    restorePlaybackSettings,
    toggleContext,
    setView,
    mix: applyMix,
    setTrackControl,
    openTrackControl: openTrackControlDialog,
    grant: grantTracks,
    get engine() {
      return engine;
    },
  };
}
