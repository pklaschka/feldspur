/**
 * Look of the viewer (issue #122), from the approved draft (feldspur-design/html-viewer/runde3).
 *
 * Belongs to the “Ausgeben” (export) step: `formatSessionTranscriptHtml` (`packages/media/src/viewer/html.ts`) writes
 * the CSS unchanged into the `<style>` of the viewer file; the classes and IDs are in the HTML skeleton there. The
 * script (`packages/media/src/viewer/runtime.ts`) switches states via `data-` attributes (e.g. `data-context`,
 * `data-track-control`, `data-theme`) and variables (`--font-scale`, `--zoom-offset`, `--zoom-width`, `--label-width`,
 * `--track-width`); the CSS only reacts to them. The dark colours appear twice (chosen by hand and by system setting)
 * and must stay the same. The comments in the CSS are part of the string and end up in the exported file.
 */
export const VIEWER_CSS = String.raw`
/* Feldspur-Viewer (Issue #122). Farben wie apps/desktop/src/renderer/styles/tokens.css (--rail*, --kind-*,
   --session-transcript-…-color), Ocker und Moos aus dem App-Symbol. Motiv: das App-Symbol selbst – Bahnen auf einem Blatt, die Fahne als Zeitzeiger. */
:root {
  --background: #e7ebe3; --panel: #fcfbf7; --panel-2: #f4f5ef; --sunken: #dfe4da;
  --ink: #26241f; --ink-2: #47443c; --muted: #5b5d53;
  --line: #d7dccf; --line-2: #bcc2b3;
  --accent: #a4441f; --accent-ink: #fffaf2; --accent-soft: #f3e1d3;
  --rail: #3a281d; --rail-2: #2c1e15; --rail-ink: #f5ecdf; --rail-muted: #c9b7a2; --rail-hover: #4a3427; --rail-line: #5c4636;
  --ochre: #e6ab68; --moss: #7f8f5a;
  --kind-video: #3b5d85; --kind-audio: #44692f; --good: #44692f;
  --warn: #8f5a07; --warn-soft: #f6e7c9; --bad: #a3302f;
  --session-transcript-plain-time-color: #5f6b73; --session-transcript-card-color: #5f6c71; --session-transcript-episode-color: #1d2b33; --session-transcript-start-color: #2a52be;
  --session-transcript-photo-color: #8a4fbf; --session-transcript-diary-color: #a8571f; --session-transcript-sync-color: #107a5f;
  --mark: #f6dc8c; --mark-ink: #26241f;
  --frame: #1c130e; --frame-2: #2a1c14; --frame-ink: #f5ecdf; --frame-muted: #c9b7a2;
  --print-paper: #ffffff; --grid-dot: rgb(38 36 31 / 0.11);
  --shadow: 30 32 24;
  --font-scale: 1;
  color-scheme: light;
}
:root[data-theme="dark"] {
  --background: #1a1815; --panel: #23201c; --panel-2: #292520; --sunken: #14120f;
  --ink: #efe8dc; --ink-2: #d0c6b6; --muted: #a59a89;
  --line: #37322b; --line-2: #4a433a;
  --accent: #e48f63; --accent-ink: #26140a; --accent-soft: #452b1d;
  --rail: #110e0b; --rail-2: #0a0806; --rail-ink: #efe6da; --rail-muted: #a59683; --rail-hover: #221b16; --rail-line: #3a2e25;
  --kind-video: #91b2da; --kind-audio: #a0c584; --good: #a0c584;
  --warn: #e8b95e; --warn-soft: #3b2e15; --bad: #f08d87;
  --session-transcript-plain-time-color: #a9b2b7; --session-transcript-card-color: #a3b0b5; --session-transcript-episode-color: #efe8dc; --session-transcript-start-color: #9fb6f2;
  --session-transcript-photo-color: #cfa6ee; --session-transcript-diary-color: #e8a672; --session-transcript-sync-color: #79cfb2;
  --mark: #6b5516; --mark-ink: #fff3cf;
  --frame: #070605; --frame-2: #1a1410;
  --print-paper: #3a342c; --grid-dot: rgb(239 232 220 / 0.07);
  --shadow: 0 0 0;
  color-scheme: dark;
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    --background: #1a1815; --panel: #23201c; --panel-2: #292520; --sunken: #14120f;
    --ink: #efe8dc; --ink-2: #d0c6b6; --muted: #a59a89;
    --line: #37322b; --line-2: #4a433a;
    --accent: #e48f63; --accent-ink: #26140a; --accent-soft: #452b1d;
    --rail: #110e0b; --rail-2: #0a0806; --rail-ink: #efe6da; --rail-muted: #a59683; --rail-hover: #221b16; --rail-line: #3a2e25;
    --kind-video: #91b2da; --kind-audio: #a0c584; --good: #a0c584;
    --warn: #e8b95e; --warn-soft: #3b2e15; --bad: #f08d87;
    --session-transcript-plain-time-color: #a9b2b7; --session-transcript-card-color: #a3b0b5; --session-transcript-episode-color: #efe8dc; --session-transcript-start-color: #9fb6f2;
    --session-transcript-photo-color: #cfa6ee; --session-transcript-diary-color: #e8a672; --session-transcript-sync-color: #79cfb2;
    --mark: #6b5516; --mark-ink: #fff3cf;
    --frame: #070605; --frame-2: #1a1410;
    --print-paper: #3a342c; --grid-dot: rgb(239 232 220 / 0.07);
    --shadow: 0 0 0;
    color-scheme: dark;
  }
}

*, *::before, *::after { box-sizing: border-box; }
[hidden] { display: none !important; }
html, body { height: 100%; margin: 0; }
body {
  background: var(--background); color: var(--ink);
  font: 400 15px/1.5 "Source Sans 3", system-ui, -apple-system, "Segoe UI", sans-serif;
  -webkit-font-smoothing: antialiased;
  accent-color: var(--accent);
  scrollbar-color: var(--line-2) transparent;
  overflow: hidden;
}
button, input, select { font: inherit; color: inherit; }
button { cursor: pointer; }
h1, h2, h3 { font-family: "Source Serif 4", Charter, Georgia, serif; font-weight: 600; margin: 0; text-wrap: balance; letter-spacing: -0.005em; }
p { margin: 0; text-wrap: pretty; }
.tabular-digits { font-variant-numeric: tabular-nums lining-nums; letter-spacing: 0.01em; }
::selection { background: var(--accent-soft); }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 3px; }
.visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
svg.svg-icon { width: 1.1em; height: 1.1em; flex: none; fill: none; stroke: currentColor; stroke-width: 1.333; stroke-linecap: round; stroke-linejoin: round; }
svg.no-shrink { flex: none; }
.context-mark { display: inline-flex; align-items: center; justify-content: center; height: 15px; min-width: 15px; padding: 0 2px; border: 1px solid currentColor; border-radius: 3px; font-size: 11px; font-weight: 600; line-height: 1; flex: none; }
.grow { flex: 1; }

.button { display: inline-flex; align-items: center; gap: 6px; min-height: 32px; padding: 4px 10px; border: 1px solid transparent; border-radius: 7px; background: none; color: var(--ink-2); white-space: nowrap; }
.button:hover { background: color-mix(in srgb, var(--ink) 8%, transparent); color: var(--ink); }
.button[aria-pressed="true"], .button[aria-expanded="true"] { background: color-mix(in srgb, var(--ink) 10%, transparent); color: var(--ink); }
.button.line { border-color: var(--line-2); }
.button.icon { padding: 4px; min-width: 32px; justify-content: center; }
.button.fill { background: var(--accent); color: var(--accent-ink); font-weight: 600; padding-inline: 16px; min-height: 36px; }
.button.fill:hover { background: color-mix(in srgb, var(--accent) 88%, var(--ink)); color: var(--accent-ink); }
.button.small { min-height: 24px; padding: 0 8px; font-size: 0.8rem; border-radius: 6px; }

/* ───── Aufbau ───── */
.app { display: grid; grid-template-columns: minmax(400px, 46fr) minmax(0, 54fr); height: 100dvh; }
.app[data-context="open"] { grid-template-columns: minmax(380px, 40fr) minmax(0, 36fr) minmax(320px, 24fr); }

/* ───── Bühne: oben der Projektor in Umbra, darunter der Tisch in Salbei ───── */
.stage { display: flex; flex-direction: column; min-width: 0; overflow-y: auto; scrollbar-color: var(--line-2) transparent; }
.video-stage {
  flex: none; display: flex; flex-direction: column; gap: 10px; padding: 12px 22px 12px;
  background: var(--rail); color: var(--rail-ink);
  --ink: var(--rail-ink); --ink-2: var(--rail-ink); --muted: var(--rail-muted); --line-2: var(--rail-line);
  --accent: var(--ochre); --accent-ink: #3a281d;
  accent-color: var(--ochre);
}
.title { display: flex; align-items: center; gap: 11px; min-width: 0; }
.symbol { width: 34px; height: 34px; flex: none; filter: drop-shadow(0 2px 3px rgb(0 0 0 / 0.35)); }
.title h1 { font-size: 1.65rem; line-height: 1.15; white-space: nowrap; }
.title .subtitle { color: var(--rail-muted); font-size: 0.93rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; padding-top: 5px; }
.wordmark { font: 600 1.02rem/1 "Source Serif 4", Charter, Georgia, serif; color: var(--rail-muted); letter-spacing: 0.005em; padding-top: 5px; }

.video { position: relative; aspect-ratio: 16 / 9; width: min(100%, calc((100dvh - 452px) * 16 / 9)); min-width: min(100%, 300px); margin-inline: auto; background: var(--frame); color: var(--frame-ink); border-radius: 5px; overflow: hidden; container-type: inline-size; cursor: pointer; user-select: none; flex: none; box-shadow: 0 0 0 1px rgb(0 0 0 / 0.45), 0 14px 28px -14px rgb(0 0 0 / 0.7); }
.video-play { position: absolute; inset: 0; margin: auto; width: 9cqw; height: 9cqw; border-radius: 50%; background: rgb(28 19 14 / 0.6); display: grid; place-items: center; transition: opacity 0.15s; pointer-events: none; }
.video-play svg { width: 3.8cqw; height: 3.8cqw; fill: var(--frame-ink); }
.video[data-playing="true"] .video-play { opacity: 0; }
.video-missing { position: absolute; inset: 0; display: none; place-content: center; justify-items: center; gap: 8px; padding: 6%; text-align: center; background: var(--frame); cursor: default; font-size: clamp(13px, 2.6cqw, 16px); }
.video-missing code { font-family: inherit; color: var(--frame-ink); font-weight: 600; overflow-wrap: anywhere; }
.video-missing p { color: var(--frame-muted); max-width: 46ch; }
.video-missing .button { color: var(--frame-ink); border-color: var(--frame-muted); margin-top: 6px; }
.app[data-video="missing"] .video-missing { display: grid; }

.transport { display: flex; align-items: center; gap: 2px; flex-wrap: nowrap; flex: none; min-width: 0; }
.play { width: 42px; height: 42px; border-radius: 50%; border: none; background: var(--ochre); color: #3a281d; display: grid; place-items: center; flex: none; margin-right: 4px; box-shadow: 0 2px 0 rgb(0 0 0 / 0.35), inset 0 1px 0 rgb(255 255 255 / 0.35); }
.play svg { width: 18px; height: 18px; fill: currentColor; }
.play:hover { filter: brightness(1.07); }
.play:active { transform: translateY(1px); box-shadow: 0 1px 0 rgb(0 0 0 / 0.35); }
.current-position { display: flex; align-items: baseline; gap: 8px; margin-left: 6px; margin-right: auto; min-width: 0; white-space: nowrap; overflow: hidden; }
/* Uhrzeit: ein Feld zum Tippen („1305“, Enter), das wie die laufende Uhrzeit aussieht */
#current-plain-time { box-sizing: content-box; width: 8ch; padding: 3px 7px; border: 1px solid var(--line-2); border-radius: 6px; background: color-mix(in srgb, var(--ink) 7%, transparent); color: inherit; font-family: inherit; font-size: 1.45rem; font-weight: 600; line-height: 1.1; cursor: text; }
#current-plain-time:hover { border-color: var(--muted); }
#current-plain-time[aria-invalid="true"] { border-style: dashed; border-color: currentColor; text-decoration-line: underline; text-decoration-style: wavy; text-decoration-thickness: 1px; text-underline-offset: 3px; }
#rate { gap: 0.3em; }
#current-video-position { color: var(--rail-muted); font-size: 0.9rem; }
.current-position small { color: var(--rail-muted); font-size: 0.8rem; }
.volume { display: inline-flex; align-items: center; gap: 2px; }
.volume input { width: 64px; }

/* Tisch: Punktraster wie im Feldbuch, darauf das Blatt mit den Bahnen */
.controls {
  flex: 1 0 auto; display: flex; flex-direction: column; gap: 9px; padding: 20px 22px 16px;
  background-color: var(--background);
  background-image: radial-gradient(circle at 1px 1px, var(--grid-dot) 1px, transparent 1.4px); background-size: 14px 14px;
  position: relative;
}
/* Schattenkante des Projektors auf dem Tisch (eigener Streifen, keine Kartenfläche) */
.controls::before { content: ""; position: absolute; left: 0; right: 0; top: 0; height: 9px; background: linear-gradient(rgb(0 0 0 / 0.16), transparent); pointer-events: none; }
/* Zeitleiste = Blatt aus dem App-Symbol. Beschriftung so breit wie der längste Gerätename. */
.timeline {
  position: relative; display: grid; grid-template-columns: minmax(0, max-content) minmax(0, 1fr); --label-width: 0px; gap: 4px 0; font-size: 0.86rem;
  background: var(--panel); border-radius: 10px; padding: 10px 14px 12px 12px; flex: none;
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--line-2) 60%, transparent), 0 2px 0 color-mix(in srgb, var(--line-2) 70%, transparent), 0 14px 22px -16px rgb(var(--shadow) / 0.45);
}
.timeline-row, #lanes > .timeline-row { grid-column: 1 / -1; display: grid; grid-template-columns: subgrid; align-items: center; min-height: 30px; }
.timeline-label { display: flex; align-items: center; gap: 7px; padding-right: 12px; min-width: 0; color: var(--ink-2); }
.timeline-label .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; min-width: 0; max-width: 24ch; }
.reference-clock-mark { flex: none; padding: 2px 6px; border-radius: 999px; background: color-mix(in srgb, var(--good) 15%, transparent); color: var(--good); font-size: 0.7rem; font-weight: 600; line-height: 1.1; white-space: nowrap; }
.timeline-label .caption { color: var(--muted); font-size: 0.8rem; }
.lanes-header { color: var(--muted); font-size: 0.8rem; min-height: 28px; margin-top: 2px; }
.lanes-header .timeline-label:last-child { padding-right: 0; gap: 8px; }
.timeline-track { position: relative; height: 26px; }
/* Raster: Uhrzeiten oben, feine Linien durch alle Bahnen (wie in „Durchsehen“) */
.grid { position: absolute; left: var(--label-width); width: var(--track-width, 0px); top: 10px; bottom: 12px; pointer-events: none; }
.grid i { position: absolute; top: 15px; bottom: 0; width: 1px; background: var(--line); }
.grid span { position: absolute; top: 0; transform: translateX(-50%); font-size: 0.72rem; line-height: 14px; color: var(--muted); font-style: normal; white-space: nowrap; }
.grid i.midnight { background: var(--ink-2); }
.grid span.midnight { color: var(--ink); font-weight: 700; }
.timeline-row.ruler { min-height: 14px; } .timeline-row.ruler .timeline-track { height: 14px; }
.timeline-row.marks { min-height: 12px; } .timeline-row.marks .timeline-track { height: 12px; }
.timeline-row.episodes .timeline-track { height: 24px; cursor: pointer; }
.segment { position: absolute; top: 0; bottom: 0; border-radius: 999px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.segment.episode { background: color-mix(in srgb, var(--ink) 13%, var(--panel)); color: var(--ink); padding: 0 11px; line-height: 24px; font-size: 0.82rem; font-weight: 600; border: none; text-align: left; }
.segment.episode:hover { background: color-mix(in srgb, var(--ink) 22%, var(--panel)); }
.segment.episode[aria-current="true"] { background: var(--rail); color: var(--rail-ink); }
:root[data-theme="dark"] .segment.episode[aria-current="true"] { background: var(--ink); color: var(--panel); }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) .segment.episode[aria-current="true"] { background: var(--ink); color: var(--panel); } }
.segment.gap { top: 5px; bottom: 5px; background-image: repeating-linear-gradient(135deg, var(--line-2) 0 3px, transparent 3px 7px); }
/* Zeit, auf die sich ein Tagebucheintrag bezieht: läuft zum Anfang hin aus */
.diary-entry-referred-range { position: absolute; top: 3px; height: 6px; min-width: 6px; border-radius: 3px; background: linear-gradient(to right, transparent, var(--session-transcript-diary-color)); opacity: 0.6; }
.tick { position: absolute; }
.tick.photo { top: 2px; width: 8px; height: 8px; margin-left: -4px; transform: rotate(45deg); background: var(--session-transcript-photo-color); border-radius: 1.5px; }
.tick.diary { top: 1px; width: 4px; height: 10px; margin-left: -2px; background: var(--session-transcript-diary-color); border-radius: 2px; }
.tick.hit { top: 0; width: 10px; height: 10px; margin-left: -5px; border-radius: 50%; border: 2.5px solid var(--accent); background: var(--mark); }
.lane .timeline-track { cursor: pointer; }
.kind-badge { width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; flex: none; background: color-mix(in srgb, var(--kind-color) 16%, transparent); color: var(--kind-color); }
.kind-badge svg { width: 13px; height: 13px; }
.episode-badge { --kind-color: var(--ink-2); font-size: 0.72rem; font-weight: 700; line-height: 1; }
.clip { position: absolute; top: 2px; bottom: 2px; border-radius: 8px; background: color-mix(in srgb, var(--kind-color) 24%, var(--panel)); color: var(--kind-color); overflow: hidden; }
.clip svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.clip span { position: absolute; left: 6px; top: 3px; font-size: 0.72rem; font-weight: 600; line-height: 1; color: var(--ink); background: color-mix(in srgb, var(--panel) 84%, transparent); padding: 1px 4px; border-radius: 4px; white-space: nowrap; }
.lane.kind-audio { --kind-color: var(--kind-audio); }
.lane.kind-video { --kind-color: var(--kind-video); }
.lane[data-audible="false"] { --kind-color: var(--line-2); }
.lane[data-audible="false"] .name { color: var(--muted); text-decoration: line-through; text-decoration-thickness: 1px; }
.track-button { width: 24px; height: 24px; border-radius: 6px; border: 1px solid var(--line-2); background: var(--panel); font-size: 0.78rem; font-weight: 600; color: var(--ink-2); padding: 0; flex: none; box-shadow: 0 1px 0 var(--line-2); }
.track-button:hover { border-color: var(--ink-2); }
.track-button.solo[aria-pressed="true"] { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); box-shadow: none; }
.track-button.mute[aria-pressed="true"] { background: var(--ink); border-color: var(--ink); color: var(--panel); box-shadow: none; }
.app:not([data-track-control="free"]) .track-button { display: none; }
/* Zeitzeiger: die Fahne aus dem Symbol, ragt über das Blatt hinaus */
.playhead { position: absolute; top: -9px; bottom: -6px; left: var(--label-width); width: 0; pointer-events: none; z-index: 2; }
.playhead i { position: absolute; top: 0; bottom: 0; width: 2px; margin-left: -1px; background: var(--accent); border-radius: 1px; }
.playhead svg { position: absolute; top: 0; left: -1px; width: 15px; height: 12px; color: var(--accent); filter: drop-shadow(0 1px 1px rgb(var(--shadow) / 0.3)); }
.tooltip { position: absolute; top: -12px; transform: translate(-50%, -100%); background: var(--rail); color: var(--rail-ink); padding: 2px 8px; border-radius: 5px; font-size: 0.78rem; white-space: nowrap; pointer-events: none; display: none; z-index: 3; }
/* Die Tooltips der Seite (tooltips.ts): dunkel auf Hell und umgekehrt, wie in der App. */
.title-tooltip { position: fixed; inset: auto; margin: 0; max-width: 22rem; border: 0; border-radius: 6px; padding: 4px 8px; background: var(--ink); color: var(--panel); font-size: 0.86rem; line-height: 1.4; white-space: pre-line; overflow-wrap: break-word; box-shadow: 0 10px 30px -8px rgb(var(--shadow) / 0.4); }
/* Eine Taste im dunklen Tooltip ist hell gezeichnet. */
.title-tooltip kbd { padding: 1px 5px; border-color: color-mix(in srgb, var(--panel) 40%, transparent); background: none; color: inherit; }
.title-tooltip .key-combination { display: inline-flex; gap: 2px; border: 0; padding: 0; }
.title-tooltip:popover-open { animation: title-tooltip-appear 0.15s; }
@keyframes title-tooltip-appear { from { opacity: 0; } }
#seek { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; pointer-events: none; }
#seek:focus-visible + .focusring { outline: 2px solid var(--accent); outline-offset: 2px; }
.focusring { position: absolute; inset: 0; border-radius: 999px; pointer-events: none; }
/* Tonspuren: Standard ist die Mischung. Die Einzelspuren öffnet ein ruhiger Knopf. */
#mix-state { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
.track-control-button { color: var(--ink-2); border-color: var(--line-2); background: var(--panel); flex: none; position: relative; z-index: 2; }
#mix-state, #mix-reset { position: relative; z-index: 2; }
.track-control-button .ok { display: none; color: var(--good); }
.app[data-track-control="free"] .track-control-button { border-color: transparent; color: var(--good); font-weight: 600; }
.app[data-track-control="free"] .track-control-button .ok { display: block; } .app[data-track-control="free"] .track-control-button .mix-icon { display: none; }
.track-control-remembered { display: none; grid-column: 1 / -1; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 6px; padding: 7px 8px 7px 12px; border-radius: 8px; background: var(--warn-soft); color: var(--ink); font-size: 0.86rem; }
.track-control-remembered .button { background: var(--panel); border-color: var(--line-2); color: var(--ink); margin-left: auto; }
.app[data-track-control="known"] .track-control-remembered { display: flex; }
.timeline-legend { color: var(--muted); font-size: 0.8rem; display: flex; gap: 6px 16px; flex-wrap: wrap; align-items: center; padding-left: calc(var(--label-width) + 0px); flex: none; }
.timeline-legend span { display: inline-flex; align-items: center; gap: 6px; }
.timeline-legend i { display: inline-block; flex: none; }
.timeline-legend .legend-photo { width: 7px; height: 7px; transform: rotate(45deg); background: var(--session-transcript-photo-color); border-radius: 1px; }
.timeline-legend .legend-diary { width: 4px; height: 10px; background: var(--session-transcript-diary-color); border-radius: 2px; }
.timeline-legend .legend-hit { width: 9px; height: 9px; border-radius: 50%; border: 2px solid var(--accent); background: var(--mark); }
.timeline-legend .legend-gap { width: 18px; height: 8px; border-radius: 4px; background-image: repeating-linear-gradient(135deg, var(--line-2) 0 3px, transparent 3px 7px); }
.timeline-legend .legend-diary-entry-referred-range { width: 18px; height: 6px; border-radius: 3px; background: linear-gradient(to right, transparent, var(--session-transcript-diary-color)); opacity: 0.6; }
.timeline-legend .legend-mix { margin-left: auto; gap: 8px; }
.facts { display: grid; grid-template-columns: calc(var(--label-width, 150px) - 0px) minmax(0, 1fr); gap: 3px 0; margin: 8px 0 0; padding-top: 12px; border-top: 1px dashed var(--line-2); font-size: 0.9rem; color: var(--ink-2); flex: none; }
.facts dt { color: var(--muted); } .facts dd { margin: 0; overflow-wrap: anywhere; }
.facts .mid { display: inline-block; font-weight: 600; letter-spacing: 0.04em; }

/* ───── Blatt: Einsatztranskript ───── */
.sheet { background: var(--panel); display: flex; flex-direction: column; min-width: 0; min-height: 0; position: relative; container-type: inline-size; z-index: 1; border-left: 1px solid var(--line); }
.sheet::before { content: ""; position: absolute; top: 0; bottom: 0; left: -13px; width: 12px; background: linear-gradient(to left, rgb(var(--shadow) / 0.13), transparent); pointer-events: none; }
.bar { display: flex; align-items: center; gap: 6px; padding: 12px 22px 11px; border-bottom: 1px solid var(--line); }
.search { display: flex; align-items: center; gap: 6px; flex: 1 1 160px; min-width: 120px; max-width: 360px; border: 1px solid var(--line-2); border-radius: 8px; padding: 0 8px; background: var(--panel-2); }
.search:focus-within { border-color: var(--accent); outline: 2px solid var(--accent); outline-offset: 1px; background: var(--panel); }
.search input { flex: 1; min-width: 0; border: none; background: none; height: 32px; outline: none; }
.search input::placeholder { color: var(--muted); opacity: 1; }
.search .count { color: var(--muted); font-size: 0.86rem; white-space: nowrap; }
.search svg { color: var(--muted); }
@container (max-width: 640px) { .bar .label { display: none; } .bar { gap: 2px; } }
@container (max-width: 470px) { .switch .wide-only, #keyboard-shortcuts-button { display: none; } .bar .button { padding-inline: 6px; } }
.badge { background: var(--warn-soft); color: var(--warn); border-radius: 999px; padding: 0 6px; font-size: 0.78rem; font-weight: 600; }
.menu { position: relative; }
.menu > summary { list-style: none; }
.menu > summary::-webkit-details-marker { display: none; }
.popover { position: absolute; right: 0; top: calc(100% + 6px); z-index: 20; width: 264px; background: var(--panel); border: 1px solid var(--line-2); border-radius: 10px; padding: 12px 14px; box-shadow: 0 10px 30px -8px rgb(var(--shadow) / 0.25); display: grid; gap: 10px; }
.popover fieldset { border: none; padding: 0; margin: 0; display: grid; gap: 4px; }
.popover legend { color: var(--muted); font-size: 0.82rem; padding: 0; margin-bottom: 2px; }
.segmented { display: flex; border: 1px solid var(--line-2); border-radius: 7px; overflow: hidden; }
.segmented button { flex: 1; border: none; background: none; padding: 4px 6px; min-height: 30px; font-size: 0.9rem; color: var(--ink-2); }
.segmented button + button { border-left: 1px solid var(--line-2); }
.segmented button[aria-pressed="true"] { background: var(--ink); color: var(--panel); }
.kinds { display: grid; gap: 2px; }
.kind { display: flex; align-items: center; gap: 8px; min-height: 28px; cursor: pointer; }
.kind i { width: 8px; height: 8px; border-radius: 50%; background: var(--chip-color); }
.kind .tabular-digits { margin-left: auto; color: var(--muted); }
.filtered { padding: 8px 22px; background: var(--warn-soft); color: var(--ink); font-size: 0.9em; }
.switch { gap: 8px; }
.switch .knob { width: 28px; height: 16px; border-radius: 999px; background: var(--line-2); position: relative; flex: none; transition: background 0.15s; }
.switch .knob::after { content: ""; position: absolute; top: 2px; left: 2px; width: 12px; height: 12px; border-radius: 50%; background: var(--panel); transition: transform 0.15s; }
.switch[aria-checked="true"] .knob { background: var(--accent); }
.switch[aria-checked="true"] .knob::after { transform: translateX(12px); }
.switch[aria-checked="false"] { color: var(--muted); }
#context-button .context-mark, .context-header .context-mark { background: var(--rail); color: var(--rail-ink); border-color: var(--rail); height: 18px; min-width: 18px; border-radius: 4px; }
:root[data-theme="dark"] :is(#context-button, .context-header) .context-mark { background: var(--ink-2); color: var(--panel); border-color: var(--ink-2); }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) :is(#context-button, .context-header) .context-mark { background: var(--ink-2); color: var(--panel); border-color: var(--ink-2); } }

.scroll { flex: 1; min-height: 0; overflow-y: auto; scroll-padding-top: 56px; font-size: calc(16px * var(--font-scale)); line-height: 1.5; }
.meta { display: none; padding: 16px 22px 6px; color: var(--session-transcript-plain-time-color); font-size: 0.9em; max-width: 78ch; gap: 1px; }
.transcript { list-style: none; margin: 0; padding: 0 0 40vh; }
/* Randspalte: Uhrzeit, dann das Zeichen der Zeilenart (Linien-Icons der Marke) */
.transcript-line { display: grid; grid-template-columns: var(--time-column-width, calc(72px * var(--font-scale))) 20px minmax(0, 68ch); column-gap: 10px; padding: 4px 22px; cursor: pointer; overflow-wrap: anywhere; }
.transcript[data-line-time="mark"] { --time-column-width: calc(108px * var(--font-scale)); }
.transcript-line:hover { background: var(--panel-2); }
.line-time-button { position: relative; border: none; background: none; padding: 0; text-align: left; color: var(--session-transcript-plain-time-color); align-self: start; font-size: calc(14.7px * var(--font-scale)); line-height: calc(24px * var(--font-scale)); white-space: nowrap; }
.line-day { display: block; color: var(--ink-2); font-weight: 600; }
.transcript-line:hover .line-time-button { text-decoration: underline; text-underline-offset: 3px; }
.line-kind-icon { align-self: start; height: calc(24px * var(--font-scale)); display: grid; place-items: center; color: var(--line-kind-color, var(--line-2)); }
.line-kind-icon svg { width: 17px; height: 17px; }
.line-kind-icon .dot { width: 3px; height: 3px; border-radius: 50%; background: var(--line-2); }
.transcript-line[aria-current="true"] { background: color-mix(in srgb, var(--accent-soft) 62%, var(--panel)); }
.transcript-line[aria-current="true"] .line-time-button { color: var(--accent); font-weight: 600; }
.line-content { min-width: 0; }
.line-content .inline-plain-time { color: var(--session-transcript-plain-time-color); font-size: 0.92em; }
.line-content .line-title { font-weight: 600; }
.line-content .source { color: var(--session-transcript-plain-time-color); font-size: 0.82em; border: 1px solid var(--line-2); border-radius: 4px; padding: 0 5px; margin-right: 2px; white-space: nowrap; }
.line-content .speaker { font-weight: 600; }
.line-content .body { white-space: pre-line; }
.kind-card { --line-kind-color: var(--session-transcript-card-color); } .kind-card .line-title { color: var(--session-transcript-card-color); } .kind-card .body { font-style: italic; }
.kind-start { --line-kind-color: var(--session-transcript-start-color); } .kind-start .line-title { color: var(--session-transcript-start-color); }
.kind-photo { --line-kind-color: var(--session-transcript-photo-color); } .kind-photo .line-title { color: var(--session-transcript-photo-color); }
.kind-diary { --line-kind-color: var(--session-transcript-diary-color); } .kind-diary .line-title { color: var(--session-transcript-diary-color); }
.kind-sync { --line-kind-color: var(--session-transcript-sync-color); } .kind-sync .line-title { color: var(--session-transcript-sync-color); }
.kind-end { --line-kind-color: var(--muted); }
.kind-start, .kind-sync, .kind-end { font-size: 0.92em; color: var(--ink-2); }
.kind-card { margin: 14px 0 6px; padding-top: 18px; position: relative; }
.kind-card::before { content: ""; position: absolute; left: 22px; right: 22px; top: 2px; height: 8px; border-radius: 4px; background-image: repeating-linear-gradient(135deg, var(--line-2) 0 3px, transparent 3px 7px); }
/* Episode: Kopf bleibt stehen; rechts die Lage der Episode im Einsatz */
.kind-episode { position: sticky; top: 0; z-index: 2; background: var(--panel); margin-top: 20px; padding-block: 9px 8px; align-items: baseline; box-shadow: 0 1px 0 var(--line), 0 8px 10px -10px rgb(var(--shadow) / 0.35); cursor: pointer; }
.kind-episode:hover, .kind-episode[aria-current="true"] { background: var(--panel); }
.kind-episode .line-content { display: flex; align-items: baseline; gap: 10px; min-width: 0; }
.kind-episode h2 { font-size: 1.36em; color: var(--session-transcript-episode-color); white-space: nowrap; }
.kind-episode .body { color: var(--session-transcript-plain-time-color); font-size: 0.9em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; flex: 1; }
.kind-episode .line-kind-icon { color: var(--session-transcript-episode-color); height: calc(30px * var(--font-scale)); }
.kind-episode .line-time-button { line-height: calc(30px * var(--font-scale)); }
.where { display: flex; gap: 2px; width: 84px; height: 7px; flex: none; align-self: center; }
.where i { border-radius: 4px; background: var(--line-2); min-width: 3px; }
.where i.gap { background: none; background-image: repeating-linear-gradient(135deg, var(--line-2) 0 2px, transparent 2px 4px); }
.where i.on { background: var(--accent); }
/* Tagebuch: ein Zettel aus dem Feldbuch, in Serifenschrift */
.kind-diary { padding-block: 8px; }
.kind-diary .line-content { background: color-mix(in srgb, var(--session-transcript-diary-color) 7%, var(--panel)); padding: 9px 14px 11px; border-radius: 2px 9px 2px 2px; box-shadow: 0 0 0 1px color-mix(in srgb, var(--session-transcript-diary-color) 16%, transparent), 0 2px 0 color-mix(in srgb, var(--session-transcript-diary-color) 14%, transparent), 0 10px 14px -12px rgb(var(--shadow) / 0.5); position: relative; }
.kind-diary .line-content::after { content: ""; position: absolute; top: 0; right: 0; width: 13px; height: 13px; border-radius: 0 9px 0 4px; background: linear-gradient(225deg, var(--panel) 50%, color-mix(in srgb, var(--session-transcript-diary-color) 26%, var(--panel)) 50%); }
.kind-diary .body { font-family: "Source Serif 4", Charter, Georgia, serif; font-size: 0.97em; line-height: 1.55; }
.kind-diary .line-title { display: inline-block; margin-bottom: 2px; }
.images { display: flex; flex-wrap: wrap; gap: 10px; margin: 8px 0 6px; }
/* Fotos: Abzüge mit weißem Rand. Im Tagebuchzettel ohne eigenen Rahmen: der Ausschnitt gehört zum Zettel. */
.kind-diary .image, .kind-diary .image:hover { padding: 0; background: none; box-shadow: none; transform: none; outline: 1px solid color-mix(in srgb, var(--session-transcript-diary-color) 24%, transparent); }
.image { border: none; border-radius: 2px; padding: 5px; background: var(--print-paper); overflow: hidden; display: block; cursor: zoom-in; line-height: 0; max-width: min(100%, 340px); box-shadow: 0 0 0 1px color-mix(in srgb, var(--line-2) 70%, transparent), 0 8px 14px -8px rgb(var(--shadow) / 0.5); transition: transform 0.15s, box-shadow 0.15s; }
.image:hover { transform: translateY(-1px); box-shadow: 0 0 0 1px var(--line-2), 0 12px 18px -8px rgb(var(--shadow) / 0.55); }
.image img { display: block; width: 100%; height: auto; }
.context-ref { display: inline-flex; align-items: center; gap: 5px; border: none; background: none; padding: 0 2px; color: var(--ink-2); text-decoration: underline; text-decoration-color: var(--line-2); text-underline-offset: 3px; font-family: "Source Sans 3", system-ui, sans-serif; }
.context-ref:hover { color: var(--accent); text-decoration-color: currentColor; }
::highlight(search-match) { background-color: var(--mark); color: var(--mark-ink); }
::highlight(current-search-match) { background-color: var(--accent); color: var(--accent-ink); }
.transcript[data-line-time="video"] .line-time-button .line-plain-time, .transcript[data-line-time="mark"] .line-time-button .line-plain-time, .transcript[data-line-time="plain-time"] .line-time-button .line-video-time, .transcript[data-line-time="mark"] .line-time-button .line-video-time, .transcript[data-line-time="plain-time"] .line-time-button .line-time-mark, .transcript[data-line-time="video"] .line-time-button .line-time-mark { display: none; }
.transcript.no-line .kind-line, .transcript.no-diary .kind-diary, .transcript.no-photo .kind-photo, .transcript.no-tech .kind-start, .transcript.no-tech .kind-sync, .transcript.no-tech .kind-card { display: none; }
.back { position: absolute; left: 50%; bottom: 18px; transform: translateX(-50%); z-index: 5; background: var(--rail); color: var(--rail-ink); border: none; border-radius: 999px; padding: 8px 16px 8px 12px; display: none; align-items: center; gap: 8px; box-shadow: 0 0 0 1px var(--rail-line), 0 10px 30px -8px rgb(var(--shadow) / 0.5); font-weight: 600; white-space: nowrap; }
.back svg { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.back[data-dir="up"] svg { transform: rotate(180deg); }
.back .tabular-digits { font-weight: 400; color: var(--ochre); }
.sheet[data-follows="false"] .back.show { display: inline-flex; }
.empty { padding: 30px 22px; color: var(--muted); display: none; }
.toast { position: absolute; left: 50%; top: 68px; transform: translateX(-50%); background: var(--rail); color: var(--rail-ink); border-radius: 8px; padding: 8px 14px; max-width: min(92%, 560px); font-size: 0.9rem; opacity: 0; pointer-events: none; transition: opacity 0.2s; z-index: 6; box-shadow: 0 0 0 1px var(--rail-line); }
.toast.show { opacity: 1; }

/* ───── Kontext ───── */
.context { background: var(--panel-2); border-left: 1px solid var(--line); display: none; flex-direction: column; min-width: 0; min-height: 0; z-index: 2; }
.app[data-context="open"] .context { display: flex; }
.context-header { display: flex; align-items: center; gap: 9px; padding: 12px 12px 4px 20px; }
.context-header h2 { font-size: 1.24rem; }
.context-header .context-mark { height: 22px; min-width: 22px; font-size: 13px; border-radius: 5px; }
.context-subtitle { padding: 0 20px 12px; color: var(--muted); font-size: 0.9rem; border-bottom: 1px solid var(--line); }
.context-list { overflow-y: auto; flex: 1; min-height: 0; padding: 0 0 60px; margin: 0; list-style: none; font-size: calc(15.5px * var(--font-scale)); }
.context-item { padding: 14px 20px 16px; border-bottom: 1px dashed var(--line-2); scroll-margin-top: 8px; }
.context-item[aria-current="true"] { background: var(--accent-soft); }
.context-number { margin-right: 3px; color: var(--muted); font-size: 0.82em; font-weight: 600; letter-spacing: 0.02em; white-space: nowrap; }
.context-item h3 { font: 600 1em/1.35 "Source Sans 3", system-ui, sans-serif; letter-spacing: 0; color: var(--session-transcript-episode-color); }
.context-item .context-details { color: var(--session-transcript-plain-time-color); font-size: 0.9em; margin-top: 1px; }
.context-item .context-details button { border: none; background: none; padding: 0; color: inherit; text-decoration: underline; text-underline-offset: 3px; }
.context-item .context-details button:hover { color: var(--accent); }
.context-item .body { white-space: pre-line; margin-top: 6px; }
.context-item .images { margin-top: 10px; }
.context-item .image { max-width: 100%; }
.timeless { display: inline-block; font-size: 0.8em; color: var(--muted); border: 1px solid var(--line-2); border-radius: 999px; padding: 0 8px; margin-top: 6px; }

/* ───── Dialoge ───── */
dialog { border: none; border-radius: 12px; background: var(--panel); color: var(--ink); padding: 0; box-shadow: 0 0 0 1px rgb(0 0 0 / 0.2), 0 24px 60px -10px rgb(0 0 0 / 0.55); max-width: min(92vw, 980px); }
dialog::backdrop { background: rgb(36 24 17 / 0.66); }
.dialog-header { display: flex; align-items: center; gap: 10px; padding: 12px 12px 8px 20px; }
.dialog-header h2 { font-size: 1.24rem; flex: 1; }
.dialog-body { padding: 4px 20px 20px; }
#lightbox .dialog-body { padding: 0 20px 16px; }
#lightbox .big { background: #f3eedf; border-radius: 4px; overflow: hidden; line-height: 0; }
#lightbox figcaption { margin-top: 10px; color: var(--ink-2); max-width: 80ch; }
.keyboard-shortcut-list { display: grid; grid-template-columns: auto 1fr; gap: 6px 18px; align-items: baseline; margin: 0; }
.keyboard-shortcut-list dt { white-space: nowrap; } .keyboard-shortcut-list dd { margin: 0; color: var(--ink-2); }
kbd { font: 600 0.82rem/1 "Source Sans 3", system-ui, sans-serif; border: 1px solid var(--line-2); border-bottom-width: 2px; border-radius: 5px; padding: 3px 6px; background: var(--panel-2); display: inline-block; min-width: 1.7em; text-align: center; }

/* Assistent „Erweiterte Tonspurkontrolle“ */
.wizard { width: min(92vw, 600px); overflow: hidden; }
.wizard-header { background: var(--rail); color: var(--rail-ink); padding: 14px 12px 0 22px; --ink: var(--rail-ink); --ink-2: var(--rail-ink); }
.wizard-header .row { display: flex; align-items: center; gap: 10px; }
.wizard-header h2 { font-size: 1.3rem; flex: 1; }
/* Schritte als Wegstrecke: Punkte auf einer Linie, die Fahne steht am aktuellen */
.steps { list-style: none; display: grid; grid-template-columns: repeat(3, 1fr); margin: 20px 10px 0 0; padding: 0 0 12px; font-size: 0.86rem; color: var(--rail-muted); position: relative; }
.steps::before { content: ""; position: absolute; left: 5px; right: 33.3%; top: 5px; border-top: 2px dotted var(--rail-line); }
.steps li { position: relative; padding-top: 18px; }
.steps li::before { content: ""; position: absolute; left: 0; top: 0; width: 12px; height: 12px; border-radius: 50%; background: var(--rail); border: 2px solid var(--rail-muted); }
.steps li.done::before { background: var(--rail-muted); }
.steps li[aria-current="step"] { color: var(--rail-ink); font-weight: 600; }
.steps li[aria-current="step"]::before { background: var(--ochre); border-color: var(--ochre); }
.steps li[aria-current="step"]::after { content: ""; position: absolute; left: 5px; top: -15px; width: 13px; height: 17px; background: var(--ochre); clip-path: polygon(0 0, 15% 0, 15% 4%, 100% 24%, 15% 46%, 15% 100%, 0 100%); }
.wizard-body { padding: 18px 22px 6px; display: grid; gap: 14px; }
.wizard-body .lead { font-size: 1.04rem; max-width: 56ch; }
.gains { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
.gains li { display: grid; grid-template-columns: 34px 1fr; gap: 12px; align-items: start; }
.gains .gain-icon { width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; background: color-mix(in srgb, var(--kind-color, var(--accent)) 15%, transparent); color: var(--kind-color, var(--accent)); font-weight: 600; }
.gains .gain-icon svg { width: 18px; height: 18px; }
.gains b { display: block; font-weight: 600; }
.gains span { color: var(--ink-2); }
.why { border-top: 1px dashed var(--line-2); padding-top: 12px; display: grid; gap: 8px; color: var(--ink-2); max-width: 60ch; }
.why b { color: var(--ink); font-weight: 600; }
.privacy { display: grid; grid-template-columns: 22px 1fr; gap: 10px; align-items: start; color: var(--ink); }
.privacy svg { width: 20px; height: 20px; color: var(--good); margin-top: 1px; }
.drop { border: 2px dashed var(--line-2); border-radius: 12px; padding: 22px 18px 20px; display: grid; justify-items: center; gap: 8px; text-align: center; background-color: var(--panel-2); background-image: radial-gradient(circle at 1px 1px, var(--grid-dot) 1px, transparent 1.4px); background-size: 14px 14px; transition: border-color 0.15s, background-color 0.15s; }
.drop.over { border-color: var(--accent); background-color: var(--accent-soft); }
.drop .file { width: 46px; height: 56px; }
.drop code { font: 600 1rem/1.3 "Source Sans 3", system-ui, sans-serif; overflow-wrap: anywhere; }
.drop .or-divider { color: var(--muted); font-size: 0.86rem; }
.wizard-error { display: grid; grid-template-columns: 22px 1fr; gap: 10px; background: var(--warn-soft); border-radius: 8px; padding: 10px 12px; }
.wizard-error svg { width: 20px; height: 20px; color: var(--warn); margin-top: 1px; }
.wizard-error dl { margin: 4px 0 0; display: grid; grid-template-columns: auto 1fr; gap: 0 10px; font-size: 0.93rem; }
.wizard-error dt { color: var(--ink-2); } .wizard-error dd { margin: 0; overflow-wrap: anywhere; }
.hint { color: var(--ink-2); font-size: 0.93rem; max-width: 60ch; }
.done-top { display: grid; grid-template-columns: 44px 1fr; gap: 14px; align-items: center; }
.done-top .ok { width: 44px; height: 44px; border-radius: 50%; background: color-mix(in srgb, var(--good) 18%, transparent); color: var(--good); display: grid; place-items: center; }
.done-top .ok svg { width: 24px; height: 24px; stroke-width: 1.8; }
.done-top h3 { font-size: 1.2rem; }
.howto { margin: 0; display: grid; grid-template-columns: auto 1fr; gap: 9px 14px; align-items: center; }
.howto dt { display: flex; gap: 4px; align-items: center; } .howto dd { margin: 0; color: var(--ink-2); }
.howto .track-button { display: inline-grid !important; place-items: center; cursor: default; }
.wizard-footer { display: flex; align-items: center; gap: 8px; padding: 12px 22px 18px; }
.wizard [data-step] { display: none; }
.wizard[data-at="1"] [data-step="1"], .wizard[data-at="2"] [data-step="2"], .wizard[data-at="3"] [data-step="3"] { display: grid; }
.wizard-footer[data-step] { display: none; }
.wizard[data-at="1"] .wizard-footer[data-step="1"], .wizard[data-at="2"] .wizard-footer[data-step="2"], .wizard[data-at="3"] .wizard-footer[data-step="3"] { display: flex; }

/* ───── Schmaler ───── */
@media (max-width: 1180px) {
  .app, .app[data-context="open"] { grid-template-columns: minmax(360px, 46fr) minmax(0, 54fr); }
  .context { position: fixed; top: 0; right: 0; bottom: 0; width: min(420px, 54vw); z-index: 30; box-shadow: -18px 0 40px -18px rgb(var(--shadow) / 0.35); }
  .timeline-label .name { max-width: 15ch; }
  .wordmark, .session-range { display: none; }
}
@media (max-width: 860px) {
  .app, .app[data-context="open"] { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); }
  .stage { overflow: visible; }
  .video-stage { padding: 9px 14px 8px; gap: 8px; }
  .controls { padding: 14px 14px 10px; gap: 6px; flex: none; }
  .symbol { width: 26px; height: 26px; }
  .title { gap: 8px; }
  .title h1 { font-size: 1.5rem; }
  .title .subtitle { font-size: 0.85rem; padding-top: 3px; }
  .video { width: min(100%, calc(30dvh * 16 / 9)); }
  .transport { flex-wrap: nowrap; gap: 0; }
  .current-position { margin-left: 4px; gap: 6px; min-width: 0; }
  #current-plain-time { font-size: 1.15rem; }
  #current-video-position { font-size: 0.86rem; white-space: nowrap; } #current-video-position .wide-only { display: none; }
  .current-position small, .volume, #previous-line, #next-line, .reference-clock-mark { display: none; }
  .timeline { padding: 8px 10px 9px 10px; }
  .grid { top: 8px; bottom: 9px; }
  .timeline-label .name, .timeline-label .caption { display: none; }
  .timeline-row.episodes .timeline-label, .timeline-row.marks .timeline-label, .timeline-row.ruler .timeline-label { padding: 0; }
  .stage[data-tracks="closed"] .timeline-label { padding: 0; }
  .stage[data-tracks="closed"] #lanes > .lane, .stage[data-tracks="closed"] .timeline .lanes-header, .stage[data-tracks="closed"] .track-control-remembered { display: none; }
  .lanes-header .timeline-label:first-child { display: none; } .lanes-header .timeline-label:last-child { grid-column: 1 / -1; }
  .grid span:nth-of-type(even):not(.midnight) { display: none; }
  .stage[data-tracks="open"] .lane .name { display: block; max-width: 9ch; font-size: 0.8rem; }
  .stage[data-tracks="open"] .timeline-label { gap: 4px; padding-right: 6px; }
  .timeline-legend, .facts { display: none; }
  .meta { display: grid; }
  .bar { padding: 8px 14px 8px; }
  .transcript-line, .meta { padding-inline: 14px; }
  .transcript-line { column-gap: 8px; grid-template-columns: var(--time-column-width, calc(66px * var(--font-scale))) 18px minmax(0, 1fr); }
  .kind-card::before { left: 14px; right: 14px; }
  .kind-episode { margin-top: 10px; }
  .where { width: 54px; }
  .context { width: 100%; }
  .button .label { display: none; }
  .steps { font-size: 0.8rem; }
}
@media (min-width: 861px) { .only-narrow { display: none; } }
@media (prefers-reduced-motion: reduce) { * { scroll-behavior: auto !important; transition: none !important; } }
@media print {
  body { overflow: visible; background: #fff; }
  .app { display: block; height: auto; }
  .stage, .bar, .back { display: none; }
  .scroll { overflow: visible; }
  .context { display: block; position: static; width: auto; border: none; }
  .kind-episode { position: static; }
}

/* ───── Ergänzungen zum Entwurf ───── */
.video video { position: absolute; inset: 0; width: 100%; height: 100%; background: var(--frame); }
.app[data-video="missing"] .video video, .app[data-video="missing"] .video-play { display: none; }
#lightbox .big { background: var(--print-paper); }
#lightbox .big img { display: block; max-width: min(86vw, 940px); max-height: 74vh; width: auto; height: auto; margin: auto; }
.no-image { font-style: italic; color: var(--muted); font-size: 0.9em; }
.warn-bar { display: flex; gap: 10px; align-items: center; padding: 8px 12px; border-radius: 8px; background: var(--warn-soft); color: var(--ink); font-size: 0.86rem; flex: none; }
.warn-bar svg { color: var(--warn); }
/* Lange Einsätze: nur Zeilen im Blick zeichnen. Der Episodenkopf klebt und bleibt deshalb außen vor.
   Textknoten solcher Zeilen nie austauschen, sonst kann Chromium abstürzen: siehe findMatches in runtime.ts. */
.transcript-line:not(.kind-episode) { content-visibility: auto; contain-intrinsic-size: auto 2.6em; }
/* Zoom der Zeitleiste: der Inhalt jeder Bahn sitzt in .zin, das breiter ist als die Bahn und verschoben wird. */
.timeline-track { overflow: clip; overflow-clip-margin: 2px; }
.timeline-row.episodes .timeline-track { overflow: visible; }
.episodes .zoom-clip { position: absolute; inset: 0; overflow: clip; overflow-clip-margin: 2px; border-radius: 999px; }
.zoom-inner { position: absolute; top: 0; bottom: 0; left: var(--zoom-offset, 0%); width: var(--zoom-width, 100%); }
.grid { overflow: clip; }
.timeline-row.ruler .timeline-track { cursor: grab; }
.timeline.panning, .timeline.panning .timeline-track { cursor: grabbing; }
/* Die Knöpfe dazu sitzen im leeren Feld links von Lineal und Marken und brauchen keine eigene Zeilenhöhe. */
.timeline-row.ruler .timeline-label { position: relative; align-self: stretch; }
.zoom { position: absolute; left: 0; top: 1px; z-index: 2; display: flex; align-items: center; gap: 4px; }
.zoom .button.small { min-height: 22px; min-width: 24px; padding: 0 5px; justify-content: center; background: var(--panel); }
.zoom .button.small:hover { background: color-mix(in srgb, var(--ink) 8%, var(--panel)); }
.zoom .button.small .svg-icon { width: 12px; height: 12px; }
.zoom #zoom-all { padding: 0 7px; gap: 0; color: var(--muted); }
.zoom .zoom-level { white-space: pre; }
.zoom .session-range { margin-left: 4px; color: var(--muted); font-size: 0.78rem; white-space: nowrap; }
.timeline[data-zoom="1"] #zoom-all { visibility: hidden; }
/* Vollbild: Bild und Steuerleiste, sonst nichts */
.video-stage:fullscreen { justify-content: center; padding: 14px 24px; }
.video-stage:fullscreen .title { display: none; }
.video-stage:fullscreen .video { width: min(100%, calc((100dvh - 86px) * 16 / 9)); border-radius: 0; }
.video-stage::backdrop { background: var(--rail); }
.fullscreen-off-icon { display: none; }
.video-stage:fullscreen .fullscreen-on-icon { display: none; } .video-stage:fullscreen .fullscreen-off-icon { display: block; }
.video-stage { container: video-stage / inline-size; }
/* Der Vollbild-Knopf braucht Platz: erst wird der Lautstärkeregler kürzer, dann fallen die Beiworte der Uhr weg. */
#current-plain-time { flex: none; }
@container video-stage (max-width: 740px) { .volume input { width: 48px; } }
@container video-stage (max-width: 674px) { .current-position small { display: none; } }
@container video-stage (max-width: 628px) { #video-duration { display: none; } }
@container video-stage (max-width: 556px) { #current-video-position { display: none; } }
@container video-stage (max-width: 466px) { .volume input { display: none; } }
/* Am Handy: Die Uhrzeit bleibt ganz lesbar, die Wörter „Tonspuren“ und „Tempo“ hört nur noch der Screenreader. */
@container video-stage (max-width: 440px) { .transport .narrow-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); } }
@media (max-width: 860px) { .zoom { display: none; } .warn-bar { font-size: 0.8rem; } }
/* Hochformate (ganze Tagebuchseiten, Handyfotos) nicht über die halbe Spalte ziehen. */
.image img { width: auto; max-width: 100%; max-height: 320px; }
.context-item .image img { max-height: 420px; }
@media print { .transcript-line:not(.kind-episode) { content-visibility: visible; } }
`;
