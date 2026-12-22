/** The lines of the session transcript as HTML for the viewer's page (`html.ts`), with their images. */
import { ICON, escapeHtml, formatIconSvg, formatSvg, formatVideoTime } from "./html-parts.ts";
import { type Id } from "@feldspur/core";
import {
  type ImageRef,
  type SessionTranscript,
  type SessionTranscriptEntry,
  type SessionTranscriptEntryOrigin,
  formatTimeMark,
} from "../session-transcript.ts";
import { type ShortLine, getShortLine } from "./short-line.ts";
import { type Still } from "../stills.ts";
import { getPlainDateTimeMsAtMontage } from "./viewer-data.ts";
import { toPlainTimeString } from "@feldspur/core/time";

/** An embedded image as a button (the script enlarges it), named by `caption`; without an image the note text `missing`. */
function formatImageButtonHtml(still: Still | null, caption: string, alt: string, missing: string): string {
  if (!still) return `<span class="no-image">${escapeHtml(missing)}</span>`;
  const source = `data:image/jpeg;base64,${still.data.toString("base64")}`;
  return `<button class="image" type="button" aria-label="Bild vergrößern: ${escapeHtml(caption)}"><img src="${source}" width="${still.width}" height="${still.height}" alt="${escapeHtml(alt)}" loading="lazy" decoding="async"></button>`;
}

/**
 * All images of a line or a context item. `scanOnly`: diary page available only as a scan.
 * `lazy` (app only): instead of embedded images empty `<img data-img="n">`; the list collects what has to be loaded for
 * them.
 */
export function formatImagesHtml(
  refs: SessionTranscriptEntry["images"],
  stills: (Still | null)[],
  caption: string,
  scanOnly: boolean,
  lazy?: ImageRef[],
): string {
  if (!refs.length) return "";
  const alt = scanOnly ? `${caption} (nur Scan, nicht abgetippt)` : caption;
  if (lazy)
    return `<div class="images">${refs
      .map(
        (imageRef) =>
          `<button class="image" type="button" aria-label="Bild vergrößern: ${escapeHtml(alt)}"><img data-img="${lazy.push(imageRef) - 1}" alt="${escapeHtml(imageRef.imageDescription ?? alt)}"></button>`,
      )
      .join("")}</div>`;
  return `<div class="images">${refs
    .map((imageRef, index) =>
      formatImageButtonHtml(
        stills[index] ?? null,
        alt,
        imageRef.imageDescription ?? alt,
        `[Scan ${imageRef.diaryEntryFrame ? `S. ${imageRef.diaryEntryFrame.scanPageIndex + 1} ` : ""}nicht eingebettet, siehe Originaldatei]`,
      ),
    )
    .join("")}</div>`;
}

/**
 * A line of the session transcript as `<li>`: margin column with time of day (button for jumping), icon of the line
 * kind,
 * text. The script reads `data-m` (ms video time) and the class `k-<kind>` to match the line to the video.
 * `contextLookup`: context items that can be referred to (key → element ID or name).
 * `lastSourceName`: most recently named recording across the lines, so its name only appears when it changes.
 * `lazy`, `uncertainSourceIds`, `diaryEntryLabelById`: only in the app, see `ViewerOptions`.
 */
export function formatEntryHtml(
  sessionTranscript: SessionTranscript,
  entry: SessionTranscriptEntry,
  entryIndex: number,
  stills: (Still | null)[],
  contextLookup: { keyToId: Map<string, string>; names: Map<string, string> },
  lastSourceName: { name: string },
  lazy?: ImageRef[],
  uncertainSourceIds?: ReadonlySet<Id>,
  diaryEntryLabelById?: ReadonlyMap<Id, string>,
): string {
  const plainDateTimeMs = getPlainDateTimeMsAtMontage(sessionTranscript.plan, entry.montageMs);
  // Only in the app: the line in its short form, as the design writes it.
  const shortLine = lazy ? getShortLine(sessionTranscript, entry, diaryEntryLabelById ?? new Map()) : null;
  const gutter =
    entry.kind === "diary"
      ? entry.plainTimeString.slice(0, 5)
      : (entry.plainTimeString.split("–")[0] ?? "") || toPlainTimeString(plainDateTimeMs);
  const jump = entry.kind === "end" ? "Zum Ende springen" : `Zu ${gutter} springen`;
  // Three notations of the position (time of day, video time, time mark as in the .docx); which one is visible is
  // chosen
  // in the viewer under “Ansicht” (view) (CSS via `data-line-time`).
  const timeButton = `<button class="line-time-button tabular-digits" type="button" aria-label="${escapeHtml(jump)}"><span class="line-plain-time">${escapeHtml(gutter)}</span><span class="line-video-time">${formatVideoTime(entry.montageMs)}</span><span class="line-time-mark">${formatTimeMark(entry.montageMs)}</span></button>`;
  const glyph =
    entry.kind === "start"
      ? formatIconSvg(entry.head.startsWith("Video") ? "video" : "audio")
      : entry.kind === "line"
        ? '<i class="dot"></i>'
        : ICON[entry.kind]
          ? formatIconSvg(entry.kind)
          : "";
  const glyphSpan = `<span class="line-kind-icon" aria-hidden="true">${glyph}</span>`;
  let textHtml = "";
  if (entry.kind === "episode") {
    // Episode head with a small site map: one strip per section, as wide as its duration, this episode emphasized.
    const episodeNumber = Number(/\d+/.exec(entry.head)?.[0] ?? 0);
    const episodeCount = sessionTranscript.plan.segments.filter((segment) => segment.kind === "episode").length;
    const position = sessionTranscript.plan.segments
      .map((segment) => {
        const className = segment.kind === "episode" ? (segment.episode.index === episodeNumber ? "on" : "") : "gap";
        return `<i class="${className}" style="flex:${Math.max(1, Math.round((segment.endPlainDateTimeMs - segment.startPlainDateTimeMs) / 1000))} 1 0"></i>`;
      })
      .join("");
    const episodeRange = shortLine
      ? `<span class="body tabular-digits" title="${escapeHtml(shortLine.details)}">${escapeHtml(shortLine.title)}</span>${formatShortLineDetailsHtml(shortLine)}`
      : `<span class="body tabular-digits">${escapeHtml(entry.body)}</span>`;
    textHtml = `<h2>${escapeHtml(entry.head)}</h2>${episodeRange}<span class="where" title="Episode ${episodeNumber} von ${episodeCount}">${position}</span>`;
  } else {
    let body = shortLine ? shortLine.body : entry.body;
    if (shortLine) textHtml += formatShortLineHeadHtml(shortLine, entry.kind);
    else if (entry.kind === "line") {
      if (entry.head && entry.head !== lastSourceName.name)
        textHtml += `<span class="source" title="Mitschrift aus ${escapeHtml(entry.head)}">${escapeHtml(entry.head)}</span> `;
      if (entry.head) lastSourceName.name = entry.head;
    } else
      textHtml += `<span class="line-title">${escapeHtml(entry.head)}${entry.kind === "diary" || entry.kind === "card" ? "" : ": "}</span>`;
    if (entry.kind === "line" && entry.speaker && body.startsWith(`${entry.speaker}: `)) {
      textHtml += `<span class="speaker">${escapeHtml(entry.speaker)}: </span>`;
      body = body.slice(entry.speaker.length + 2);
    }
    // Only in the app: Feldspur only assumes where this file lies. The button reports, the room leads to the clock.
    if (
      lazy &&
      (entry.kind === "photo" || entry.kind === "start") &&
      entry.origin?.kind === "source" &&
      uncertainSourceIds?.has(entry.origin.id)
    )
      textHtml += `<span class="uncertain-mark">Lage unsicher</span> <button class="link-button" type="button" data-action="sync-device-clock">Uhr abgleichen</button> `;
    if (entry.kind === "diary") {
      const rest = entry.plainTimeString.replace(/^\S+ \(/, "").replace(/\)$/, "");
      if (!shortLine && rest !== entry.plainTimeString)
        textHtml += `<span class="inline-plain-time tabular-digits"> · ${escapeHtml(rest)}</span>`;
      textHtml += "<br>";
    }
    // A short photo line: what follows its title (photo stack, description) starts on a line of its own.
    if (shortLine && entry.kind === "photo" && body) textHtml += "<br>";
    if (!shortLine && entry.kind === "card" && entry.plainTimeString)
      textHtml += `<span class="inline-plain-time tabular-digits"> · ${escapeHtml(entry.plainTimeString)} · </span>`;
    // The reference to context items is in the text at the end of the entry's own text (that is how the .docx needs
    // it; margin notes may follow on lines of their own). Here it is cut out and replaced by buttons that open the
    // context window at that place: right after the entry's own text, before its margin notes. The text after the
    // buttons is a second `.body`, so that the search finds margin notes too (`runtime.ts` searches every `.body`).
    const refs = (entry.contextRefs ?? []).filter((contextRef) => contextLookup.keyToId.has(contextRef));
    const refText = ` → Kontext: ${refs.map((contextRef) => contextLookup.names.get(contextRef)).join("; ")}`;
    const refTextIndex = refs.length ? body.lastIndexOf(refText) : -1;
    const ownText = refTextIndex >= 0 ? body.slice(0, refTextIndex) : body;
    const textAfterRefs = refTextIndex >= 0 ? body.slice(refTextIndex + refText.length) : "";
    // A short line whose text is all in its title has no text of its own.
    if (ownText || !shortLine) textHtml += `<span class="body">${escapeHtml(ownText)}</span>`;
    if (refTextIndex >= 0)
      textHtml += `<span class="context-refs"> ${refs
        .map(
          (contextRef) =>
            `<button class="context-ref" type="button" data-ctx="${contextLookup.keyToId.get(contextRef)}" aria-label="Kontext zeigen: ${escapeHtml(contextLookup.names.get(contextRef)!)}"><span class="context-mark" aria-hidden="true">→ K ${contextLookup.keyToId.get(contextRef)!.replace(/^ctx-/, "")}</span>${escapeHtml(contextLookup.names.get(contextRef)!)}</button>`,
        )
        .join(" ")}</span>`;
    if (textAfterRefs) textHtml += `<span class="body">${escapeHtml(textAfterRefs)}</span>`;
    textHtml += formatImagesHtml(
      entry.images,
      stills,
      `${entry.head} · Uhrzeit ${entry.kind === "diary" ? entry.plainTimeString.slice(0, 5) : entry.plainTimeString}`,
      /: nur Scan$|^nur Scan/.test(entry.body),
      lazy,
    );
  }
  // Only in the app: the pencil, the way to where this line is made. Its tooltip says where it leads.
  const editHint = lazy && entry.origin ? getEditHint(entry.origin) : "";
  const edit = editHint
    ? `<button class="edit" type="button" title="${escapeHtml(editHint)} (Taste E)" aria-label="${escapeHtml(editHint)}">${formatSvg("M3 13l.6-2.9 7-7a1.4 1.4 0 0 1 2 0l.3.3a1.4 1.4 0 0 1 0 2l-7 7ZM9.6 4.1l2.3 2.3")}</button>`
    : "";
  return `<li class="transcript-line kind-${entry.kind}" data-i="${entryIndex}" data-m="${Math.round(entry.montageMs)}">${timeButton}${glyphSpan}<div class="line-content">${textHtml}</div>${edit}</li>`;
}

/**
 * What a short line leaves out, for those who do not see its tooltip: the same words, read out after the short form.
 */
const formatShortLineDetailsHtml = (shortLine: ShortLine) =>
  shortLine.details ? `<span class="visually-hidden"> (${escapeHtml(shortLine.details)}) </span>` : "";

/**
 * The front of a short line (only in the app): the short label in the colour of its kind, then the few words of the
 * title. What the short form leaves out is the tooltip, and stands hidden behind it for screen readers. A transcript
 * line carries only the label (nothing of it is left out, the tooltip names recording, device and file); at a diary
 * entry the times stand small behind the label, as the design shows them.
 */
function formatShortLineHeadHtml(shortLine: ShortLine, kind: SessionTranscriptEntry["kind"]): string {
  const titleAttribute = shortLine.details ? ` title="${escapeHtml(shortLine.details)}"` : "";
  const label = shortLine.shortLabel
    ? `<span class="source source-${shortLine.shortLabel.kind}">${escapeHtml(shortLine.shortLabel.text)}</span>`
    : "";
  if (kind === "line")
    return `<span class="source source-${shortLine.shortLabel?.kind ?? ""}"${titleAttribute}>${escapeHtml(shortLine.shortLabel?.text ?? "")}</span> `;
  if (kind === "diary")
    return `<span class="line-title"${titleAttribute}>${label}</span> <span class="inline-plain-time tabular-digits">${escapeHtml(shortLine.title)}</span>${formatShortLineDetailsHtml(shortLine)}`;
  return `<span class="line-title"${titleAttribute}>${label}${label ? " " : ""}${escapeHtml(shortLine.title)}</span>${formatShortLineDetailsHtml(shortLine)} `;
}

/**
 * Name and tooltip of the pencil per origin of the line: it names the room the line is made in. The room “Vorschau”
 * (preview) of the app builds the matching address from the same origin.
 */
function getEditHint(origin: SessionTranscriptEntryOrigin): string {
  if (origin.kind === "source")
    return origin.isPhoto ? "Dieses Foto in der Transkription öffnen" : "Diese Aufnahme auf der Zeitachse zeigen";
  return EDIT_HINT[origin.kind];
}
const EDIT_HINT: Record<Exclude<SessionTranscriptEntryOrigin["kind"], "source">, string> = {
  line: "Diese Zeile in der Transkription bearbeiten",
  diary: "Diesen Eintrag in der Transkription bearbeiten",
  sync: "Den Anker dieser Aufnahme auf der Zeitachse zeigen",
  episode: "Diese Episode auf der Zeitachse zeigen",
};
