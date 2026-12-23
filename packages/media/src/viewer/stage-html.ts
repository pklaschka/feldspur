/**
 * The left half of the viewer's page (`html.ts`) as HTML: title, video, playback bar and timeline. The IDs are the
 * interface to `runtime.ts` and `style.ts`.
 */
import { toPlainDateString, toPlainTimeString } from "@feldspur/core/time";
import type { SessionTranscript } from "../session-transcript.ts";
import { ICON, escapeHtml, formatKeyTooltipAttributes, formatSvg } from "./html-parts.ts";
import { formatDisplayDate, formatDisplayDay } from "./viewer-data.ts";
import type { ViewerOptions } from "./viewer-options.ts";

/** The app icon for the title bar, embedded as a drawing (the page must not load an image file). */
const SYMBOL = `<svg class="symbol" viewBox="64 64 896 896" role="img" aria-label="Feldspur"><defs><linearGradient id="symbol-background" x1="0" y1="0" x2="0.6" y2="1"><stop offset="0" stop-color="#e6ab68"/><stop offset="1" stop-color="#bf5f34"/></linearGradient><linearGradient id="symbol-paper" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fdf6e9"/><stop offset="1" stop-color="#f3e5cc"/></linearGradient></defs><rect x="64" y="64" width="896" height="896" rx="200" fill="url(#symbol-background)"/><g transform="rotate(-4 512 540)"><rect x="196" y="250" width="632" height="560" rx="48" fill="#6e3218" opacity="0.28" transform="translate(8 20)"/><rect x="196" y="250" width="632" height="560" rx="48" fill="url(#symbol-paper)"/><rect x="262" y="368" width="330" height="72" rx="36" fill="#7f8f5a"/><rect x="404" y="494" width="358" height="72" rx="36" fill="#d07a3e"/><rect x="300" y="620" width="250" height="72" rx="36" fill="#a8452c"/></g><line x1="522" y1="222" x2="522" y2="840" stroke="#3a281d" stroke-width="30" stroke-linecap="round"/><path d="M522 218 L 700 270 L 522 322 Z" fill="#3a281d" stroke="#3a281d" stroke-width="22" stroke-linejoin="round"/></svg>`;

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
    return `${formatDisplayDay(moment)}\u00a0${plainTimeString}`;
  };
  return moments.map(formatMoment).join(" – ");
}

/** Title, day and place of the session above the video. */
function formatStageTitleHtml({ header }: SessionTranscript): string {
  const subtitle = [formatDisplayDate(header.date), header.place].filter(Boolean).join(" · ");
  return `    <header class="title">
      ${SYMBOL}
      <h1>${escapeHtml(header.title)}</h1>
      <span class="subtitle">${escapeHtml(subtitle)}</span>
      <span class="grow"></span>
      <span class="wordmark" aria-hidden="true">Feldspur</span>
    </header>`;
}

/** The montage video, and what stands in its place when it does not lie beside the file. */
function formatVideoHtml(mediaFileName: string, isApp: boolean): string {
  return `    <div class="video" id="video" data-playing="false">
      ${isApp ? '<div id="video-element"></div>' : `<video id="video-element" src="${escapeHtml(encodeURIComponent(mediaFileName))}" preload="metadata" playsinline></video>`}
      <div class="video-play" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M4.5 2.5v11l9-5.5z"/></svg></div>
      <div class="video-missing">
        <b>Das Montagevideo liegt nicht neben dieser Datei.</b>
        <p>Erwartet wird <code>${escapeHtml(mediaFileName)}</code> im selben Ordner. Das Einsatztranskript rechts lässt sich auch ohne Video lesen.</p>
        <button class="button line" type="button" id="pick-video">Videodatei wählen…</button>
      </div>
    </div>`;
}

/** The bar with the controls of the playback. */
function formatPlaybackBarHtml(isApp: boolean): string {
  return `    <div class="transport">
      <button class="play" id="play" type="button" data-viewer-action="togglePlayback" aria-label="Abspielen" ${formatKeyTooltipAttributes("Abspielen (Leertaste)", "Abspielen ", ["Leertaste"])}><svg viewBox="0 0 16 16" id="play-icon"><path d="M4.5 2.5v11l9-5.5z"/></svg></button>
      <button class="button icon" id="previous-line" type="button" data-viewer-action="showPreviousLine" aria-label="Zur vorigen Zeile" ${formatKeyTooltipAttributes("Zur vorigen Zeile (Pfeil nach oben)", "Zur vorigen Zeile ", ["↑"])}>${formatSvg("M7.5 4 3.5 8l4 4M12.5 4l-4 4 4 4")}</button>
      <button class="button icon" id="next-line" type="button" data-viewer-action="showNextLine" aria-label="Zur nächsten Zeile" ${formatKeyTooltipAttributes("Zur nächsten Zeile (Pfeil nach unten)", "Zur nächsten Zeile ", ["↓"])}>${formatSvg("m8.5 4 4 4-4 4M3.5 4l4 4-4 4")}</button>
      <div class="current-position"><input class="tabular-digits" id="current-plain-time" type="text" inputmode="numeric" size="8" maxlength="8" autocomplete="off" spellcheck="false" data-viewer-action="focusPlainTime" aria-label="Uhrzeit" ${formatKeyTooltipAttributes("Uhrzeit tippen, etwa 1305, dann Enter", "Uhrzeit tippen, etwa 1305, dann ", ["Enter"])}><span class="visually-hidden" id="current-plain-time-error"></span><small>Uhrzeit</small><span class="tabular-digits" id="current-video-position"><span class="wide-only">Video </span><span id="current-video-time"></span><span class="wide-only" id="video-duration"></span></span></div>
      <button class="button icon" id="copy" type="button"${isApp ? " hidden" : ""} aria-label="Stelle kopieren" title="Stelle kopieren (Uhrzeit, Zeitmarke, Montage-ID)">${formatSvg("M5.5 5.5V3.8a1.3 1.3 0 0 1 1.3-1.3h5.4a1.3 1.3 0 0 1 1.3 1.3v5.4a1.3 1.3 0 0 1-1.3 1.3h-1.7M3.8 5.5h5.4a1.3 1.3 0 0 1 1.3 1.3v5.4a1.3 1.3 0 0 1-1.3 1.3H3.8a1.3 1.3 0 0 1-1.3-1.3V6.8a1.3 1.3 0 0 1 1.3-1.3Z")}</button>
      <button class="button only-narrow" id="tracks-button" type="button" aria-expanded="false">${formatSvg(ICON.audio!)}<span class="narrow-hidden">Tonspuren</span></button>
      <button class="button tabular-digits" id="rate" type="button" ${formatKeyTooltipAttributes("Tempo (F7 langsamer, Umschalt+F7 schneller)", "Tempo: ", ["F7"], " langsamer, ", ["Umschalt", "F7"], " schneller")}><span class="narrow-hidden">Tempo </span><span id="rate-value">1,0×</span></button>
      <span class="volume">
        <button class="button icon" id="mute" type="button" data-viewer-action="toggleMute" aria-label="Ton aus" aria-pressed="false" ${formatKeyTooltipAttributes("Ton aus (M)", "Ton aus ", ["M"])}>${formatSvg("M2.5 6.2h2.3L8.2 3.5v9L4.8 9.8H2.5ZM10.6 5.8a3.2 3.2 0 0 1 0 4.4M12.4 4a5.8 5.8 0 0 1 0 8")}</button>
        <input type="range" id="volume" min="0" max="100" value="100" aria-label="Lautstärke" title="Lautstärke">
      </span>
      <button class="button icon" id="fullscreen" type="button"${isApp ? " hidden" : ""} aria-label="Vollbild" ${formatKeyTooltipAttributes("Vollbild (F, Doppelklick ins Video)", "Vollbild ", ["F"], " oder Doppelklick ins Video")}>${formatSvg("M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10", "svg-icon fullscreen-on-icon")}${formatSvg("M6 2.5V6H2.5M13.5 6H10V2.5M10 13.5V10h3.5M2.5 10H6v3.5", "svg-icon fullscreen-off-icon")}</button>
      ${isApp ? '<button class="button line" id="all-keys-button" type="button"><span class="button-text">Alle Tasten</span> <kbd>F1</kbd></button>' : ""}
    </div>`;
}

/** Which device tracks are heard (filled by the script), with the way back to all of them. */
const MIX_STATE_HTML = `<span id="mix-state"></span><span class="grow"></span><button class="button small" id="mix-reset" type="button" style="visibility:hidden">Alle hören</button>`;

/** The timeline's first row: the zoom buttons, the time range of the session and the ruler. */
function formatTimelineRulerHtml({ plan }: SessionTranscript, isApp: boolean): string {
  return `      <div class="timeline-row ruler"><div class="timeline-label"><div class="zoom" role="group" aria-label="Ausschnitt der Zeitleiste"><button class="button small line" id="zoom-out" type="button" data-viewer-action="zoomOut" ${isApp ? 'aria-label="Zeitachse verkleinern" title="Zeitachse verkleinern"' : `aria-label="Zeitleiste verkleinern" ${formatKeyTooltipAttributes("Verkleinern (−, Mausrad über der Zeitleiste; Umschalt+Mausrad verschiebt)", "Verkleinern ", ["−"], " oder Mausrad über der Zeitleiste; ", ["Umschalt"], " + Mausrad verschiebt")}`}>${formatSvg("M3.5 8h9")}</button><button class="button small line" id="zoom-in" type="button" data-viewer-action="zoomIn" ${isApp ? 'aria-label="Zeitachse vergrößern" title="Zeitachse vergrößern"' : `aria-label="Zeitleiste vergrößern" ${formatKeyTooltipAttributes("Vergrößern (+, Mausrad über der Zeitleiste; Umschalt+Mausrad verschiebt)", "Vergrößern ", ["+"], " oder Mausrad über der Zeitleiste; ", ["Umschalt"], " + Mausrad verschiebt")}`}>${formatSvg("M3.5 8h9M8 3.5v9")}</button><button class="button small" id="zoom-all" type="button" title="Ganzen Einsatz zeigen">Alles<span class="zoom-level tabular-digits" id="zoom-level"></span></button><span class="session-range tabular-digits" id="session-range" title="Anfang und Ende des Einsatzes">${formatSessionRange(plan.segments)}</span></div></div><div class="timeline-track" id="ruler" title="Ziehen verschiebt den Ausschnitt"></div></div>`;
}

/** The heading of the device tracks, with the button that grants them one by one. */
function formatLanesHeaderHtml(isApp: boolean): string {
  return `      <div class="timeline-row lanes-header" id="lanes-header"${isApp ? " hidden" : ""}><div class="timeline-label"><span class="caption">Tonspuren</span></div><div class="timeline-label">${isApp ? "" : MIX_STATE_HTML}<button class="button small line track-control-button" id="track-control-button" type="button" aria-haspopup="dialog" hidden><svg class="svg-icon mix-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11M8 2.5v11M12 2.5v11M2.6 5.5h2.8M6.6 10h2.8M10.6 7h2.8"/></svg><svg class="svg-icon ok" viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7"/></svg><span id="track-control-button-label">Erweiterte Tonspurkontrolle</span></button></div></div>`;
}

/** The timeline: ruler, episodes, device tracks, photos and diary. The script fills the tracks. */
function formatTimelineHtml(sessionTranscript: SessionTranscript, isApp: boolean): string {
  return `    <div class="timeline" id="timeline" data-zoom="1">
      <div class="grid" id="grid" aria-hidden="true"></div>
${formatTimelineRulerHtml(sessionTranscript, isApp)}
      <div class="timeline-row episodes"><div class="timeline-label">${sessionTranscript.episodes ? '<span class="kind-badge episode-badge" aria-hidden="true">E</span>' : ""}<span class="caption">${sessionTranscript.episodes ? "Episoden" : "Montage"}</span></div><div class="timeline-track"><div class="zoom-clip"><div class="zoom-inner" id="episodes"></div></div><input type="range" id="seek" min="0" step="1" aria-label="Stelle im Video"><div class="focusring"></div></div></div>
${formatLanesHeaderHtml(isApp)}
      <div id="lanes" style="display:contents"></div>
      <div class="timeline-row marks"><div class="timeline-label"><span class="caption">Fotos und Tagebuch</span></div><div class="timeline-track"><div class="zoom-inner" id="marks"></div></div></div>
      <div class="track-control-remembered" role="status"><span><b>Einzelspuren:</b> Der Browser kennt das Video von letztem Mal und fragt nur kurz nach.</span><button class="button small line" id="track-control-allow-again" type="button">Erneut freigeben</button></div>
      <div class="playhead" id="playhead"><i></i><svg viewBox="0 0 14 11" aria-hidden="true"><path d="M1 0.6 13 4.4 1 8.4Z" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg></div>
      <div class="tooltip tabular-digits" id="tooltip"></div>
    </div>`;
}

/** What the marks of the timeline mean. */
function formatTimelineLegendHtml(sessionTranscript: SessionTranscript, isApp: boolean): string {
  const hasDiaryEntryReferredRanges = sessionTranscript.entries.some((entry) => entry.referredRangeMontageMs);
  return `    <div class="timeline-legend"><span><i class="legend-photo"></i>Foto</span><span><i class="legend-diary"></i>Tagebuch</span><span id="hit-legend" hidden><i class="legend-hit"></i>Treffer</span><span><i class="legend-gap"></i>Zwischenzeit</span>${hasDiaryEntryReferredRanges ? '<span><i class="legend-diary-entry-referred-range"></i>Zeit, auf die sich ein Tagebucheintrag bezieht</span>' : ""}${isApp ? `<span class="legend-mix">${MIX_STATE_HTML}</span>` : ""}</div>`;
}

/** The facts of the session below the timeline, as label and value. */
function formatFactsHtml(facts: readonly (readonly [string, string])[]): string {
  return `    <dl class="facts" id="facts">${facts.map(([label, value]) => `<dt>${escapeHtml(label)}</dt><dd${label === "Montage" ? ' class="tabular-digits"' : ""}>${escapeHtml(value)}</dd>`).join("")}</dl>`;
}

/**
 * The stage: the video with its controls, the timeline and the facts of the session.
 *
 * @param facts Details of the session as label and value (`getFacts` in `html.ts`).
 */
export function formatStageHtml(
  sessionTranscript: SessionTranscript,
  options: Pick<ViewerOptions, "app" | "mediaFileName">,
  facts: readonly (readonly [string, string])[],
): string {
  const isApp = options.app ?? false;
  return `  <section class="stage" id="stage" data-tracks="closed" aria-label="Montagevideo">
    <div class="video-stage" id="video-stage">
${formatStageTitleHtml(sessionTranscript)}

${formatVideoHtml(options.mediaFileName, isApp)}

${formatPlaybackBarHtml(isApp)}
    </div>

    <div class="controls">
    <p class="warn-bar" id="warn" role="status" hidden>${formatSvg("M8 2.5 14 13H2ZM8 6.5v3M8 11.3h.01")}<span id="warn-text"></span></p>
${formatTimelineHtml(sessionTranscript, isApp)}
${formatTimelineLegendHtml(sessionTranscript, isApp)}
${formatFactsHtml(facts)}
    </div>
  </section>`;
}
