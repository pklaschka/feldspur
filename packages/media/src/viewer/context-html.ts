/** The column “Kontext” (context) as HTML for the viewer's page (`html.ts`), and where references to its items lead. */
import { CLOCK_WORD_ON_SCREEN, toContextDetailsWithClockWord } from "../documents/clock-word.ts";
import type { ImageRef, SessionTranscript, SessionTranscriptContext } from "../documents/session-transcript.ts";
import type { Still } from "../montage/stills.ts";
import { CLOSE_ICON, escapeHtml } from "./html-parts.ts";
import { formatImagesHtml } from "./images-html.ts";
import { omitFullTextLabel } from "./short-line.ts";

/** Where a reference to a context item leads. */
export interface ContextItemTarget {
  /** ID of its element in the page, “ctx-2”. */
  elementId: string;
  /** Its place in the order, counted from 1; the page writes it “K 2”. */
  contextPosition: number;
  /** What it is, “Karte 2: Standplan”. */
  name: string;
}

/** What the column is built from. */
export interface ContextColumnInput {
  sessionTranscript: SessionTranscript;
  contextItemTargetByKey: ReadonlyMap<string, ContextItemTarget>;
  /** Images per context item, see `ViewerOptions.contextStills`. */
  contextStills: ReadonlyMap<SessionTranscriptContext, readonly (Still | null)[]>;
  /** What only the app needs; `null`: the HTML file. */
  app: {
    /** Takes in the images the app has to load. */
    imageRefsToLoad: ImageRef[];
  } | null;
}

/** What a context item is shown with. */
interface ContextItemInput {
  contextItem: SessionTranscriptContext;
  contextItemTarget: ContextItemTarget;
  stills: readonly (Still | null)[];
  /** The positions of the lines that refer to it, in ms of the video. */
  mentionsMontageMs: readonly number[];
  /** What only the app needs; `null`: the HTML file. */
  app: ContextColumnInput["app"];
}

/** Where references to each context item of a session transcript lead, by the item's key. */
export function getContextItemTargetByKey(
  contextItems: readonly SessionTranscriptContext[],
): Map<string, ContextItemTarget> {
  return new Map(
    contextItems.map(({ key, head }, contextItemIndex) => {
      const contextPosition = contextItemIndex + 1;
      return [key, { elementId: `ctx-${contextPosition}`, contextPosition, name: head.replace(/^Kontext · /, "") }];
    }),
  );
}

/** The column “Kontext” with all its items. */
export function formatContextColumnHtml(input: ContextColumnInput): string {
  const { sessionTranscript, contextItemTargetByKey, contextStills, app } = input;
  const isApp = app !== null;
  const contextItemsHtml = sessionTranscript.context
    .map((contextItem) =>
      formatContextItemHtml({
        contextItem,
        contextItemTarget: contextItemTargetByKey.get(contextItem.key)!,
        stills: contextStills.get(contextItem) ?? [],
        mentionsMontageMs: sessionTranscript.entries
          .filter((entry) => entry.contextRefs?.includes(contextItem.key))
          .map((entry) => entry.montageMs),
        app,
      }),
    )
    .join("\n");
  return `  <aside class="context" id="context" aria-label="Kontext">
    <div class="context-header"><span class="context-mark" aria-hidden="true">K</span><h2>Kontext</h2><span class="context-note">ohne Uhrzeit</span><span class="grow"></span><button class="button icon" id="context-close" type="button" ${isApp ? 'aria-label="Kontext ausblenden" title="Kontext ausblenden"' : 'aria-label="Kontext schließen"'}>${CLOSE_ICON}</button></div>
    <ol class="context-list" id="context-list">
${contextItemsHtml}
    </ol>
    <p class="context-hint">Ein Verweis im Einsatztranskript springt hierher.</p>
  </aside>`;
}

/** One item of the column: number, name, details, images and text. */
function formatContextItemHtml(input: ContextItemInput): string {
  const { contextItem, contextItemTarget, stills, mentionsMontageMs, app } = input;
  const { elementId, contextPosition, name } = contextItemTarget;
  // The app says only what differs from the full text (`short-line.ts`).
  const body = app ? omitFullTextLabel(contextItem.body) : contextItem.body;
  const detailsHtml = contextItem.details
    ? `<p class="context-details">${formatContextDetailsHtml(contextItem.details, mentionsMontageMs)}</p>`
    : "";
  const imagesHtml = formatImagesHtml(
    { imageRefs: contextItem.images, stills, caption: `Kontext · ${name}`, isScanOnly: false },
    app?.imageRefsToLoad,
  );
  return `<li class="context-item" id="${elementId}"><h3><span class="context-number">K ${contextPosition}</span> ${escapeHtml(name)}</h3>${detailsHtml}${imagesHtml}${body ? `<p class="body">${escapeHtml(body)}</p>` : ""}</li>`;
}

/**
 * Details of the context item; the times after “erwähnt um” (mentioned at) jump to the mentioning line. “Uhr” stands
 * once, in the last of them; the name of each button has it.
 */
function formatContextDetailsHtml(details: string, mentionsMontageMs: readonly number[]): string {
  const text = toContextDetailsWithClockWord(details, "screen").replace(/^[\s·,]+/, "");
  const match = /^(.*erwähnt um )(.+)$/s.exec(text);
  const plainTimeTexts = match?.[2]!.split(", ") ?? [];
  if (!match || plainTimeTexts.length !== mentionsMontageMs.length) return escapeHtml(text);
  return `${escapeHtml(match[1]!)}${plainTimeTexts
    .map((plainTimeText, index) => {
      const nameAttribute = plainTimeText.endsWith(CLOCK_WORD_ON_SCREEN)
        ? ""
        : ` aria-label="${escapeHtml(plainTimeText)}${CLOCK_WORD_ON_SCREEN}"`;
      return `<button class="tabular-digits" type="button"${nameAttribute} data-m="${Math.round(mentionsMontageMs[index]!)}" title="Zur Stelle im Einsatztranskript">${escapeHtml(plainTimeText)}</button>`;
    })
    .join(", ")}`;
}
