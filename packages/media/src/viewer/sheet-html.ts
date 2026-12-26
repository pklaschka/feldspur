/**
 * The right half of the viewer's page (`html.ts`) as HTML: the session transcript with the bar above it. The IDs are
 * the interface to `runtime.ts` and `style.ts`.
 */
import { escapeHtml, formatKeyTooltipAttributes, formatSvg } from "./html-parts.ts";

const SEARCH_ICON = formatSvg("M10.5 10.5 14 14M11.5 7a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0Z");

/** What the sheet of the session transcript shows. */
export interface SheetInput {
  /** The lines of the session transcript as HTML (`session-transcript-entry-html.ts`). */
  entriesHtml: string;
  /** Details of the session above the first line, one sentence each. */
  meta: readonly string[];
  /** Number of context items; without any there is no button for them. */
  contextCount: number;
  isApp: boolean;
}

/** How the page is read; below the details of the session, and not on paper. */
const USAGE_HINT_HTML =
  '<div class="usage-hint">Am Rand steht die Uhrzeit. Ein Klick auf eine Zeile springt zur Stelle im Video.</div>';

/** The session transcript with its bar, the notes that appear over it and the way back to the current line. */
export function formatSheetHtml({ entriesHtml, meta, contextCount, isApp }: SheetInput): string {
  return `  <main class="sheet" id="sheet" data-follows="true" aria-label="Einsatztranskript">
${formatSheetBarHtml(contextCount, isApp)}
    <div class="scroll" id="scroll" tabindex="-1">
      <p class="filtered" id="filtered" hidden><span id="filtered-text"></span> <button class="context-ref" type="button" id="show-all">alle zeigen</button></p>
      <div class="meta" id="meta"${isApp ? " hidden" : ""}>${meta.map((metaLine) => `<div>${escapeHtml(metaLine)}</div>`).join("")}${USAGE_HINT_HTML}</div>
      <ol class="transcript" id="transcript" data-line-time="plain-time">
${entriesHtml}
      </ol>
      <p class="empty" id="empty">Keine Zeile passt zu dieser Auswahl.</p>
    </div>
    <div class="toast" id="toast" role="status"></div>
    <button class="back" id="back" type="button"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3.5 8.5 8 13l4.5-4.5"/></svg>Zur aktuellen Stelle <span class="tabular-digits" id="back-text"></span></button>
  </main>`;
}

/** The bar above the session transcript: search, “läuft mit”, view, context and keys. */
function formatSheetBarHtml(contextCount: number, isApp: boolean): string {
  return `    <div class="bar">
      <h2 class="sheet-heading">Einsatztranskript</h2><span class="grow"></span><button class="button icon" id="search-button" type="button" data-viewer-action="focusSearch" aria-expanded="false" aria-controls="search" aria-label="Im Einsatztranskript suchen" ${isApp ? 'title="Im Einsatztranskript suchen"' : formatKeyTooltipAttributes("Im Einsatztranskript suchen (/)", "Im Einsatztranskript suchen ", ["/"])}>${SEARCH_ICON}</button>
      <label class="search" id="search" hidden>${SEARCH_ICON}
        <input type="search" id="search-query" placeholder="Im Text suchen" aria-label="Im Einsatztranskript suchen" autocomplete="off" spellcheck="false">
        <span class="count tabular-digits" id="search-count" aria-live="polite"></span>
      </label>
      <button class="button icon" id="search-previous" type="button" aria-label="Voriger Treffer" hidden>${formatSvg("m4 10 4-4 4 4")}</button>
      <button class="button icon" id="search-next" type="button" aria-label="Nächster Treffer" hidden>${formatSvg("m4 6 4 4 4-4")}</button>
      <button class="button switch" id="follow" type="button" role="switch" aria-checked="true" data-viewer-action="toggleFollowing" ${isApp ? 'title="Das Einsatztranskript läuft beim Abspielen mit"' : formatKeyTooltipAttributes("Text läuft mit (T)", "Text läuft mit ", ["T"])}><span class="knob" aria-hidden="true"></span><span>läuft mit</span></button>
${formatViewMenuHtml(isApp)}
      ${contextCount ? `<button class="button line" id="context-button" type="button" aria-expanded="false" aria-controls="context" data-viewer-action="toggleContext" ${isApp ? 'title="Kontextstücke daneben ein- oder ausblenden"' : formatKeyTooltipAttributes("Kontext (C)", "Kontext ", ["C"])}><span class="context-mark" aria-hidden="true">K</span>Kontext <span class="tabular-digits">${contextCount}</span></button>` : ""}
      <button class="button icon" id="keyboard-shortcuts-button" type="button"${isApp ? " hidden" : ""} aria-label="Tastenkürzel" ${formatKeyTooltipAttributes("Tastenkürzel (?)", "Tastenkürzel ", ["?"])}><svg class="svg-icon" viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="4" width="13" height="8.5" rx="1.5"/><path d="M4 6.8h.01M6.7 6.8h.01M9.3 6.8h.01M12 6.8h.01M5 9.8h6"/></svg></button>
    </div>`;
}

/** The menu “Ansicht” (view): which lines are shown, and how. The app hides it. */
function formatViewMenuHtml(isApp: boolean): string {
  return `      <details class="menu" id="view-menu"${isApp ? " hidden" : ""}>
        <summary class="button" aria-label="Ansicht">${formatSvg("M2.5 13 6 3.5 9.5 13M3.8 9.8h4.4M11 13l1.8-5 1.7 5M11.6 11.4h2.3")}<span class="label">Ansicht</span><span class="badge tabular-digits" id="hidden-count" hidden></span></summary>
        <div class="popover">
          <fieldset><legend>Zeilen zeigen</legend><div class="kinds" id="chips"></div></fieldset>
          <fieldset><legend>Schriftgröße</legend><div class="segmented" id="font-size"><button type="button" data-value="0.9">klein</button><button type="button" data-value="1" aria-pressed="true">normal</button><button type="button" data-value="1.15">groß</button></div></fieldset>
          <fieldset><legend>Zeit am Rand</legend><div class="segmented" id="line-time-format"><button type="button" data-value="plain-time" aria-pressed="true">Uhrzeit</button><button type="button" data-value="video">Videozeit</button><button type="button" data-value="mark">#Marke#</button></div></fieldset>
          <fieldset><legend>Hell oder dunkel</legend><div class="segmented" id="theme"><button type="button" data-value="" aria-pressed="true">System</button><button type="button" data-value="light">hell</button><button type="button" data-value="dark">dunkel</button></div></fieldset>
        </div>
      </details>`;
}
