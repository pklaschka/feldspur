/** The lines of the session transcript as HTML for the viewer's page (`html.ts`), one `<li>` per entry. */
import type { Id } from "@feldspur/core";
import { SECOND_DURATION_MS, toPlainTimeString } from "@feldspur/core/time";
import { toLineTextWithClockWord, toTextWithClockWord } from "../clock-word.ts";
import {
  type ImageRef,
  type SessionTranscript,
  type SessionTranscriptEntry,
  type SessionTranscriptEntryOrigin,
  formatTimeMark,
} from "../session-transcript.ts";
import type { Still } from "../stills.ts";
import type { ContextItemTarget } from "./context-html.ts";
import { DEVICE_CLOCK_SYNC_ACTION_NAME } from "./runtime.ts";
import {
  ICON,
  escapeHtml,
  formatIconSvg,
  formatKeyTooltipAttributes,
  formatSvg,
  formatVideoTime,
} from "./html-parts.ts";
import { formatImagesHtml } from "./images-html.ts";
import { type ShortLine, getShortLine } from "./short-line.ts";
import { formatDisplayDay, getPlainDateTimeMsAtMontage } from "./viewer-data.ts";

/** What the lines of the page share. */
export interface SessionTranscriptEntriesInput {
  sessionTranscript: SessionTranscript;
  /** Images per line, see `ViewerOptions.stills`. */
  stills: ReadonlyMap<SessionTranscriptEntry, readonly (Still | null)[]>;
  /** The context items a line can lead to, by their key (`SessionTranscriptEntry.contextRefs`). */
  contextItemTargetByKey: ReadonlyMap<string, ContextItemTarget>;
  /** What the lines have in the app only: short wording, pencil, “Uhr abgleichen”. `null`: the HTML file. */
  app: {
    /** Takes in the images the app has to load, in the order of their `data-img` numbers. */
    imageRefsToLoad: ImageRef[];
    /** See `ViewerOptions.uncertainPlacementSourceIds`. */
    uncertainPlacementSourceIds: ReadonlySet<Id>;
    /** See `ViewerOptions.diaryEntryLabelById`. */
    diaryEntryLabelById: ReadonlyMap<Id, string>;
  } | null;
}

/** One line, with what is worked out for it alone. */
interface SessionTranscriptLine {
  sessionTranscriptEntry: SessionTranscriptEntry;
  /** Only in the app: the line in its short form, as the design writes it. `null`: in its full wording. */
  shortLine: ShortLine | null;
  /** Whether a transcript line names its recording: only where that differs from the transcript line before it. */
  isSourceNamed: boolean;
  /** “15.09.” at the first line of each day of a session that runs past midnight; `null` at every other line. */
  dayText: string | null;
}

/**
 * The day before the time of the first line of each day (as the strip with the whole session names the day at midnight),
 * by the entry. Empty for a session on a single day: there the time alone says enough. The head of an episode carries
 * none, the line below it does.
 */
function getDayTextByEntry({
  plan,
  sessionTranscriptEntries,
}: SessionTranscript): ReadonlyMap<SessionTranscriptEntry, string> {
  const dayTextByEntry = new Map<SessionTranscriptEntry, string>();
  let lastDayText = "";
  for (const entry of sessionTranscriptEntries) {
    if (entry.kind === "episode") continue;
    // By the line's own time where it has one: in a skipped gap the montage stands still at the gap's start.
    const dayText = formatDisplayDay(
      entry.origin?.plainDateTimeMs ?? getPlainDateTimeMsAtMontage(plan, entry.montageMs),
    );
    if (dayText !== lastDayText) dayTextByEntry.set(entry, dayText);
    lastDayText = dayText;
  }
  return dayTextByEntry.size > 1 ? dayTextByEntry : new Map();
}

/** All lines of the session transcript, in their order. */
export function formatSessionTranscriptEntriesHtml(input: SessionTranscriptEntriesInput): string {
  const { sessionTranscript, app } = input;
  const dayTextByEntry = getDayTextByEntry(sessionTranscript);
  let lastSourceName = "";
  return sessionTranscript.sessionTranscriptEntries
    .map((entry, sessionTranscriptEntryIndex) => {
      const sourceName = entry.kind === "line" ? entry.head : "";
      const isSourceNamed = sourceName !== "" && sourceName !== lastSourceName;
      if (isSourceNamed) lastSourceName = sourceName;
      const shortLine = app ? getShortLine(sessionTranscript, entry, app.diaryEntryLabelById) : null;
      const dayText = dayTextByEntry.get(entry) ?? null;
      return formatEntryHtml(
        input,
        { sessionTranscriptEntry: entry, shortLine, isSourceNamed, dayText },
        sessionTranscriptEntryIndex,
      );
    })
    .join("\n");
}

/**
 * A line as `<li>`: margin column with time of day (button for jumping), icon of the line kind, text, and in the app
 * the pencil. The script reads `data-m` (ms video time), `data-i` (index of the entry) and the class `kind-<kind>`.
 */
function formatEntryHtml(
  input: SessionTranscriptEntriesInput,
  line: SessionTranscriptLine,
  sessionTranscriptEntryIndex: number,
): string {
  const { sessionTranscriptEntry } = line;
  const contentHtml =
    sessionTranscriptEntry.kind === "episode"
      ? formatEpisodeContentHtml(input.sessionTranscript, line)
      : formatLineContentHtml(input, line);
  const pencilHtml = input.app && sessionTranscriptEntry.origin ? formatPencilHtml(sessionTranscriptEntry.origin) : "";
  return `<li class="transcript-line kind-${sessionTranscriptEntry.kind}" data-i="${sessionTranscriptEntryIndex}" data-m="${Math.round(sessionTranscriptEntry.montageMs)}">${formatTimeButtonHtml(input.sessionTranscript, line)}${formatKindIconHtml(sessionTranscriptEntry)}<div class="line-content">${contentHtml}</div>${pencilHtml}</li>`;
}

/** “10:16”, when a diary entry was noted, from its time text “10:16 (notiert, bezieht sich auf ca. 10:01–10:16)”. */
const getNotedAtPlainTimeString = ({ plainTimeString }: SessionTranscriptEntry) => plainTimeString.slice(0, 5);

/**
 * The time in the margin, a button that jumps there, in three notations: time of day, video time, time mark as in the
 * .docx. Which one is visible is chosen in the viewer under “Ansicht” (view) (CSS via `data-line-time`). The day stands
 * above the time of day where a new one begins.
 */
function formatTimeButtonHtml(
  { plan }: SessionTranscript,
  { sessionTranscriptEntry, dayText }: SessionTranscriptLine,
): string {
  const plainTimeText = toTextWithClockWord(
    sessionTranscriptEntry.kind === "diary"
      ? getNotedAtPlainTimeString(sessionTranscriptEntry)
      : (sessionTranscriptEntry.plainTimeString.split("–")[0] ?? "") ||
          toPlainTimeString(getPlainDateTimeMsAtMontage(plan, sessionTranscriptEntry.montageMs)),
    "screen",
  );
  const moment = dayText ? `${dayText} ${plainTimeText}` : plainTimeText;
  const label = sessionTranscriptEntry.kind === "end" ? "Zum Ende springen" : `Zu ${moment} springen`;
  const dayHtml = dayText ? `<span class="line-day">${dayText}</span>` : "";
  return `<button class="line-time-button tabular-digits" type="button" aria-label="${escapeHtml(label)}"><span class="line-plain-time">${dayHtml}${escapeHtml(plainTimeText)}</span><span class="line-video-time">${formatVideoTime(sessionTranscriptEntry.montageMs)}</span><span class="line-time-mark">${formatTimeMark(sessionTranscriptEntry.montageMs)}</span></button>`;
}

/** The icon of the line kind; a dot at a transcript line. */
function formatKindIconHtml(entry: SessionTranscriptEntry): string {
  const iconKind = entry.kind === "start" ? (entry.head.startsWith("Video") ? "video" : "audio") : entry.kind;
  const iconHtml = entry.kind === "line" ? '<i class="dot"></i>' : ICON[iconKind] ? formatIconSvg(iconKind) : "";
  return `<span class="line-kind-icon" aria-hidden="true">${iconHtml}</span>`;
}

/** Episode head with a small site map: one strip per section, as wide as its duration, this episode emphasized. */
function formatEpisodeContentHtml(
  { plan }: SessionTranscript,
  { sessionTranscriptEntry, shortLine }: SessionTranscriptLine,
): string {
  const episodeNumber =
    sessionTranscriptEntry.origin?.kind === "episode" ? sessionTranscriptEntry.origin.episodeNumber : 0;
  const episodeCount = plan.segments.filter((segment) => segment.kind === "episode").length;
  const stripsHtml = plan.segments
    .map((segment) => {
      const className = segment.kind === "episode" ? (segment.episode.index === episodeNumber ? "on" : "") : "gap";
      const durationSeconds = (segment.endPlainDateTimeMs - segment.startPlainDateTimeMs) / SECOND_DURATION_MS;
      return `<i class="${className}" style="flex:${Math.max(1, Math.round(durationSeconds))} 1 0"></i>`;
    })
    .join("");
  const rangeHtml = shortLine
    ? `<span class="body tabular-digits" title="${escapeHtml(shortLine.details)}">${escapeHtml(shortLine.title)}</span>${formatShortLineDetailsHtml(shortLine)}`
    : `<span class="body tabular-digits">${escapeHtml(toLineTextWithClockWord(sessionTranscriptEntry, "screen"))}</span>`;
  return `<h2>${escapeHtml(sessionTranscriptEntry.head)}</h2>${rangeHtml}<span class="where" title="Episode ${episodeNumber} von ${episodeCount}">${stripsHtml}</span>`;
}

/** Everything beside the margin at a line that is no episode head: title, speaker, text, context and images. */
function formatLineContentHtml(input: SessionTranscriptEntriesInput, line: SessionTranscriptLine): string {
  const { sessionTranscriptEntry, shortLine } = line;
  const lineText = shortLine ? shortLine.body : toLineTextWithClockWord(sessionTranscriptEntry, "screen");
  const speakerPrefix =
    sessionTranscriptEntry.kind === "line" && sessionTranscriptEntry.speaker
      ? `${sessionTranscriptEntry.speaker}: `
      : "";
  const hasSpeaker = speakerPrefix !== "" && lineText.startsWith(speakerPrefix);
  const text = hasSpeaker ? lineText.slice(speakerPrefix.length) : lineText;
  return [
    shortLine ? formatShortLineHeadHtml(shortLine, sessionTranscriptEntry.kind) : formatFullLineHeadHtml(line),
    hasSpeaker ? `<span class="speaker">${escapeHtml(speakerPrefix)}</span>` : "",
    formatUncertainMarkHtml(input, sessionTranscriptEntry),
    formatInlineTimeHtml(line),
    // A diary entry, and what follows the title of a short photo line (photo stack, description), starts on a line of
    // its own.
    sessionTranscriptEntry.kind === "diary" || (shortLine && sessionTranscriptEntry.kind === "photo" && text)
      ? "<br>"
      : "",
    formatTextWithContextRefsHtml(input, line, text),
    formatImagesHtml(
      {
        imageRefs: sessionTranscriptEntry.images,
        stills: input.stills.get(sessionTranscriptEntry) ?? [],
        caption: `${sessionTranscriptEntry.head} · ${toTextWithClockWord(sessionTranscriptEntry.kind === "diary" ? getNotedAtPlainTimeString(sessionTranscriptEntry) : sessionTranscriptEntry.plainTimeString, "screen")}`,
        isScanOnly: /: nur Scan$|^nur Scan/.test(sessionTranscriptEntry.body),
      },
      input.app?.imageRefsToLoad,
    ),
  ].join("");
}

/** The front of a line in its full wording: its title, at a transcript line the recording. */
function formatFullLineHeadHtml({ sessionTranscriptEntry, isSourceNamed }: SessionTranscriptLine): string {
  if (sessionTranscriptEntry.kind !== "line") {
    const separator = sessionTranscriptEntry.kind === "diary" || sessionTranscriptEntry.kind === "card" ? "" : ": ";
    return `<span class="line-title">${escapeHtml(sessionTranscriptEntry.head)}${separator}</span>`;
  }
  return isSourceNamed
    ? `<span class="source" title="Mitschrift aus ${escapeHtml(sessionTranscriptEntry.head)}">${escapeHtml(sessionTranscriptEntry.head)}</span> `
    : "";
}

/** Only in the app: Feldspur only assumes where this file lies. The button reports, the room leads to the clock. */
function formatUncertainMarkHtml({ app }: SessionTranscriptEntriesInput, { kind, origin }: SessionTranscriptEntry) {
  const isUncertain =
    (kind === "photo" || kind === "start") &&
    origin?.kind === "source" &&
    app?.uncertainPlacementSourceIds.has(origin.id);
  return isUncertain
    ? `<span class="uncertain-mark">Lage unsicher</span> <button class="link-button" type="button" data-action="${DEVICE_CLOCK_SYNC_ACTION_NAME}">Uhr abgleichen</button> `
    : "";
}

/** The times behind the title in the full wording: what a diary entry refers to, and from when to when a gap lasts. */
function formatInlineTimeHtml({ sessionTranscriptEntry, shortLine }: SessionTranscriptLine): string {
  if (shortLine) return "";
  if (sessionTranscriptEntry.kind === "diary") {
    const notedText = sessionTranscriptEntry.plainTimeString.replace(/^\S+ \(/, "").replace(/\)$/, "");
    return notedText === sessionTranscriptEntry.plainTimeString
      ? ""
      : `<span class="inline-plain-time tabular-digits"> · ${escapeHtml(toTextWithClockWord(notedText, "screen"))}</span>`;
  }
  return sessionTranscriptEntry.kind === "card" && sessionTranscriptEntry.plainTimeString
    ? `<span class="inline-plain-time tabular-digits"> · ${escapeHtml(toTextWithClockWord(sessionTranscriptEntry.plainTimeString, "screen"))} · </span>`
    : "";
}

/**
 * The text of a line with its references to context items. In the text they stand at the end of the entry's own text
 * (that is how the .docx needs it; margin notes may follow on lines of their own). Here they are cut out and replaced
 * by buttons that open the context at that place: right after the entry's own text, before its margin notes. The text
 * after the buttons is a second `.body`, so that the search finds margin notes too (`runtime.ts` searches every
 * `.body`).
 */
function formatTextWithContextRefsHtml(
  { contextItemTargetByKey }: SessionTranscriptEntriesInput,
  { sessionTranscriptEntry, shortLine }: SessionTranscriptLine,
  text: string,
): string {
  const contextItemTargets = (sessionTranscriptEntry.contextRefs ?? []).flatMap((contextRef) => {
    const contextItemTarget = contextItemTargetByKey.get(contextRef);
    return contextItemTarget ? [contextItemTarget] : [];
  });
  const refsText = ` → Kontext: ${contextItemTargets.map(({ name }) => name).join("; ")}`;
  const refsTextIndex = contextItemTargets.length ? text.lastIndexOf(refsText) : -1;
  const hasRefs = refsTextIndex >= 0;
  const ownText = hasRefs ? text.slice(0, refsTextIndex) : text;
  const textAfterRefs = hasRefs ? text.slice(refsTextIndex + refsText.length) : "";
  const contextButtonsHtml = contextItemTargets.map(
    ({ elementId, contextPosition, name }) =>
      `<button class="context-ref" type="button" data-ctx="${elementId}" aria-label="Kontext zeigen: ${escapeHtml(name)}"><span class="context-mark" aria-hidden="true">→ K ${contextPosition}</span>${escapeHtml(name)}</button>`,
  );
  return [
    // A short line whose text is all in its title has no text of its own.
    ownText || !shortLine ? `<span class="body">${escapeHtml(ownText)}</span>` : "",
    hasRefs ? `<span class="context-refs"> ${contextButtonsHtml.join(" ")}</span>` : "",
    textAfterRefs ? `<span class="body">${escapeHtml(textAfterRefs)}</span>` : "",
  ].join("");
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
  const { shortLabel } = shortLine;
  const formatLabelHtml = (attribute = "") =>
    shortLabel
      ? `<span class="source source-${shortLabel.kind}"${attribute}>${escapeHtml(shortLabel.text)}</span>`
      : "";
  if (kind === "line") return `${formatLabelHtml(titleAttribute)} `;
  const label = formatLabelHtml();
  if (kind === "diary")
    return `<span class="line-title"${titleAttribute}>${label}</span> <span class="inline-plain-time tabular-digits">${escapeHtml(shortLine.title)}</span>${formatShortLineDetailsHtml(shortLine)}`;
  return `<span class="line-title"${titleAttribute}>${label}${label ? " " : ""}${escapeHtml(shortLine.title)}</span>${formatShortLineDetailsHtml(shortLine)} `;
}

/**
 * Only in the app: the pencil, the way to where this line is made. Its name and tooltip say where it leads.
 */
function formatPencilHtml(origin: SessionTranscriptEntryOrigin): string {
  const editHint = getEditHint(origin);
  return `<button class="edit" type="button" ${formatKeyTooltipAttributes(`${editHint} (Taste E)`, `${editHint} `, ["E"])} aria-label="${escapeHtml(editHint)}">${formatSvg("M3 13l.6-2.9 7-7a1.4 1.4 0 0 1 2 0l.3.3a1.4 1.4 0 0 1 0 2l-7 7ZM9.6 4.1l2.3 2.3")}</button>`;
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
