/** The column “Kontext” (context) as HTML for the viewer's page (`html.ts`), and where references to its items lead. */
import type { ImageRef, SessionTranscript, SessionTranscriptContext } from "../session-transcript.ts";
import type { Still } from "../stills.ts";
import { CLOSE_ICON, escapeHtml } from "./html-parts.ts";
import { formatImagesHtml } from "./images-html.ts";
import { omitFullTextLabel } from "./short-line.ts";

/** Details of the context item; the times after “erwähnt um” (mentioned at) jump to the mentioning line. */
function formatContextDetailsHtml(details: string, mentionsMontageMs: readonly number[]): string {
  const text = details.replace(/^[\s·,]+/, "");
  const match = /^(.*erwähnt um )(.+)$/s.exec(text);
  const times = match?.[2]!.split(", ") ?? [];
  if (!match || times.length !== mentionsMontageMs.length) return escapeHtml(text);
  return `${escapeHtml(match[1]!)}${times
    .map(
      (plainTimeString, index) =>
        `<button class="tabular-digits" type="button" data-m="${Math.round(mentionsMontageMs[index]!)}" title="Zur Stelle im Einsatztranskript">${escapeHtml(plainTimeString)}</button>`,
    )
    .join(", ")}`;
}

/** Where a reference to a context item leads. */
export interface ContextItemTarget {
  /** ID of its element in the page, “ctx-2”. */
  elementId: string;
  /** Its place in the order, counted from 1; the page writes it “K 2”. */
  number: number;
  /** What it is, “Karte 2: Standplan”. */
  name: string;
}

/** Where references to each context item of a session transcript lead, by the item's key. */
export const getContextItemTargetByKey = (
  contextItems: readonly SessionTranscriptContext[],
): Map<string, ContextItemTarget> =>
  new Map(
    contextItems.map(({ key, head }, contextItemIndex) => {
      const number = contextItemIndex + 1;
      return [key, { elementId: `ctx-${number}`, number, name: head.replace(/^Kontext · /, "") }];
    }),
  );

/** What a context item is shown with. */
interface ContextItemInput {
  contextItem: SessionTranscriptContext;
  contextItemTarget: ContextItemTarget;
  stills: readonly (Still | null)[];
  /** The positions of the lines that refer to it, in ms of the video. */
  mentionsMontageMs: readonly number[];
  /** Only in the app: takes in the images it has to load. */
  imageRefsToLoad?: ImageRef[] | undefined;
}

/** One item of the column: number, name, details, images and text. */
function formatContextItemHtml(input: ContextItemInput): string {
  const { contextItem, contextItemTarget, stills, mentionsMontageMs, imageRefsToLoad } = input;
  const { elementId, number, name } = contextItemTarget;
  // The app says only what differs from the full text (`short-line.ts`).
  const body = imageRefsToLoad ? omitFullTextLabel(contextItem.body) : contextItem.body;
  const detailsHtml = contextItem.details
    ? `<p class="context-details">${formatContextDetailsHtml(contextItem.details, mentionsMontageMs)}</p>`
    : "";
  const imagesHtml = formatImagesHtml(
    { imageRefs: contextItem.images, stills, caption: `Kontext · ${name}`, isScanOnly: false },
    imageRefsToLoad,
  );
  return `<li class="context-item" id="${elementId}"><h3><span class="context-number">K ${number}</span> ${escapeHtml(name)}</h3>${detailsHtml}${imagesHtml}${body ? `<p class="body">${escapeHtml(body)}</p>` : ""}</li>`;
}

/** What the column is built from. */
export interface ContextColumnInput {
  sessionTranscript: SessionTranscript;
  contextItemTargetByKey: ReadonlyMap<string, ContextItemTarget>;
  /** Images per context item, see `ViewerOptions.contextStills`. */
  contextStills: ReadonlyMap<SessionTranscriptContext, readonly (Still | null)[]>;
  /** Only in the app: takes in the images it has to load. Missing: the HTML file. */
  imageRefsToLoad?: ImageRef[] | undefined;
}

/** The column “Kontext” with all its items. */
export function formatContextColumnHtml(input: ContextColumnInput): string {
  const { sessionTranscript, contextItemTargetByKey, contextStills, imageRefsToLoad } = input;
  const isApp = imageRefsToLoad !== undefined;
  const contextItemsHtml = sessionTranscript.context
    .map((contextItem) =>
      formatContextItemHtml({
        contextItem,
        contextItemTarget: contextItemTargetByKey.get(contextItem.key)!,
        stills: contextStills.get(contextItem) ?? [],
        mentionsMontageMs: sessionTranscript.entries
          .filter((entry) => entry.contextRefs?.includes(contextItem.key))
          .map((entry) => entry.montageMs),
        imageRefsToLoad,
      }),
    )
    .join("\n");
  return `  <aside class="context" id="context" aria-label="Kontext">
    <div class="context-header"><span class="context-mark" aria-hidden="true">K</span><h2>Kontext</h2>${isApp ? '<span class="context-note">ohne Uhrzeit</span>' : ""}<span class="grow"></span><button class="button icon" id="context-close" type="button" ${isApp ? 'aria-label="Kontext ausblenden" title="Kontext ausblenden"' : 'aria-label="Kontext schließen"'}>${CLOSE_ICON}</button></div>
    ${isApp ? "" : '<p class="context-subtitle">Diese Stücke gehören nicht in die Chronologie und haben keine Stelle im Video.</p>'}
    <ol class="context-list" id="context-list">
${contextItemsHtml}
    </ol>
    ${isApp ? '<p class="context-hint">Ein Verweis im Einsatztranskript springt hierher.</p>' : ""}
  </aside>`;
}
