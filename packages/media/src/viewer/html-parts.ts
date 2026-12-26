/** Small parts every piece of the viewer's page is made of: escaped text, video time, icons. */
import { SECOND_DURATION_MS } from "@feldspur/core/time";
import type { KeyTooltip } from "./tooltips.ts";

const HTML_ENTITY_BY_CHARACTER: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/**
 * Icons of the line kinds as SVG paths on a 16 grid. The keys are partly `SessionTranscriptEntry.kind`
 * (photo, diary, sync, card, end). `audio` and `video` appear once more in `runtime.ts` (`AUDIO_ICON_PATH`,
 * `VIDEO_ICON_PATH`), because the embedded script must not take anything from here.
 */
export const ICON: Record<string, string> = {
  audio: "M8 2.5a2 2 0 0 1 2 2v3.5a2 2 0 0 1-4 0V4.5a2 2 0 0 1 2-2ZM4 8a4 4 0 0 0 8 0M8 12v2.5",
  video: "M3 5.5h7.5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1ZM11.5 8.2 15 6v6l-3.5-2.2",
  photo:
    "M2.5 5h2.2l1.2-1.5h4.2L11.3 5h2.2a1 1 0 0 1 1 1v6.5a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1ZM8 7a2.3 2.3 0 1 0 0 4.6A2.3 2.3 0 0 0 8 7Z",
  diary: "M4 2.5h7.5a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4ZM4 2.5v11M2.8 5h2.4M2.8 8h2.4M2.8 11h2.4M7 5.5h3.5M7 8h3.5",
  sync: "M10.5 3l3 3-3 3M13.5 6h-7a4 4 0 0 0 0 8H9",
  card: "M4 8h.01M8 8h.01M12 8h.01",
  end: "M4 3v10M4 3.3h8v5H4",
};

/** The “✕” that closes a dialog or the column “Kontext”. */
export const CLOSE_ICON = formatSvg("m4 4 8 8M12 4l-8 8");

/** Text as it may stand in the page and in a quoted attribute. */
export function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, (character) => HTML_ENTITY_BY_CHARACTER[character]!);
}
/**
 * The attributes of an element whose explanation names keys: the plain `title`, and beside it which words are keys.
 * An explanation without keys needs only a `title`.
 */
export function formatKeyTooltipAttributes(text: KeyTooltip["text"], ...parts: KeyTooltip["tooltipParts"]) {
  return `title="${escapeHtml(text)}" data-tooltip-parts="${escapeHtml(JSON.stringify(parts))}"`;
}

/** Video time like “1:02:03”. */
export function formatVideoTime(montageMs: number): string {
  const totalSeconds = Math.floor(montageMs / SECOND_DURATION_MS);
  return `${Math.floor(totalSeconds / 3600)}:${padTwoDigits(Math.floor(totalSeconds / 60) % 60)}:${padTwoDigits(totalSeconds % 60)}`;
}

/** The icon of a line kind (`ICON`), as wide as the text beside it is high. */
export function formatIconSvg(kind: string) {
  return `<svg class="svg-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="${ICON[kind]}"/></svg>`;
}
/** A drawing on the 16 grid as an icon; `className` only where the script or a rule must find this one. */
export function formatSvg(path: string, className = "svg-icon") {
  return `<svg class="${className}" viewBox="0 0 16 16" aria-hidden="true"><path d="${path}"/></svg>`;
}

function padTwoDigits(value: number) {
  return String(value).padStart(2, "0");
}
