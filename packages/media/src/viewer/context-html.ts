/** The items of the column “Kontext” (context) as HTML for the viewer's page (`html.ts`). */
import { type ImageRef, type SessionTranscriptContext } from "../session-transcript.ts";
import { type Still } from "../stills.ts";
import { escapeHtml } from "./html-parts.ts";
import { formatImagesHtml } from "./entry-html.ts";

/** Details of the context item; the times after “erwähnt um” (mentioned at) jump to the mentioning line. */
function formatContextDetailsHtml(details: string, mentions: number[]): string {
  const text = details.replace(/^[\s·,]+/, "");
  const match = /^(.*erwähnt um )(.+)$/s.exec(text);
  const times = match?.[2]!.split(", ") ?? [];
  if (!match || times.length !== mentions.length) return escapeHtml(text);
  return `${escapeHtml(match[1]!)}${times
    .map(
      (plainTimeString, index) =>
        `<button class="tabular-digits" type="button" data-m="${Math.round(mentions[index]!)}" title="Zur Stelle im Einsatztranskript">${escapeHtml(plainTimeString)}</button>`,
    )
    .join(", ")}`;
}

/** A context item for the “Kontext” (context) window: its text, and `mentions`, the video times (ms) of the references. */
export function formatContextHtml(
  contextItem: SessionTranscriptContext,
  body: string,
  id: string,
  stills: (Still | null)[],
  mentions: number[],
  lazy?: ImageRef[],
): string {
  const name = contextItem.head.replace(/^Kontext · /, "");
  // “K 2”: the number is the item's place in the order, as in the element ID (`ctx-2`).
  const contextNumber = `K ${id.replace(/^ctx-/, "")}`;
  return `<li class="context-item" id="${id}"><h3><span class="context-number">${contextNumber}</span> ${escapeHtml(name)}</h3>${contextItem.details ? `<p class="context-details">${formatContextDetailsHtml(contextItem.details, mentions)}</p>` : ""}${formatImagesHtml(contextItem.images, stills, `Kontext · ${name}`, false, lazy)}${body ? `<p class="body">${escapeHtml(body)}</p>` : ""}</li>`;
}
