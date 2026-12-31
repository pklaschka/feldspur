/**
 * The left half of the viewer's page (`html.ts`) as HTML: title, video, playback bar and timeline. The IDs are the
 * interface to `runtime.ts` and `style.ts`.
 */
import { CLOCK_WORD_ON_SCREEN } from "../documents/clock-word.ts";
import type { SessionTranscript } from "../documents/session-transcript.ts";
import APP_ICON_SVG from "./app-icon.svg?raw";
import { ICON, escapeHtml, formatKeyTooltipAttributes, formatSvg } from "./html-parts.ts";
import { formatSessionDate, formatSessionEdges } from "./viewer-data.ts";
import type { ViewerOptions } from "./viewer-options.ts";

/** Which device tracks are heard (filled by the script), with the way back to all of them. */
const MIX_STATE_HTML = `<span id="mix-state"></span><span class="grow"></span><button class="button small" id="mix-reset" type="button" style="visibility:hidden">Alle hören</button>`;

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

/**
 * The head of the HTML file: symbol, title, day and place of the session. The file stands alone in a browser window;
 * in the app the head of the window says the same, so the skeleton there has none.
 */
export function formatViewerHeadHtml({ header }: SessionTranscript): string {
  const subtitle = [formatSessionDate(header), header.place].filter(Boolean).join(" · ");
  return `<header class="title">
  ${APP_ICON_SVG}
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
        <p>Erwartet wird <code>${escapeHtml(mediaFileName)}</code> im selben Ordner. Das Einsatztranskript lässt sich auch ohne Video lesen.</p>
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
      <div class="current-position"><span class="current-plain-time-field"><input class="tabular-digits" id="current-plain-time" type="text" inputmode="numeric" size="8" maxlength="8" autocomplete="off" spellcheck="false" data-viewer-action="focusPlainTime" aria-label="Uhrzeit" ${formatKeyTooltipAttributes("Uhrzeit tippen, etwa 1305, dann Enter", "Uhrzeit tippen, etwa 1305, dann ", ["Enter"])}><span class="visually-hidden" id="current-plain-time-error"></span><small>Uhr</small></span><span class="tabular-digits" id="current-video-position"><span class="wide-only">Video </span><span id="current-video-time"></span><span class="wide-only" id="video-duration"></span></span></div>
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

/** The timeline's first row: the zoom buttons, the time range of the session and the ruler. */
function formatTimelineRulerHtml(sessionTranscript: SessionTranscript, isApp: boolean): string {
  return `      <div class="timeline-row ruler"><div class="timeline-label"><div class="zoom" role="group" aria-label="Ausschnitt der Zeitleiste"><button class="button small line" id="zoom-out" type="button" data-viewer-action="zoomOut" ${isApp ? 'aria-label="Zeitachse verkleinern" title="Zeitachse verkleinern"' : `aria-label="Zeitleiste verkleinern" ${formatKeyTooltipAttributes("Verkleinern (−, Mausrad über der Zeitleiste; Umschalt+Mausrad verschiebt)", "Verkleinern ", ["−"], " oder Mausrad über der Zeitleiste; ", ["Umschalt"], " + Mausrad verschiebt")}`}>${formatSvg("M3.5 8h9")}</button><button class="button small line" id="zoom-in" type="button" data-viewer-action="zoomIn" ${isApp ? 'aria-label="Zeitachse vergrößern" title="Zeitachse vergrößern"' : `aria-label="Zeitleiste vergrößern" ${formatKeyTooltipAttributes("Vergrößern (+, Mausrad über der Zeitleiste; Umschalt+Mausrad verschiebt)", "Vergrößern ", ["+"], " oder Mausrad über der Zeitleiste; ", ["Umschalt"], " + Mausrad verschiebt")}`}>${formatSvg("M3.5 8h9M8 3.5v9")}</button><button class="button small" id="zoom-all" type="button" title="Ganzen Einsatz zeigen">Alles<span class="zoom-level tabular-digits" id="zoom-level"></span></button><span class="session-range tabular-digits" id="session-range" title="Anfang und Ende des Einsatzes">${formatSessionRange(sessionTranscript)}</span></div></div><div class="timeline-track" id="ruler" title="Ziehen verschiebt den Ausschnitt"></div></div>`;
}

/** “09:57 – 13:42 Uhr”: start and end of the montage as time of day; empty while nothing lies on the time axis. */
function formatSessionRange({ plan, header }: SessionTranscript): string {
  const [startText, endText] = formatSessionEdges(plan.segments, header);
  return startText && `${startText} – ${endText}${CLOCK_WORD_ON_SCREEN}`;
}

/** The heading of the device tracks, with the button that grants them one by one. */
function formatLanesHeaderHtml(isApp: boolean): string {
  return `      <div class="timeline-row lanes-header" id="lanes-header"${isApp ? " hidden" : ""}><div class="timeline-label"><span class="caption">Tonspuren</span></div><div class="timeline-label">${isApp ? "" : MIX_STATE_HTML}<button class="button small line track-control-button" id="track-control-button" type="button" aria-haspopup="dialog" hidden><svg class="svg-icon mix-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11M8 2.5v11M12 2.5v11M2.6 5.5h2.8M6.6 10h2.8M10.6 7h2.8"/></svg><svg class="svg-icon ok" viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7"/></svg><span id="track-control-button-label">Erweiterte Tonspurkontrolle</span></button></div></div>`;
}

/** What the marks of the timeline mean. */
function formatTimelineLegendHtml(sessionTranscript: SessionTranscript, isApp: boolean): string {
  const hasDiaryEntryReferredRanges = sessionTranscript.entries.some((entry) => entry.referredRangeMontageMs);
  // The app explains the word where one sets the episodes; the file stands alone.
  const gapLabel = !isApp && sessionTranscript.episodes ? "Zwischenzeit (Zeit zwischen den Episoden)" : "Zwischenzeit";
  return `    <div class="timeline-legend"><span><i class="legend-photo"></i>Foto</span><span><i class="legend-diary"></i>Tagebuch</span><span id="hit-legend" hidden><i class="legend-hit"></i>Treffer</span><span><i class="legend-gap"></i>${gapLabel}</span>${hasDiaryEntryReferredRanges ? '<span><i class="legend-diary-entry-referred-range"></i>Zeit, auf die sich ein Tagebucheintrag bezieht</span>' : ""}${isApp ? `<span class="legend-mix">${MIX_STATE_HTML}</span>` : ""}</div>`;
}

/** The facts of the session below the timeline, as label and value. */
function formatFactsHtml(facts: readonly (readonly [string, string])[]): string {
  return `    <dl class="facts" id="facts">${facts.map(([label, value]) => `<dt>${escapeHtml(label)}</dt><dd${label === "Montage" ? ' class="tabular-digits"' : ""}>${escapeHtml(value)}</dd>`).join("")}</dl>`;
}
