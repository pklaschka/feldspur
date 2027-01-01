/**
 * The dialogs of the viewer's page (`html.ts`) as HTML: the enlarged picture, the wizard that grants the device tracks
 * one by one, and the list of the keys. The IDs are the interface to `runtime.ts` and `style.ts`.
 */
import { CLOSE_ICON, ICON, escapeHtml, formatSvg } from "./html-parts.ts";

/**
 * One row of the key overview, as HTML: the keys and what they do. Each part of the keys is kept on one line, together
 * with the “oder” before it and the comma after it.
 */
type KeyboardShortcut = readonly [keyPartsHtml: readonly string[], actionHtml: string];

/** The enlarged picture. */
const LIGHTBOX_HTML = `<dialog id="lightbox" aria-labelledby="lightbox-heading">
  <div class="dialog-header"><h2 id="lightbox-heading"></h2><button class="button icon" type="button" data-close aria-label="Schließen">${CLOSE_ICON}</button></div>
  <figure class="dialog-body" style="margin:0"><div class="big" id="lightbox-image"></div><figcaption id="lightbox-caption"></figcaption></figure>
  <p class="visually-hidden" id="lightbox-status" role="status"></p>
</dialog>`;

/** The key Shift, pressed together with the key after it. */
const SHIFT_KEY_HTML = "<kbd>Umschalt</kbd>";

/** All dialogs of the page, closed. */
export function formatDialogsHtml(input: {
  mediaFileName: string;
  hasContext: boolean;
  hasEpisodes: boolean;
  isApp: boolean;
}): string {
  return `${LIGHTBOX_HTML}

${formatTrackControlHtml(input.mediaFileName)}

${input.isApp ? "" : formatKeyboardShortcutsHtml(input)}`;
}

/** The wizard “Erweiterte Tonspurkontrolle”. */
function formatTrackControlHtml(mediaFileName: string): string {
  return `<dialog id="track-control" class="wizard" data-at="1" aria-labelledby="track-control-heading">
  <div class="wizard-header">
    <div class="row"><h2 id="track-control-heading">Erweiterte Tonspurkontrolle</h2><button class="button icon" type="button" data-close aria-label="Schließen">${CLOSE_ICON}</button></div>
    <ol class="steps" id="track-control-steps"><li>Worum es geht</li><li>Video freigeben</li><li>Einzelspuren hören</li></ol>
  </div>

${formatTrackControlPurposeHtml()}

${formatTrackControlGrantHtml(mediaFileName)}

${formatTrackControlDoneHtml()}
</dialog>`;
}

/** First step of the wizard: what it is about. */
function formatTrackControlPurposeHtml(): string {
  return `  <div class="wizard-body" data-step="1">
    <p class="lead">Zu hören ist die Mischung aller Geräte. Im Montagevideo liegt dahinter für jedes Gerät eine eigene Tonspur.</p>
    <ul class="gains">
      <li style="--kind-color:var(--kind-audio)"><span class="gain-icon">${formatSvg(ICON.audio!)}</span><p><b>Jedes Gerät einzeln hören</b><span>Etwa das Handy, wenn eine Stelle im Rekorder untergeht.</span></p></li>
      <li><span class="gain-icon tabular-digits">S·M</span><p><b>Stumm und solo schalten</b><span>An jeder Gerätespur der Zeitleiste: S nur diese Spur, M stumm.</span></p></li>
      <li style="--kind-color:var(--kind-video)"><span class="gain-icon">${formatSvg("M2 12.5h12M3.5 10V6.5M6.5 10V4M9.5 10V7.5M12.5 10V5")}</span><p><b>Sehen, welches Gerät gerade zu hören ist</b><span>Stumme Spuren sind in der Zeitleiste grau und durchgestrichen.</span></p></li>
    </ul>
    <div class="why" id="track-control-why">
      <p><b>Warum ein Extra-Schritt?</b> <span data-for-browser="other">Chrome und Firefox spielen aus einer Videodatei von sich aus nur die erste Tonspur, die Mischung. Für die übrigen muss der Browser die Datei selbst lesen dürfen, und das erlaubt er nur nach einer ausdrücklichen Freigabe.</span><span data-for-browser="safari" hidden>Safari spielt aus einer Videodatei immer nur eine Tonspur: ein Gerät allein oder die Mischung aller Geräte. Für mehrere, aber nicht alle Geräte zugleich muss diese Seite die Datei selbst lesen dürfen, und das erlaubt Safari nur nach einer ausdrücklichen Freigabe.</span></p>
      <p class="privacy"><svg class="svg-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 7.5h8a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1ZM5.5 7.5V5.2a2.5 2.5 0 0 1 5 0v2.3"/></svg><span><b>Nichts verlässt diesen Rechner.</b> Diese Seite hat keinen Netzzugang. Das Video wird nur hier im Browser gelesen, nicht kopiert und nicht hochgeladen.</span></p>
    </div>
    <p class="wizard-error" id="track-control-unsupported" hidden>${formatSvg("M8 2.5 14 13H2ZM8 6.5v3M8 11.3h.01")}<span>Dieser Browser kann Tonspuren nicht einzeln abspielen. Es bleibt bei der Mischung. Aktuelle Fassungen von Chrome, Edge, Firefox und Safari können es.</span></p>
  </div>
  <div class="wizard-footer" data-step="1"><button class="button" type="button" data-close>Nicht jetzt</button><span class="grow"></span><button class="button fill" type="button" id="track-control-next">Weiter</button></div>`;
}

/** Second step: the browser may read the video file. */
function formatTrackControlGrantHtml(mediaFileName: string): string {
  return `  <div class="wizard-body" data-step="2">
    <p class="lead">Das Montagevideo liegt im selben Ordner wie diese Datei.</p>
    <div class="drop" id="track-control-drop-zone">
      <svg class="file" viewBox="150 50 710 930" aria-hidden="true"><path d="M232 64H640L840 264V900a60 60 0 0 1-60 60H232a60 60 0 0 1-60-60V124a60 60 0 0 1 60-60Z" fill="#fdf6e9" stroke="#c9a77d" stroke-width="14"/><path d="M172 808h668v92a60 60 0 0 1-60 60H232a60 60 0 0 1-60-60Z" fill="#3a281d"/><path d="M172 808h200v152H232a60 60 0 0 1-60-60Z" fill="#a4441f"/><path d="M640 64V214a50 50 0 0 0 50 50H840Z" fill="#e3c9a8" stroke="#c9a77d" stroke-width="14" stroke-linejoin="round"/><path d="M420 400v250l210-125Z" fill="#3a281d" stroke="#3a281d" stroke-width="30" stroke-linejoin="round"/></svg>
      <code>${escapeHtml(mediaFileName)}</code>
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
    <p class="hint" data-for-browser="other">Chrome und Edge merken sich die Freigabe und fragen beim nächsten Öffnen nur kurz nach. Safari braucht sie nur, um mehrere, aber nicht alle Geräte zugleich abzuspielen.</p>
    <p class="hint" data-for-browser="safari" hidden>Safari merkt sich die Freigabe nicht: Sie gilt, bis du diese Seite schließt. Ohne sie spielt Safari ein Gerät allein oder alle zusammen.</p>
  </div>
  <div class="wizard-footer" data-step="2"><button class="button" type="button" id="track-control-previous">Zurück</button><span class="grow"></span><button class="button" type="button" id="track-control-without-video" hidden>Ohne Freigabe weiter</button></div>`;
}

/** Third step: how the device tracks are heard now. */
function formatTrackControlDoneHtml(): string {
  return `  <div class="wizard-body" data-step="3">
    <div class="done-top"><span class="ok"><svg class="svg-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7"/></svg></span><div><h3 id="track-control-done-heading">Die Einzelspuren sind frei</h3><p class="hint" id="track-control-found"></p></div></div>
    <dl class="howto">
      <dt><span class="track-button solo" aria-hidden="true">S</span></dt><dd>Nur diese Spur hören. <span id="track-control-several-solo">Mehrere S ergeben eine eigene Auswahl.</span></dd>
      <dt><span class="track-button mute" aria-hidden="true">M</span></dt><dd>Diese Spur stumm schalten.</dd>
      <dt><kbd>1</kbd> … <kbd>9</kbd></dt><dd>Nur diese Tonspur, <kbd>0</kbd> oder „Alle hören“ bringt die Mischung zurück.</dd>
    </dl>
    <p class="hint">S und M stehen jetzt an den Gerätespuren unter dem Video. <span id="track-control-limits"></span></p>
  </div>
  <div class="wizard-footer" data-step="3"><button class="button" type="button" id="track-control-grant" hidden>Video freigeben…</button><span class="grow"></span><button class="button fill" type="button" data-close>Fertig</button></div>`;
}

/** The keys of the viewer in groups, in two columns. The app shows its own sheet “Alle Tasten” instead. */
function formatKeyboardShortcutsHtml(input: { hasContext: boolean; hasEpisodes: boolean }): string {
  return `<dialog id="keyboard-shortcuts" aria-labelledby="keyboard-shortcuts-heading">
  <div class="dialog-header"><h2 id="keyboard-shortcuts-heading">Tastenkürzel</h2><button class="button icon" type="button" data-close aria-label="Schließen">${CLOSE_ICON}</button></div>
  <div class="dialog-body keyboard-shortcut-columns">
    <div>
${formatPlaybackShortcutsHtml(input.hasEpisodes)}
${formatSoundShortcutsHtml()}
    </div>
    <div>
${formatViewShortcutsHtml(input.hasContext)}
${formatTextShortcutsHtml()}
    </div>
  </div>
</dialog>`;
}

/** The group “Abspielen und springen”: the keys that play, go to another time and change the speed. */
function formatPlaybackShortcutsHtml(hasEpisodes: boolean): string {
  const episodeShortcuts: KeyboardShortcut[] = hasEpisodes
    ? [[["<kbd>N</kbd>,", `${SHIFT_KEY_HTML} <kbd>N</kbd>`], "Nächste, vorige Episode"]]
    : [];
  return formatShortcutGroupHtml("Abspielen und springen", [
    [["<kbd>Leertaste</kbd>", "oder <kbd>K</kbd>"], "Abspielen oder anhalten"],
    [["<kbd>←</kbd>,", "<kbd>→</kbd>", "oder <kbd>F8</kbd>, <kbd>F9</kbd>"], "5 s zurück, vor"],
    [["<kbd>J</kbd>,", "<kbd>L</kbd>"], "30 s zurück, vor"],
    [["<kbd>↑</kbd>,", "<kbd>↓</kbd>"], "Zur Zeile davor, danach. Auch mit den Knöpfen « »"],
    [["<kbd>G</kbd>"], "Zu einer Uhrzeit springen, etwa 1305, dann <kbd>Enter</kbd>"],
    ...episodeShortcuts,
    [["<kbd>F7</kbd>,", `${SHIFT_KEY_HTML} <kbd>F7</kbd>`], "Langsamer, schneller"],
  ]);
}

/** The group “Ton”: the keys that mute tracks or play only one of them. */
function formatSoundShortcutsHtml(): string {
  return formatShortcutGroupHtml("Ton", [
    [["<kbd>M</kbd>"], "Ton aus, an"],
    [["<kbd>S</kbd>,", "<kbd>M</kbd>"], "Mit dem Zeiger über einer Gerätespur: nur diese Spur hören, diese Spur stumm"],
    [["<kbd>1</kbd> … <kbd>9</kbd>"], "Nur diese Tonspur hören, nach der Freigabe der Einzelspuren"],
    [["<kbd>0</kbd>"], "Wieder alle Tonspuren hören"],
  ]);
}

/** The group “Ansicht”: the keys for full screen, the scale of the timeline and the context, and Esc. */
function formatViewShortcutsHtml(hasContext: boolean): string {
  const contextShortcuts: KeyboardShortcut[] = hasContext ? [[["<kbd>C</kbd>"], "Kontext zeigen, schließen"]] : [];
  return formatShortcutGroupHtml("Ansicht", [
    [["<kbd>F</kbd>"], "Vollbild an, aus. Auch mit Doppelklick ins Video"],
    [["<kbd>+</kbd>,", "<kbd>−</kbd>", "oder Mausrad"], "Zeitleiste vergrößern, verkleinern"],
    [[`${SHIFT_KEY_HTML} Mausrad`], "Zeitleiste verschieben. Auch durch Ziehen mit der mittleren Maustaste"],
    ...contextShortcuts,
    [["<kbd>Esc</kbd>"], "Suche leeren, Fenster schließen, Vollbild verlassen"],
  ]);
}

/**
 * The group “Text und Suche”: the keys that make the session transcript follow the playback and search it. The script
 * puts ⌘ into `search-modifier-key` on a Mac.
 */
function formatTextShortcutsHtml(): string {
  return formatShortcutGroupHtml("Text und Suche", [
    [["<kbd>T</kbd>"], "Text läuft mit: an, aus"],
    [["<kbd>/</kbd>", 'oder <kbd id="search-modifier-key">Strg</kbd> <kbd>F</kbd>'], "Suchen"],
    [["<kbd>Enter</kbd>,", `${SHIFT_KEY_HTML} <kbd>Enter</kbd>`], "In der Suche: nächster, voriger Treffer"],
  ]);
}

/** A group of keys under its heading. */
function formatShortcutGroupHtml(heading: string, shortcuts: readonly KeyboardShortcut[]): string {
  const rowsHtml = shortcuts.map(formatShortcutRowHtml).join("\n        ");
  return `      <section>
        <h3>${heading}</h3>
        <dl>
        ${rowsHtml}
        </dl>
      </section>`;
}

/** A row of the key overview. */
function formatShortcutRowHtml([keyPartsHtml, actionHtml]: KeyboardShortcut): string {
  const keysHtml = keyPartsHtml.map((keyPartHtml) => `<span>${keyPartHtml}</span>`).join(" ");
  return `<div><dt>${keysHtml}</dt><dd>${actionHtml}</dd></div>`;
}
