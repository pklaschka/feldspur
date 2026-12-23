/**
 * Viewer (issue #122): an HTML file next to the montage video. It shows the session transcript in sync with the video,
 * with images, context, timeline and on request the device tracks individually.
 *
 * The session transcript is in the file as finished HTML (readable and printable even without script); the script only
 * attaches behaviour. Everything is embedded (fonts, images, script), nothing is loaded later. The file must run in
 * every current browser, not only in Chromium (see AGENTS.md).
 *
 * Context: “Ausgeben” (export) step. `exportSession` (`packages/media/src/export.ts`) calls
 * `formatSessionTranscriptHtml` when montage video and viewer are chosen, and writes the result as .html next to the
 * video; the basis is the same session transcript (`SessionTranscript`, `packages/media/src/session-transcript.ts`) as
 * for the .docx. This file runs in Node (main process) and builds the page; in the browser only what `viewerScript`
 * embeds runs: `runtime.ts` (behaviour) and `mp4-audio.ts` (reading audio tracks). Look: `style.ts`, fonts: `fonts.ts`.
 * The pieces: data for the script (`viewer-data.ts`), lines (`entry-html.ts`), context (`context-html.ts`).
 * Described for researchers in `handbuch/_handbuch-ausgeben.qmd` (section “Viewer (.html)”).
 */
import { ICON, escapeHtml, formatSvg } from "./html-parts.ts";
import { formatContextHtml } from "./context-html.ts";
import { formatDisplayDate, getViewerData } from "./viewer-data.ts";
import { formatEntryHtml } from "./entry-html.ts";
import { toPlainDateString, toPlainTimeString } from "@feldspur/core/time";
import type { Id } from "@feldspur/core";
import { type Envelope } from "../audio.ts";
import {
  type ImageRef,
  type SessionTranscript,
  type SessionTranscriptContext,
  type SessionTranscriptEntry,
  type SessionTranscriptEntryOrigin,
} from "../session-transcript.ts";
import type { Still } from "../stills.ts";
import { VIEWER_FONTS } from "./fonts.ts";
import { readMp4Audio } from "./mp4-audio.ts";
import { omitFullTextLabel } from "./short-line.ts";
import { runViewer } from "./runtime.ts";
import { VIEWER_CSS } from "./style.ts";

/** What `exportSession` (`packages/media/src/export.ts`) gives the viewer besides the session transcript. */
export interface ViewerOptions {
  /** File name of the montage video in the same folder. */
  mediaFileName: string;
  /**
   * Images per line (photos, diary scans) as JPEG, in the order of `entry.images`. They are embedded;
   * `null` or missing means: not embedded, the page then refers to the original file.
   */
  stills: Map<SessionTranscriptEntry, (Still | null)[]>;
  /** The same for the context items (`transcript.context`). */
  contextStills?: Map<SessionTranscriptContext, (Still | null)[]>;
  /** Audio tracks in the montage video, in their order (track 1: mix). Without this only the mix. */
  audioTracks?: { title: string; deviceId?: Id }[];
  /** Envelopes of the recordings (audio analysis), per source. From them the waveform in the device tracks. */
  envelopes?: Map<Id, Envelope>;
  /** Frames per second of the montage video (issue #250); the device tracks follow the same frame boundaries. */
  fps?: number;
  /**
   * Version for the app (room “Vorschau” (preview), issue #131): instead of the montage video the app plays the
   * originals, images it loads itself (`ViewerParts.images`), every line with an origin gets the pencil that leads to
   * where the line is made, and “Stelle kopieren” (copy position) is dropped, because citing happens only from the
   * export. What the app shows itself or does not show at all is missing or `hidden` (title of the keys dialog, menu
   * “Ansicht” (view), details above the first line, full screen button); the look comes from the app
   * (`embeddedViewer.css` there).
   */
  app?: boolean;
  /**
   * Only with `app`: sources whose position Feldspur only assumes (status “prüfen”, `PlacementStatus` "check"). Their
   * photo and start lines say so and offer the way to the clock of their device.
   */
  uncertainSourceIds?: ReadonlySet<Id>;
  /**
   * Only with `app`: the label of each diary entry as the app writes it elsewhere (“T-02 · 2”: the second entry on the
   * scan T-02), by the entry's id. The app's lines are short (`short-line.ts`); an entry without a label here keeps the
   * full wording.
   */
  diaryEntryLabelById?: ReadonlyMap<Id, string>;
}

/**
 * The parts of the page individually: for the HTML file (`formatSessionTranscriptHtml`) and for the app
 * (`getViewerParts`).
 */
export interface ViewerParts {
  /** Text for `<title>`. */
  title: string;
  /** Look, content of a `<style>`; for the HTML file with the fonts embedded, for the app without them. */
  css: string;
  /** Content of `<body>` without the script, including the data (`feldspur-daten`). */
  body: string;
  /** Only in the app: images in the order of the `data-img` numbers; the app renders them when they come into view. */
  images: ImageRef[];
  /** Only in the app: origin per line (index like `data-i`), null = nothing to edit. */
  origins: (SessionTranscriptEntryOrigin | null)[];
}

const CLOSE = formatSvg("m4 4 8 8M12 4l-8 8");
const SEARCH_ICON = formatSvg("M10.5 10.5 14 14M11.5 7a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0Z");
/** The app icon for the title bar, embedded as a drawing (the page must not load an image file). */
const SYMBOL = `<svg class="symbol" viewBox="64 64 896 896" role="img" aria-label="Feldspur"><defs><linearGradient id="symbol-background" x1="0" y1="0" x2="0.6" y2="1"><stop offset="0" stop-color="#e6ab68"/><stop offset="1" stop-color="#bf5f34"/></linearGradient><linearGradient id="symbol-paper" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fdf6e9"/><stop offset="1" stop-color="#f3e5cc"/></linearGradient></defs><rect x="64" y="64" width="896" height="896" rx="200" fill="url(#symbol-background)"/><g transform="rotate(-4 512 540)"><rect x="196" y="250" width="632" height="560" rx="48" fill="#6e3218" opacity="0.28" transform="translate(8 20)"/><rect x="196" y="250" width="632" height="560" rx="48" fill="url(#symbol-paper)"/><rect x="262" y="368" width="330" height="72" rx="36" fill="#7f8f5a"/><rect x="404" y="494" width="358" height="72" rx="36" fill="#d07a3e"/><rect x="300" y="620" width="250" height="72" rx="36" fill="#a8452c"/></g><line x1="522" y1="222" x2="522" y2="840" stroke="#3a281d" stroke-width="30" stroke-linecap="round"/><path d="M522 218 L 700 270 L 522 322 Z" fill="#3a281d" stroke="#3a281d" stroke-width="22" stroke-linejoin="round"/></svg>`;

/** Content-Security-Policy: no network access, only embedded content and the video next to it. */
export const VIEWER_CSP =
  "default-src 'none'; img-src data: blob:; media-src 'self' file: blob: data:; style-src 'unsafe-inline'; " +
  "script-src 'unsafe-inline'; font-src data:; base-uri 'none'; form-action 'none'";

/**
 * “09:57 – 13:42”: start and end of the montage as time of day. If it runs past midnight, each with its day in front
 * (“14.09. 22:57 – 15.09. 01:42”); day and time stay on one line. If both lie in the same minute, with seconds.
 */
function formatSessionRange(segments: SessionTranscript["plan"]["segments"]): string {
  const firstSegment = segments[0];
  const lastSegment = segments.at(-1);
  if (!firstSegment || !lastSegment) return "";
  const moments = [firstSegment.startPlainDateTimeMs, lastSegment.endPlainDateTimeMs];
  const [startDay, endDay] = moments.map((moment) => toPlainDateString(moment));
  const [startMinute, endMinute] = moments.map((moment) => toPlainTimeString(moment, { smallestUnit: "minute" }));
  const smallestUnit = startDay === endDay && startMinute === endMinute ? "second" : "minute";
  const formatMoment = (moment: number) => {
    const plainTimeString = toPlainTimeString(moment, { smallestUnit });
    if (startDay === endDay) return plainTimeString;
    return `${formatDisplayDate(toPlainDateString(moment)).slice(0, "14.09.".length)}\u00a0${plainTimeString}`;
  };
  return moments.map(formatMoment).join(" – ");
}

/** `@font-face` rules with the fonts from `packages/media/src/viewer/fonts.ts` as `data:` addresses. */
function formatFontCSS(): string {
  return VIEWER_FONTS.map(
    (font) =>
      `@font-face{font-family:"${font.family}";font-weight:${font.weight};font-style:${font.style};font-display:swap;src:url(data:font/woff2;base64,${font.woff2}) format("woff2")}`,
  ).join("\n");
}

/**
 * The script: helper functions as source text, without references to the outside (see runtime.ts).
 * `runViewer` gets `readMp4Audio` as an argument, because there is no shared module in the browser.
 */
export function getViewerScript(): string {
  const script = `"use strict";\n(${runViewer.toString()})(${readMp4Audio.toString()});`;
  // A “</script” in the source text would end the script element.
  return script.replace(/<\/(script)/gi, "<\\/$1");
}

/**
 * The whole page: head with CSS and fonts, video, control bar and timeline on the left, the
 * session transcript on the right, plus context window and dialogs, data and script at the end. The IDs in the skeleton
 * are the
 * interface to `packages/media/src/viewer/runtime.ts` (`getElement("…")` there) and `style.ts`.
 */
export function formatSessionTranscriptHtml(sessionTranscript: SessionTranscript, options: ViewerOptions): string {
  const parts = getViewerParts(sessionTranscript, options);
  return `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${VIEWER_CSP}">
<meta name="generator" content="Feldspur">
<meta name="feldspur-montage-id" content="${escapeHtml(sessionTranscript.header.montageId)}">
<title>${escapeHtml(parts.title)}</title>
<style>
${parts.css}
</style>
</head>
<body>
${parts.body}
<script>
${getViewerScript()}
</script>
</body>
</html>
`;
}

/**
 * The page in parts. The HTML file joins them with the script; the app (`options.app`) loads them into its room
 * “Vorschau” (preview) and calls `runViewer` itself.
 */
export function getViewerParts(sessionTranscript: SessionTranscript, options: ViewerOptions): ViewerParts {
  const header = sessionTranscript.header;
  const lazy: ImageRef[] | undefined = options.app ? [] : undefined;
  const data = getViewerData(sessionTranscript, options);
  const date = formatDisplayDate(header.date);
  const keyToId = new Map(sessionTranscript.context.map((contextItem, index) => [contextItem.key, `ctx-${index + 1}`]));
  const names = new Map(
    sessionTranscript.context.map((contextItem) => [contextItem.key, contextItem.head.replace(/^Kontext · /, "")]),
  );
  const lastSourceName = { name: "" };
  const lines = sessionTranscript.entries
    .map((entry, index) =>
      formatEntryHtml(
        sessionTranscript,
        entry,
        index,
        options.stills.get(entry) ?? [],
        { keyToId, names },
        lastSourceName,
        lazy,
        options.uncertainSourceIds,
        options.diaryEntryLabelById,
      ),
    )
    .join("\n");
  const contextItems = sessionTranscript.context
    .map((contextItem) =>
      formatContextHtml(
        contextItem,
        options.app ? omitFullTextLabel(contextItem.body) : contextItem.body,
        keyToId.get(contextItem.key)!,
        options.contextStills?.get(contextItem) ?? [],
        sessionTranscript.entries
          .filter((entry) => entry.contextRefs?.includes(contextItem.key))
          .map((entry) => entry.montageMs),
        lazy,
      ),
    )
    .join("\n");
  const extra = Object.entries(header.extra).filter(([label, value]) => label.trim() && value.trim());
  const facts: [string, string][] = [
    ...(header.researchers.length ? [["Forschende", header.researchers.join(", ")] as [string, string]] : []),
    ...(header.reference ? [["Referenzuhr", header.reference] as [string, string]] : []),
    ...(options.app ? [] : [["Mediendatei", options.mediaFileName] as [string, string]]),
    [
      "Montage",
      `${header.montageId} · ${header.montageModeLabel}${options.app ? " · im Bild stehen die ersten beiden Blöcke" : ""}`,
    ],
    ...(header.sources.length ? [["Quellen", header.sources.join(", ")] as [string, string]] : []),
    ...extra,
    ...(header.dataset ?? []),
  ];
  const meta = [
    `Feldtag: ${date}${header.place ? `, ${header.place}` : ""}`,
    ...facts.map(([label, value]) => `${label}: ${value}`),
    header.contextCount
      ? `Kontext: ${header.contextCount} ${header.contextCount === 1 ? "Stück" : "Stücke"} ohne Zeitmarke, im Fenster „Kontext“.`
      : "",
    "Am Rand steht die Uhrzeit. Ein Klick auf eine Zeile springt zur Stelle im Video.",
    options.app
      ? "Das ist eine Vorschau aus den Originalen. Zitiert wird aus der Ausgabe: Erst sie hält diesen Stand fest."
      : "",
  ].filter(Boolean);
  // Escape “<”: a “</script” in title or file names would otherwise end the data element prematurely.
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  const title = `${header.title} · ${date} – Einsatztranskript mit Video`;
  const contextCount = sessionTranscript.context.length;
  const app = options.app ?? false;
  const sessionRange = formatSessionRange(sessionTranscript.plan.segments);
  const hasDiaryEntryReferredRanges = data.diaryEntryReferredRanges.length > 0;
  const mixState = `<span id="mix-state"></span><span class="grow"></span><button class="button small" id="mix-reset" type="button" hidden>Alle hören</button>`;

  const body = `<div class="app" id="app" data-context="closed" data-video="ok" data-track-control="${options.app ? "free" : "mix"}">

  <section class="stage" id="stage" data-tracks="closed" aria-label="Montagevideo">
    <div class="video-stage" id="video-stage">
    <header class="title">
      ${SYMBOL}
      <h1>${escapeHtml(header.title)}</h1>
      <span class="subtitle">${escapeHtml([date, header.place].filter(Boolean).join(" · "))}</span>
      <span class="grow"></span>
      <span class="wordmark" aria-hidden="true">Feldspur</span>
    </header>

    <div class="video" id="video" data-playing="false">
      ${options.app ? '<div id="video-element"></div>' : `<video id="video-element" src="${escapeHtml(encodeURIComponent(options.mediaFileName))}" preload="metadata" playsinline></video>`}
      <div class="video-play" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M4.5 2.5v11l9-5.5z"/></svg></div>
      <div class="video-missing">
        <b>Das Montagevideo liegt nicht neben dieser Datei.</b>
        <p>Erwartet wird <code>${escapeHtml(options.mediaFileName)}</code> im selben Ordner. Das Einsatztranskript rechts lässt sich auch ohne Video lesen.</p>
        <button class="button line" type="button" id="pick-video">Videodatei wählen…</button>
      </div>
    </div>

    <div class="transport">
      <button class="play" id="play" type="button" data-viewer-action="togglePlayback" aria-label="Abspielen" title="Abspielen (Leertaste)"><svg viewBox="0 0 16 16" id="play-icon"><path d="M4.5 2.5v11l9-5.5z"/></svg></button>
      <button class="button icon" id="previous-line" type="button" data-viewer-action="showPreviousLine" aria-label="Zur vorigen Zeile" title="Zur vorigen Zeile (Pfeil nach oben)">${formatSvg("M7.5 4 3.5 8l4 4M12.5 4l-4 4 4 4")}</button>
      <button class="button icon" id="next-line" type="button" data-viewer-action="showNextLine" aria-label="Zur nächsten Zeile" title="Zur nächsten Zeile (Pfeil nach unten)">${formatSvg("m8.5 4 4 4-4 4M3.5 4l4 4-4 4")}</button>
      <div class="current-position"><input class="tabular-digits" id="current-plain-time" type="text" inputmode="numeric" size="8" maxlength="8" autocomplete="off" spellcheck="false" data-viewer-action="focusPlainTime" aria-label="Uhrzeit" title="Uhrzeit tippen, etwa 1305, dann Enter"><span class="visually-hidden" id="current-plain-time-error"></span><small>Uhrzeit</small><span class="tabular-digits" id="current-video-position"><span class="wide-only">Video </span><span id="current-video-time"></span><span class="wide-only" id="video-duration"></span></span></div>
      <button class="button icon" id="copy" type="button"${options.app ? " hidden" : ""} aria-label="Stelle kopieren" title="Stelle kopieren (Uhrzeit, Zeitmarke, Montage-ID)">${formatSvg("M5.5 5.5V3.8a1.3 1.3 0 0 1 1.3-1.3h5.4a1.3 1.3 0 0 1 1.3 1.3v5.4a1.3 1.3 0 0 1-1.3 1.3h-1.7M3.8 5.5h5.4a1.3 1.3 0 0 1 1.3 1.3v5.4a1.3 1.3 0 0 1-1.3 1.3H3.8a1.3 1.3 0 0 1-1.3-1.3V6.8a1.3 1.3 0 0 1 1.3-1.3Z")}</button>
      <button class="button only-narrow" id="tracks-button" type="button" aria-expanded="false">${formatSvg(ICON.audio!)}<span class="narrow-hidden">Tonspuren</span></button>
      <button class="button tabular-digits" id="rate" type="button" title="Tempo (F7 langsamer, Umschalt+F7 schneller)"><span class="narrow-hidden">Tempo </span><span id="rate-value">1,0×</span></button>
      <span class="volume">
        <button class="button icon" id="mute" type="button" data-viewer-action="toggleMute" aria-label="Ton aus" aria-pressed="false" title="Ton aus (M)">${formatSvg("M2.5 6.2h2.3L8.2 3.5v9L4.8 9.8H2.5ZM10.6 5.8a3.2 3.2 0 0 1 0 4.4M12.4 4a5.8 5.8 0 0 1 0 8")}</button>
        <input type="range" id="volume" min="0" max="100" value="100" aria-label="Lautstärke" title="Lautstärke">
      </span>
      <button class="button icon" id="fullscreen" type="button"${app ? " hidden" : ""} aria-label="Vollbild" title="Vollbild (F, Doppelklick ins Video)">${formatSvg("M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10", "svg-icon fullscreen-on-icon")}${formatSvg("M6 2.5V6H2.5M13.5 6H10V2.5M10 13.5V10h3.5M2.5 10H6v3.5", "svg-icon fullscreen-off-icon")}</button>
      ${app ? '<button class="button line" id="all-keys-button" type="button">Alle Tasten <kbd>F1</kbd></button>' : ""}
    </div>
    </div>

    <div class="controls">
    <p class="warn-bar" id="warn" role="status" hidden>${formatSvg("M8 2.5 14 13H2ZM8 6.5v3M8 11.3h.01")}<span id="warn-text"></span></p>
    <div class="timeline" id="timeline" data-zoom="1">
      <div class="grid" id="grid" aria-hidden="true"></div>
      <div class="timeline-row ruler"><div class="timeline-label"><div class="zoom" role="group" aria-label="Ausschnitt der Zeitleiste"><button class="button small line" id="zoom-out" type="button" data-viewer-action="zoomOut" ${app ? 'aria-label="Zeitachse verkleinern" title="Zeitachse verkleinern"' : 'aria-label="Zeitleiste verkleinern" title="Verkleinern (−, Mausrad über der Zeitleiste; Umschalt+Mausrad verschiebt)"'}>${formatSvg("M3.5 8h9")}</button><button class="button small line" id="zoom-in" type="button" data-viewer-action="zoomIn" ${app ? 'aria-label="Zeitachse vergrößern" title="Zeitachse vergrößern"' : 'aria-label="Zeitleiste vergrößern" title="Vergrößern (+, Mausrad über der Zeitleiste; Umschalt+Mausrad verschiebt)"'}>${formatSvg("M3.5 8h9M8 3.5v9")}</button><button class="button small" id="zoom-all" type="button" title="Ganzen Einsatz zeigen">Alles<span class="zoom-level tabular-digits" id="zoom-level"></span></button><span class="session-range tabular-digits" id="session-range" title="Anfang und Ende des Einsatzes">${sessionRange}</span></div></div><div class="timeline-track" id="ruler" title="Ziehen verschiebt den Ausschnitt"></div></div>
      <div class="timeline-row episodes"><div class="timeline-label">${sessionTranscript.episodes ? '<span class="kind-badge episode-badge" aria-hidden="true">E</span>' : ""}<span class="caption">${sessionTranscript.episodes ? "Episoden" : "Montage"}</span></div><div class="timeline-track"><div class="zoom-clip"><div class="zoom-inner" id="episodes"></div></div><input type="range" id="seek" min="0" step="1" aria-label="Stelle im Video"><div class="focusring"></div></div></div>
      <div class="timeline-row lanes-header" id="lanes-header"${app ? " hidden" : ""}><div class="timeline-label"><span class="caption">Tonspuren</span></div><div class="timeline-label">${app ? "" : mixState}<button class="button small line track-control-button" id="track-control-button" type="button" aria-haspopup="dialog" hidden><svg class="svg-icon mix-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11M8 2.5v11M12 2.5v11M2.6 5.5h2.8M6.6 10h2.8M10.6 7h2.8"/></svg><svg class="svg-icon ok" viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7"/></svg><span id="track-control-button-label">Erweiterte Tonspurkontrolle</span></button></div></div>
      <div id="lanes" style="display:contents"></div>
      <div class="timeline-row marks"><div class="timeline-label"><span class="caption">Fotos und Tagebuch</span></div><div class="timeline-track"><div class="zoom-inner" id="marks"></div></div></div>
      <div class="track-control-remembered" role="status"><span><b>Einzelspuren:</b> Der Browser kennt das Video von letztem Mal und fragt nur kurz nach.</span><button class="button small line" id="track-control-allow-again" type="button">Erneut freigeben</button></div>
      <div class="playhead" id="playhead"><i></i><svg viewBox="0 0 14 11" aria-hidden="true"><path d="M1 0.6 13 4.4 1 8.4Z" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg></div>
      <div class="tooltip tabular-digits" id="tooltip"></div>
    </div>
    <div class="timeline-legend"><span><i class="legend-photo"></i>Foto</span><span><i class="legend-diary"></i>Tagebuch</span><span id="hit-legend" hidden><i class="legend-hit"></i>Treffer</span><span><i class="legend-gap"></i>Zwischenzeit</span>${hasDiaryEntryReferredRanges ? '<span><i class="legend-diary-entry-referred-range"></i>Zeit, auf die sich ein Tagebucheintrag bezieht</span>' : ""}${app ? `<span class="legend-mix">${mixState}</span>` : ""}</div>
    <dl class="facts" id="facts">${facts.map(([label, value]) => `<dt>${escapeHtml(label)}</dt><dd${label === "Montage" ? ' class="tabular-digits"' : ""}>${escapeHtml(value)}</dd>`).join("")}</dl>
    </div>
  </section>

  <main class="sheet" id="sheet" data-follows="true" aria-label="Einsatztranskript">
    <div class="bar">
      ${app ? `<h2 class="sheet-heading">Einsatztranskript</h2><span class="grow"></span><button class="button icon" id="search-button" type="button" data-viewer-action="focusSearch" aria-expanded="false" aria-controls="search" aria-label="Im Einsatztranskript suchen" title="Im Einsatztranskript suchen">${SEARCH_ICON}</button>` : ""}
      <label class="search" id="search"${app ? " hidden" : ""}>${SEARCH_ICON}
        <input type="search" id="search-query" placeholder="Im Text suchen" aria-label="Im Einsatztranskript suchen" autocomplete="off" spellcheck="false">
        <span class="count tabular-digits" id="search-count" aria-live="polite"></span>
      </label>
      <button class="button icon" id="search-previous" type="button" aria-label="Voriger Treffer" hidden>${formatSvg("m4 10 4-4 4 4")}</button>
      <button class="button icon" id="search-next" type="button" aria-label="Nächster Treffer" hidden>${formatSvg("m4 6 4 4 4-4")}</button>
      ${app ? "" : '<span class="grow"></span>'}
      <button class="button switch" id="follow" type="button" role="switch" aria-checked="true" data-viewer-action="toggleFollowing" title="${app ? "Das Einsatztranskript läuft beim Abspielen mit" : "Text läuft mit (T)"}"><span class="knob" aria-hidden="true"></span><span>${app ? "" : '<span class="wide-only">Text </span>'}läuft mit</span></button>
      <details class="menu" id="view-menu"${app ? " hidden" : ""}>
        <summary class="button" aria-label="Ansicht">${formatSvg("M2.5 13 6 3.5 9.5 13M3.8 9.8h4.4M11 13l1.8-5 1.7 5M11.6 11.4h2.3")}<span class="label">Ansicht</span><span class="badge tabular-digits" id="hidden-count" hidden></span></summary>
        <div class="popover">
          <fieldset><legend>Zeilen zeigen</legend><div class="kinds" id="chips"></div></fieldset>
          <fieldset><legend>Schriftgröße</legend><div class="segmented" id="font-size"><button type="button" data-value="0.9">klein</button><button type="button" data-value="1" aria-pressed="true">normal</button><button type="button" data-value="1.15">groß</button></div></fieldset>
          <fieldset><legend>Zeit am Rand</legend><div class="segmented" id="line-time-format"><button type="button" data-value="plain-time" aria-pressed="true">Uhrzeit</button><button type="button" data-value="video">Videozeit</button><button type="button" data-value="mark">#Marke#</button></div></fieldset>
          <fieldset><legend>Hell oder dunkel</legend><div class="segmented" id="theme"><button type="button" data-value="" aria-pressed="true">System</button><button type="button" data-value="light">hell</button><button type="button" data-value="dark">dunkel</button></div></fieldset>
        </div>
      </details>
      ${contextCount ? `<button class="button line" id="context-button" type="button" aria-expanded="false" aria-controls="context" data-viewer-action="toggleContext" title="${app ? "Kontextstücke daneben ein- oder ausblenden" : "Kontext (C)"}"><span class="context-mark" aria-hidden="true">K</span>Kontext <span class="tabular-digits">${contextCount}</span></button>` : ""}
      <button class="button icon" id="keyboard-shortcuts-button" type="button"${app ? " hidden" : ""} aria-label="Tastenkürzel" title="Tastenkürzel (?)"><svg class="svg-icon" viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="4" width="13" height="8.5" rx="1.5"/><path d="M4 6.8h.01M6.7 6.8h.01M9.3 6.8h.01M12 6.8h.01M5 9.8h6"/></svg></button>
    </div>
    <div class="scroll" id="scroll" tabindex="-1">
      <p class="filtered" id="filtered" hidden><span id="filtered-text"></span> <button class="context-ref" type="button" id="show-all">alle zeigen</button></p>
      <div class="meta" id="meta"${app ? " hidden" : ""}>${meta.map((metaLine) => `<div>${escapeHtml(metaLine)}</div>`).join("")}</div>
      <ol class="transcript" id="transcript" data-line-time="plain-time">
${lines}
      </ol>
      <p class="empty" id="empty">Keine Zeile passt zu dieser Auswahl.</p>
    </div>
    <div class="toast" id="toast" role="status"></div>
    <button class="back" id="back" type="button"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3.5 8.5 8 13l4.5-4.5"/></svg>Zur aktuellen Stelle <span class="tabular-digits" id="back-text"></span></button>
  </main>

  <aside class="context" id="context" aria-label="Kontext">
    <div class="context-header"><span class="context-mark" aria-hidden="true">K</span><h2>Kontext</h2>${app ? '<span class="context-note">ohne Uhrzeit</span>' : ""}<span class="grow"></span><button class="button icon" id="context-close" type="button" ${app ? 'aria-label="Kontext ausblenden" title="Kontext ausblenden"' : 'aria-label="Kontext schließen"'}>${CLOSE}</button></div>
    ${app ? "" : '<p class="context-subtitle">Diese Stücke gehören nicht in die Chronologie und haben keine Stelle im Video.</p>'}
    <ol class="context-list" id="context-list">
${contextItems}
    </ol>
    ${app ? '<p class="context-hint">Ein Verweis im Einsatztranskript springt hierher.</p>' : ""}
  </aside>
</div>

<dialog id="lightbox" aria-labelledby="lightbox-heading">
  <div class="dialog-header"><h2 id="lightbox-heading"></h2><button class="button icon" type="button" data-close aria-label="Schließen">${CLOSE}</button></div>
  <figure class="dialog-body" style="margin:0"><div class="big" id="lightbox-image"></div><figcaption id="lightbox-caption"></figcaption></figure>
</dialog>

<dialog id="track-control" class="wizard" data-at="1" aria-labelledby="track-control-heading">
  <div class="wizard-header">
    <div class="row"><h2 id="track-control-heading">Erweiterte Tonspurkontrolle</h2><button class="button icon" type="button" data-close aria-label="Schließen">${CLOSE}</button></div>
    <ol class="steps" id="track-control-steps"><li>Worum es geht</li><li>Video freigeben</li><li>Einzelspuren hören</li></ol>
  </div>

  <div class="wizard-body" data-step="1">
    <p class="lead">Zu hören ist die Mischung aller Geräte. Im Montagevideo liegt dahinter für jedes Gerät eine eigene Tonspur.</p>
    <ul class="gains">
      <li style="--kind-color:var(--kind-audio)"><span class="gain-icon">${formatSvg(ICON.audio!)}</span><p><b>Jedes Gerät einzeln hören</b><span>Etwa das Handy, wenn eine Stelle im Rekorder untergeht.</span></p></li>
      <li><span class="gain-icon tabular-digits">S·M</span><p><b>Stumm und solo schalten</b><span>An jeder Gerätespur der Zeitleiste: S nur diese Spur, M stumm.</span></p></li>
      <li style="--kind-color:var(--kind-video)"><span class="gain-icon">${formatSvg("M2 12.5h12M3.5 10V6.5M6.5 10V4M9.5 10V7.5M12.5 10V5")}</span><p><b>Sehen, welches Gerät gerade zu hören ist</b><span>Stumme Spuren sind in der Zeitleiste grau und durchgestrichen.</span></p></li>
    </ul>
    <div class="why">
      <p><b>Warum ein Extra-Schritt?</b> Chrome und Firefox spielen aus einer Videodatei von sich aus nur die erste Tonspur, die Mischung. Für die übrigen muss der Browser die Datei selbst lesen dürfen, und das erlaubt er nur nach einer ausdrücklichen Freigabe.</p>
      <p class="privacy"><svg class="svg-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 7.5h8a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1ZM5.5 7.5V5.2a2.5 2.5 0 0 1 5 0v2.3"/></svg><span><b>Nichts verlässt diesen Rechner.</b> Diese Seite hat keinen Netzzugang. Das Video wird nur hier im Browser gelesen, nicht kopiert und nicht hochgeladen.</span></p>
    </div>
    <p class="wizard-error" id="track-control-unsupported" hidden>${formatSvg("M8 2.5 14 13H2ZM8 6.5v3M8 11.3h.01")}<span>Dieser Browser kann Tonspuren nicht einzeln abspielen. Es bleibt bei der Mischung. Aktuelle Fassungen von Chrome, Edge, Firefox und Safari können es.</span></p>
  </div>
  <div class="wizard-footer" data-step="1"><button class="button" type="button" data-close>Nicht jetzt</button><span class="grow"></span><button class="button fill" type="button" id="track-control-next">Weiter</button></div>

  <div class="wizard-body" data-step="2">
    <p class="lead">Das Montagevideo liegt im selben Ordner wie diese Datei.</p>
    <div class="drop" id="track-control-drop-zone">
      <svg class="file" viewBox="150 50 710 930" aria-hidden="true"><path d="M232 64H640L840 264V900a60 60 0 0 1-60 60H232a60 60 0 0 1-60-60V124a60 60 0 0 1 60-60Z" fill="#fdf6e9" stroke="#c9a77d" stroke-width="14"/><path d="M172 808h668v92a60 60 0 0 1-60 60H232a60 60 0 0 1-60-60Z" fill="#3a281d"/><path d="M172 808h200v152H232a60 60 0 0 1-60-60Z" fill="#a4441f"/><path d="M640 64V214a50 50 0 0 0 50 50H840Z" fill="#e3c9a8" stroke="#c9a77d" stroke-width="14" stroke-linejoin="round"/><path d="M420 400v250l210-125Z" fill="#3a281d" stroke="#3a281d" stroke-width="30" stroke-linejoin="round"/></svg>
      <code>${escapeHtml(options.mediaFileName)}</code>
      <span>hierher ziehen</span>
      <span class="or-divider">oder</span>
      <button class="button fill" type="button" id="track-control-pick-file">Video freigeben…</button>
    </div>
    <div class="wizard-error" id="track-control-error" role="alert" hidden>
      ${formatSvg("M8 2.5 14 13H2ZM8 6.5v3M8 11.3h.01")}
      <div><b id="track-control-error-heading">Das ist ein anderes Video.</b> Es bleibt bei der Mischung.
        <dl><dt>Gewählt</dt><dd class="tabular-digits" id="track-control-chosen-file"></dd><dt>Erwartet</dt><dd class="tabular-digits" id="track-control-expected-file"></dd></dl>
      </div>
    </div>
    <p class="hint" id="track-control-wait" hidden>Das Video wird gelesen…</p>
    <p class="hint">Chrome und Edge merken sich die Freigabe und fragen beim nächsten Öffnen nur kurz nach. In Safari ist dieser Schritt nicht nötig.</p>
  </div>
  <div class="wizard-footer" data-step="2"><button class="button" type="button" id="track-control-previous">Zurück</button><span class="grow"></span></div>

  <div class="wizard-body" data-step="3">
    <div class="done-top"><span class="ok"><svg class="svg-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7"/></svg></span><div><h3>Die Einzelspuren sind frei</h3><p class="hint" id="track-control-found"></p></div></div>
    <dl class="howto">
      <dt><span class="track-button solo" aria-hidden="true">S</span></dt><dd>Nur diese Spur hören. Mehrere S ergeben eine eigene Auswahl.</dd>
      <dt><span class="track-button mute" aria-hidden="true">M</span></dt><dd>Diese Spur stumm schalten.</dd>
      <dt><kbd>1</kbd> … <kbd>9</kbd></dt><dd>Nur diese Tonspur, <kbd>0</kbd> oder „Alle hören“ bringt die Mischung zurück.</dd>
    </dl>
    <p class="hint">S und M stehen jetzt an den Gerätespuren unter dem Video. Bei anderem Tempo als 1× ist wieder die Mischung zu hören.</p>
  </div>
  <div class="wizard-footer" data-step="3"><span class="grow"></span><button class="button fill" type="button" data-close>Fertig</button></div>
</dialog>

${
  app
    ? ""
    : `<dialog id="keyboard-shortcuts" aria-labelledby="keyboard-shortcuts-heading">
  <div class="dialog-header"><h2 id="keyboard-shortcuts-heading">Tastenkürzel</h2><button class="button icon" type="button" data-close aria-label="Schließen">${CLOSE}</button></div>
  <div class="dialog-body"><dl class="keyboard-shortcut-list">
    <dt><kbd>Leertaste</kbd> <kbd>K</kbd></dt><dd>Abspielen / anhalten</dd>
    <dt><kbd>←</kbd> <kbd>→</kbd> · <kbd>F8</kbd> <kbd>F9</kbd></dt><dd>5 Sekunden zurück / vor (wie in Feldspur)</dd>
    <dt><kbd>J</kbd> <kbd>L</kbd></dt><dd>30 Sekunden zurück / vor</dd>
    <dt><kbd>↑</kbd> <kbd>↓</kbd> · « »</dt><dd>zur Zeile davor / danach</dd>
    <dt><kbd>G</kbd></dt><dd>Uhrzeit tippen, etwa 1305, dann <kbd>Enter</kbd></dd>
    <dt><kbd>N</kbd> · <kbd>Umschalt</kbd>+<kbd>N</kbd></dt><dd>nächste / vorige Episode</dd>
    <dt><kbd>F7</kbd> · <kbd>Umschalt</kbd>+<kbd>F7</kbd></dt><dd>langsamer / schneller</dd>
    <dt><kbd>1</kbd> … <kbd>9</kbd> · <kbd>0</kbd></dt><dd>nur diese Tonspur hören · wieder alle (nach der Freigabe der Einzelspuren)</dd>
    <dt><kbd>S</kbd> · <kbd>M</kbd></dt><dd>mit dem Zeiger über einer Gerätespur: nur diese Spur hören · diese Spur stumm</dd>
    <dt><kbd>M</kbd></dt><dd>sonst: Ton aus / an</dd>
    <dt><kbd>F</kbd></dt><dd>Vollbild an / aus (auch Doppelklick ins Video)</dd>
    <dt><kbd>T</kbd></dt><dd>Text läuft mit: an / aus</dd>
    <dt><kbd>+</kbd> <kbd>−</kbd> · Mausrad</dt><dd>Zeitleiste vergrößern / verkleinern; Umschalt+Mausrad verschiebt</dd>
    <dt><kbd>/</kbd> · <kbd>Strg</kbd>+<kbd>F</kbd></dt><dd>suchen; <kbd>Enter</kbd> nächster Treffer, <kbd>Umschalt</kbd>+<kbd>Enter</kbd> voriger</dd>
    ${contextCount ? "<dt><kbd>C</kbd></dt><dd>Kontext zeigen / schließen</dd>" : ""}
    <dt><kbd>Esc</kbd></dt><dd>Suche leeren, Fenster schließen, Vollbild verlassen</dd>
  </dl></div>
</dialog>`
}

<script type="application/json" id="feldspur-daten">${json}</script>`;
  return {
    title,
    css: options.app ? VIEWER_CSS : `${formatFontCSS()}\n${VIEWER_CSS}`,
    body,
    images: lazy ?? [],
    origins: options.app ? sessionTranscript.entries.map((entry) => entry.origin ?? null) : [],
  };
}
