/**
 * Viewer (issue #122): an HTML file next to the montage video. It shows the session transcript in sync with the video,
 * with images, context, timeline and on request the device tracks individually.
 *
 * The session transcript is in the file as finished HTML (readable and printable even without script); the script only
 * attaches behaviour. Everything is embedded (fonts, images, script), nothing is loaded later. The file must run in
 * every current browser, not only in Chromium (see AGENTS.md).
 *
 * Context: export of a session. `export-writers.ts` calls
 * `formatSessionTranscriptHtml` when montage video and viewer are chosen, and writes the result as .html next to the
 * video; the basis is the same session transcript (`SessionTranscript`, `packages/media/src/documents/session-transcript.ts`) as
 * for the .docx. This file runs in Node (main process) and builds the page; in the browser only what `getViewerScript`
 * embeds runs: `runtime.ts` (behaviour), `mp4-audio.ts` (reading audio tracks) and `tooltips.ts`. Look: `style.ts` (the
 * same rules as in the app's room “Vorschau”), fonts: `fonts.ts`. The pieces: stage with video and timeline
 * (`stage-html.ts`), session transcript (`sheet-html.ts`) with its lines (`session-transcript-entry-html.ts`), context
 * (`context-html.ts`), dialogs (`dialogs-html.ts`), data for the script (`viewer-data.ts`). Described for researchers
 * in `handbuch/bausteine/_handbuch-ausgeben.qmd` (section “Viewer (.html)”).
 */
import { formatDate } from "@feldspur/core/time";
import { MONTAGE_MODE_EXPLANATIONS } from "../montage/montage-mode-explanation.ts";
import {
  type ImageRef,
  type SessionTranscript,
  type SessionTranscriptEntryOrigin,
} from "../documents/session-transcript.ts";
import { formatContextColumnHtml, getContextItemTargetByKey } from "./context-html.ts";
import { formatDialogsHtml } from "./dialogs-html.ts";
import { VIEWER_FONTS } from "./fonts.ts";
import { escapeHtml } from "./html-parts.ts";
import { readMp4Audio } from "./mp4-audio.ts";
import { runViewer } from "./runtime.ts";
import { formatSessionTranscriptEntriesHtml } from "./session-transcript-entry-html.ts";
import { formatSheetHtml } from "./sheet-html.ts";
import { formatStageHtml, formatViewerHeadHtml } from "./stage-html.ts";
import { VIEWER_CSS, STANDALONE_VIEWER_TOKENS_CSS } from "./style.ts";
import { attachTooltips } from "./tooltips.ts";
import { OUTPUT_LOCALE } from "../output-locale.ts";
import { formatSessionDate, getViewerData } from "./viewer-data.ts";
import type { ViewerOptions } from "./viewer-options.ts";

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

/** Content-Security-Policy: no network access, only embedded content and the video next to it. */
export const VIEWER_CSP =
  "default-src 'none'; img-src data: blob:; media-src 'self' file: blob: data:; style-src 'unsafe-inline'; " +
  "script-src 'unsafe-inline'; font-src data:; base-uri 'none'; form-action 'none'";

/**
 * The whole page: head with CSS and fonts, video, control bar and timeline on the left, the
 * session transcript on the right, plus context window and dialogs, data and script at the end. The IDs in the skeleton
 * are the interface to `packages/media/src/viewer/runtime.ts` (`getElement("…")` there) and `style.ts`.
 */
export function formatSessionTranscriptHtml(sessionTranscript: SessionTranscript, options: ViewerOptions): string {
  const parts = getViewerParts(sessionTranscript, options);
  return `<!doctype html>
<html lang="de" data-viewer-variant="standalone">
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
 * The script: helper functions as source text, without references to the outside (see runtime.ts).
 * `runViewer` gets `readMp4Audio` as an argument, because there is no shared module in the browser.
 */
export function getViewerScript(): string {
  const script = `"use strict";\n(${attachTooltips.toString()})();\n(${runViewer.toString()})(${readMp4Audio.toString()});`;
  // A “</script” in the source text would end the script element.
  return script.replace(/<\/(script)/gi, "<\\/$1");
}

/**
 * The page in parts. The HTML file joins them with the script; the app (`options.app`) loads them into its room
 * “Vorschau” (preview) and calls `runViewer` itself.
 */
export function getViewerParts(sessionTranscript: SessionTranscript, options: ViewerOptions): ViewerParts {
  const { header, context: contextItems } = sessionTranscript;
  const isApp = options.app ?? false;
  const imageRefsToLoad: ImageRef[] = [];
  const contextItemTargetByKey = getContextItemTargetByKey(contextItems);
  const facts = getFacts(sessionTranscript, options);
  const entriesHtml = formatSessionTranscriptEntriesHtml({
    sessionTranscript,
    stills: options.stills,
    contextItemTargetByKey,
    app: isApp
      ? {
          imageRefsToLoad,
          uncertainPlacementSourceIds: options.uncertainPlacementSourceIds ?? new Set(),
          diaryEntryLabelById: options.diaryEntryLabelById ?? new Map(),
        }
      : null,
  });
  // After the lines: the images of the context items are numbered on from theirs.
  const contextColumnHtml = formatContextColumnHtml({
    sessionTranscript,
    contextItemTargetByKey,
    contextStills: options.contextStills ?? new Map(),
    app: isApp ? { imageRefsToLoad } : null,
  });
  const meta = getMeta(sessionTranscript, facts, isApp);
  // Escape “<”: a “</script” in title or file names would otherwise end the data element prematurely.
  const json = JSON.stringify(getViewerData(sessionTranscript, options)).replace(/</g, "\\u003c");
  const body = `${isApp ? "" : `${formatViewerHeadHtml(sessionTranscript)}\n`}<div class="app" id="app" data-context="closed" data-video="ok" data-track-control="${isApp ? "free" : "mix"}">

${formatStageHtml(sessionTranscript, options, facts)}

${formatSheetHtml({ entriesHtml, meta, contextCount: contextItems.length, isApp })}

${contextColumnHtml}
</div>

${formatDialogsHtml({ mediaFileName: options.mediaFileName, hasContext: contextItems.length > 0, hasEpisodes: Boolean(sessionTranscript.episodes), isApp })}

<script type="application/json" id="feldspur-daten">${json}</script>`;
  return {
    title: `${header.title} · ${formatDate(header.date, OUTPUT_LOCALE)} – Einsatztranskript mit Video`,
    css: isApp ? VIEWER_CSS : `${formatFontCSS()}\n${STANDALONE_VIEWER_TOKENS_CSS}\n${VIEWER_CSS}`,
    body,
    images: imageRefsToLoad,
    origins: isApp ? sessionTranscript.entries.map((entry) => entry.origin ?? null) : [],
  };
}

/** `@font-face` rules with the fonts from `packages/media/src/viewer/fonts.ts` as `data:` addresses. */
function formatFontCSS(): string {
  return VIEWER_FONTS.map(
    (font) =>
      `@font-face{font-family:"${font.family}";font-weight:${font.weight};font-style:${font.style};font-display:swap;src:url(data:font/woff2;base64,${font.woff2}) format("woff2")}`,
  ).join("\n");
}

/** The facts of the session as label and value, as they stand below the timeline. */
function getFacts(
  { header, plan }: SessionTranscript,
  { app: isApp, mediaFileName }: ViewerOptions,
): [string, string][] {
  const { montageId, montageModeLabel } = header;
  const montageIdHint = "im Bild stehen die ersten beiden Blöcke";
  const facts: [string, string][] = [
    ["Forschende", header.researchers.join(", ")],
    ["Referenzuhr", header.reference ?? ""],
    ["Mediendatei", isApp ? "" : mediaFileName],
    [
      "Montage",
      isApp
        ? `${montageId} · ${montageModeLabel} · ${montageIdHint}`
        : // Whoever only has the file does not know the words of Feldspur.
          `${montageId} (${montageIdHint}) · ${montageModeLabel} (${MONTAGE_MODE_EXPLANATIONS[plan.montageMode]})`,
    ],
    ["Quellen", header.sources.join(", ")],
    ...Object.entries(header.extra).filter(([label]) => label.trim()),
  ];
  return [...facts.filter(([, value]) => value.trim()), ...(header.dataset ?? [])];
}

/** What stands above the first line, one sentence each: day and facts. */
function getMeta({ header }: SessionTranscript, facts: readonly [string, string][], isApp: boolean): string[] {
  const { place, contextCount } = header;
  const dateAndPlace = [formatSessionDate(header), place].filter(Boolean).join(", ");
  return [
    dateAndPlace && `Feldtag: ${dateAndPlace}`,
    ...facts.map(([label, value]) => `${label}: ${value}`),
    contextCount
      ? `Kontext: ${contextCount} ${contextCount === 1 ? "Stück" : "Stücke"} ohne Zeitmarke, unter „Kontext“.`
      : "",
    isApp
      ? "Das ist eine Vorschau aus den Originalen. Zitiert wird aus der Ausgabe: Erst sie hält diesen Stand fest."
      : "",
  ].filter(Boolean);
}
