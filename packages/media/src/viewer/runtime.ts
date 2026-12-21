/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
/**
 * Behaviour of the viewer in the browser. The function is written into the HTML file via Function#toString and
 * called there. Therefore: no imports at runtime (types only), no references to other parts of this module, and only
 * language features and web APIs that all current browsers know (not only Chromium). What only some browsers can do
 * (file access, WebCodecs) is checked first.
 *
 * The DOM types apply to the whole package through the reference above; please do not use them in Node code anyway.
 *
 * Context: part of the viewer from the “Ausgeben” (export) step. `viewerScript` (`packages/media/src/viewer/html.ts`)
 * embeds the function. In the app the same function runs in the room “Vorschau” (preview, issue #131): there the UI calls it in a frame of its own and gives it, with `ViewerHost`, a playback from the originals
 * instead of the montage video. The HTML skeleton with all IDs and the data (`viewerData`, type `ViewerData`) come from
 * `html.ts`, the look from `style.ts`. Structure below: helpers, state (`state`), lines, context, images, timeline,
 * video, audio tracks, search, view, keyboard shortcuts, start. There is no framework: the script sets `data-`
 * attributes and CSS variables, the CSS does the rest. Comments inside the function can end up in the exported HTML
 * file, so keep them sparse there.
 */
import type { ViewerData } from "./html.ts";
import type { Mp4AudioInfo, Mp4AudioTrack, readMp4Audio } from "./mp4-audio.ts";

/**
 * What the app gives the viewer instead of the video file (“Vorschau” (preview) step). The HTML file has no such thing.
 */
export interface ViewerHost {
  /** Playback with the properties and events of a `<video>`, as far as the viewer uses them. */
  video: HTMLVideoElement;
  /** Solo and mute: the audio tracks (index like `ViewerData.audio`) that should be audible; null = all. */
  mix: (tracks: number[] | null) => void;
}

/**
 * Entry point of the viewer, called once when the page loads. `readMp4` is `readMp4Audio`
 * (`packages/media/src/viewer/mp4-audio.ts`), passed as an argument because the function must not know anything from
 * outside. Times without suffix are seconds of video time here (like `video.currentTime`), the data in `viewerData` on
 * the other hand ms.
 */
export function runViewer(readMp4: typeof readMp4Audio, host?: ViewerHost): void {
  // ───── Hilfen ─────
  const getElement = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const createElement = (tag: string, className?: string, text?: string | number) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = String(text);
    return node;
  };
  const padTwoDigits = (value: number) => String(value).padStart(2, "0");
  const viewerData = JSON.parse(getElement("feldspur-daten").textContent || "{}") as ViewerData;
  // Remember access to the video under the first two blocks of the montage ID: they stand for the video,
  // the third block only for the text state.
  const videoKey = viewerData.montageId.split("-").slice(0, 3).join("-");
  const DURATION_SECONDS = Math.max(0.001, viewerData.durationMs / 1000);
  const clamp = (seconds: number) => Math.min(DURATION_SECONDS, Math.max(0, seconds));
  /** Session time (`plainDateTimeMs`) at a position of the video (s); in a card it stands still. */
  const getPlainDateTimeMsAt = (seconds: number) => {
    const montageMs = seconds * 1000;
    const segment =
      viewerData.segments.find((viewerSegment) => montageMs >= viewerSegment.m0 && montageMs < viewerSegment.m1) ??
      viewerData.segments[viewerData.segments.length - 1];
    if (!segment) return 0;
    return segment.k === "c" ? segment.c0 : segment.c0 + Math.min(montageMs - segment.m0, segment.c1 - segment.c0);
  };
  const toPlainTimeString = (plainDateTimeMs: number, withSeconds = true) =>
    new Date(plainDateTimeMs).toISOString().slice(11, withSeconds ? 19 : 16);
  const toPlainTimeStringAt = (seconds: number, withSeconds = true) =>
    toPlainTimeString(getPlainDateTimeMsAt(seconds), withSeconds);
  const formatVideoTime = (seconds: number) => {
    const wholeSeconds = Math.floor(seconds);
    return `${Math.floor(wholeSeconds / 3600)}:${padTwoDigits(Math.floor(wholeSeconds / 60) % 60)}:${padTwoDigits(wholeSeconds % 60)}`;
  };
  const formatTimeMark = (seconds: number) => {
    const tenths = Math.round(seconds * 10);
    const wholeSeconds = Math.floor(tenths / 10);
    return `#${padTwoDigits(Math.floor(wholeSeconds / 3600))}:${padTwoDigits(Math.floor(wholeSeconds / 60) % 60)}:${padTwoDigits(wholeSeconds % 60)}-${tenths % 10}#`;
  };
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const formatPercent = (seconds: number) => `${(seconds / DURATION_SECONDS) * 100}%`;
  const app = getElement("app");
  const video = host ? host.video : getElement<HTMLVideoElement>("video-element");
  const transcriptList = getElement("transcript");
  const scroller = getElement("scroll");

  // ───── Zustand ─────
  const state = {
    // Aktuelle Stelle in Sekunden Videozeit.
    time: 0,
    playing: false,
    rate: 1,
    // “Text läuft mit” (text follows): the session transcript scrolls to the current line.
    follow: true,
    // Index of the current line in `entries`, −1 = none.
    currentIndex: -1,
    query: "",
    hits: [] as { entry: Entry; mark: HTMLElement }[],
    hitIndex: -1,
    // Device tracks switched to solo and mute (index in `lanes`).
    solo: new Set<number>(),
    mute: new Set<number>(),
    // Audio tracks: only the mix · video known from earlier, access still to be confirmed · individual tracks granted.
    trackControl: (host ? "free" : "mix") as "mix" | "known" | "free",
    // Until then (performance.now) scrolling counts as triggered by the script and does not end following.
    scriptScrollUntil: 0,
    userMuted: false,
    volume: 1,
    // The montage video is not next to the HTML file or cannot be loaded.
    missing: false,
    // Visible section of the timeline (s) and its dimensions in px: width of the labels, width of the lane.
    viewFrom: 0,
    viewTo: DURATION_SECONDS,
    labelWidth: 0,
    trackWidth: 0,
    // Video file chosen by hand and, where the browser can, its file handle (for remembering access).
    picked: null as File | null,
    pickedHandle: null as FileSystemFileHandle | null,
    knownHandle: null as FileSystemFileHandle | null,
  };
  const RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];

  // ───── Lines (already in the page as HTML) ─────
  interface Entry {
    item: HTMLElement;
    time: number;
    kind: string;
    /**
     * The searchable parts of the line's text, each with its text as written: one, or for a diary entry with context
     * buttons two (its own text before the buttons, its margin notes after them). None for an episode head.
     */
    bodies: { node: HTMLElement; text: string }[];
  }
  const entries: Entry[] = [...transcriptList.children].map((node) => {
    const item = node as HTMLElement;
    const bodyNodes = item.classList.contains("kind-episode")
      ? []
      : [...item.querySelectorAll<HTMLElement>(".line-content > .body")];
    return {
      item,
      time: Number(item.dataset.m) / 1000,
      kind: (/\bkind-(\w+)/.exec(item.className) ?? ["", ""])[1]!,
      bodies: bodyNodes.map((bodyNode) => ({ node: bodyNode, text: bodyNode.textContent ?? "" })),
    };
  });
  const hiddenKinds = new Set<string>();
  // Start of a recording, sync note and card share one toggle (“Beginn, Sync, Leerlauf”).
  const GROUP_OF: Record<string, string> = { start: "tech", sync: "tech", card: "tech" };
  const isVisible = (entry: Entry) => !hiddenKinds.has(GROUP_OF[entry.kind] ?? entry.kind);
  entries.forEach((entry) =>
    entry.item.addEventListener("click", (event) => {
      const selection = getSelection();
      if ((selection && !selection.isCollapsed) || (event.target as HTMLElement).closest(".image, .context-ref, .edit"))
        return;
      seek(entry.time, true);
    }),
  );

  function fillText(node: HTMLElement, text: string): number {
    // Only text nodes, never innerHTML with data.
    node.textContent = "";
    const query = state.query.toLowerCase();
    if (!query) {
      node.textContent = text;
      return 0;
    }
    let from = 0;
    let matchCount = 0;
    const lowerText = text.toLowerCase();
    for (;;) {
      const index = lowerText.indexOf(query, from);
      if (index < 0) break;
      node.append(text.slice(from, index), createElement("mark", "", text.slice(index, index + query.length)));
      from = index + query.length;
      matchCount++;
    }
    node.append(text.slice(from));
    return matchCount;
  }

  // Show and hide line kinds
  const GROUPS: [string, string, string][] = [
    ["line", "Mitschrift", "var(--ink-2)"],
    ["diary", "Tagebuch", "var(--session-transcript-diary-color)"],
    ["photo", "Fotos", "var(--session-transcript-photo-color)"],
    ["tech", "Beginn, Sync, Leerlauf", "var(--session-transcript-start-color)"],
  ];
  for (const [group, label, color] of GROUPS) {
    const count = entries.filter((entry) => (GROUP_OF[entry.kind] ?? entry.kind) === group).length;
    if (!count) continue;
    const chip = createElement("label", "kind");
    const box = createElement("input") as HTMLInputElement;
    box.type = "checkbox";
    box.checked = true;
    box.dataset.n = String(count);
    box.dataset.k = group;
    chip.style.setProperty("--chip-color", color);
    chip.append(box, createElement("i"), label, createElement("span", "tabular-digits", count));
    box.addEventListener("change", () => {
      if (box.checked) hiddenKinds.delete(group);
      else hiddenKinds.add(group);
      transcriptList.classList.toggle(`no-${group}`, !box.checked);
      showFilterState();
      search();
    });
    getElement("chips").append(chip);
  }
  function showFilterState() {
    const uncheckedBoxes = [...getElement("chips").querySelectorAll<HTMLInputElement>("input:not(:checked)")];
    const hiddenCount = uncheckedBoxes.reduce(
      (hiddenSum, uncheckedBox) => hiddenSum + Number(uncheckedBox.dataset.n),
      0,
    );
    getElement("hidden-count").hidden = getElement("filtered").hidden = !uncheckedBoxes.length;
    getElement("hidden-count").textContent = `−${hiddenCount}`;
    getElement("filtered-text").textContent = `${hiddenCount} Zeilen sind ausgeblendet.`;
  }
  getElement("show-all").addEventListener("click", () => {
    getElement("chips")
      .querySelectorAll<HTMLInputElement>("input")
      .forEach((box) => {
        box.checked = true;
        transcriptList.classList.remove(`no-${box.dataset.k}`);
      });
    hiddenKinds.clear();
    showFilterState();
    search();
  });

  // ───── Kontext ─────
  const contextButton = document.getElementById("context-button");
  const contextItems = [...document.querySelectorAll<HTMLElement>(".context-item")].map((item) => {
    const body = item.querySelector<HTMLElement>(".body");
    return { li: item, body, text: body?.textContent ?? "" };
  });
  function toggleContext(shouldOpen?: boolean) {
    if (!contextButton) return;
    const isOpen = shouldOpen ?? app.dataset.context !== "open";
    app.dataset.context = isOpen ? "open" : "closed";
    contextButton.setAttribute("aria-expanded", String(isOpen));
    if (isOpen) getElement("context-close").focus({ preventScroll: true });
    else contextButton.focus({ preventScroll: true });
    requestAnimationFrame(layoutTimeline);
  }
  function openContext(id: string) {
    toggleContext(true);
    const item = document.getElementById(id);
    if (!item) return;
    item.scrollIntoView({ block: "start", behavior: reducedMotion.matches ? "auto" : "smooth" });
    item.classList.add("flash");
    setTimeout(() => item.classList.remove("flash"), 1600);
  }
  contextButton?.addEventListener("click", () => toggleContext());
  getElement("context-close").addEventListener("click", () => toggleContext(false));
  document.querySelectorAll<HTMLElement>(".context-details button[data-m]").forEach((button) =>
    button.addEventListener("click", () => {
      seek(Number(button.dataset.m) / 1000, true);
      if (innerWidth <= 860) toggleContext(false);
    }),
  );
  document.querySelectorAll<HTMLElement>(".context-ref[data-ctx]").forEach((button) =>
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      openContext(button.dataset.ctx!);
    }),
  );

  // ───── Images large ─────
  document.querySelectorAll<HTMLButtonElement>("button.image").forEach((button) =>
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      const image = button.querySelector("img");
      if (!image) return;
      const caption = image.alt;
      getElement("lightbox-heading").textContent = caption.split(" · ")[0] ?? caption;
      const big = image.cloneNode() as HTMLImageElement;
      big.removeAttribute("loading");
      big.removeAttribute("width");
      big.removeAttribute("height");
      getElement("lightbox-image").replaceChildren(big);
      getElement("lightbox-caption").textContent = caption;
      getElement<HTMLDialogElement>("lightbox").showModal();
    }),
  );
  document.querySelectorAll("dialog").forEach((dialog) => {
    dialog.addEventListener("click", (event) => {
      const target = event.target as HTMLElement;
      if (target === dialog || target.closest("[data-close]")) dialog.close();
    });
  });
  getElement("keyboard-shortcuts-button").addEventListener("click", () =>
    getElement<HTMLDialogElement>("keyboard-shortcuts").showModal(),
  );

  // ───── Zeitleiste ─────
  const timeline = getElement("timeline");
  const episodeTrack = getElement("episodes");
  for (const segment of viewerData.segments) {
    const isEpisode = segment.k === "e";
    const segmentElement = createElement(
      isEpisode ? "button" : "div",
      `segment ${isEpisode ? "episode" : "gap"}`,
      isEpisode && segment.n ? `Episode ${segment.n}` : "",
    );
    segmentElement.style.left = formatPercent(segment.m0 / 1000);
    segmentElement.style.width = `calc(${formatPercent((segment.m1 - segment.m0) / 1000)} - 2px)`;
    if (isEpisode) {
      (segmentElement as HTMLButtonElement).type = "button";
      segmentElement.title = `${segment.n ? `Episode ${segment.n}` : "Aufnahmen"}: ${toPlainTimeString(segment.c0)}–${toPlainTimeString(segment.c1)}`;
      segmentElement.addEventListener("click", (event) => {
        event.stopPropagation();
        seek(segment.m0 / 1000, true);
      });
      segmentElement.dataset.m0 = String(segment.m0);
      segmentElement.dataset.m1 = String(segment.m1);
    } else segmentElement.title = `Zwischenzeit ${toPlainTimeString(segment.c0)}–${toPlainTimeString(segment.c1)}`;
    episodeTrack.append(segmentElement);
  }
  for (const entry of entries) {
    if (entry.kind !== "photo" && entry.kind !== "diary") continue;
    const tickMark = createElement("i", `tick ${entry.kind}`);
    tickMark.style.left = formatPercent(entry.time);
    tickMark.title = `${entry.item.querySelector(".line-title")?.textContent?.replace(/:\s*$/, "") ?? ""} · ${toPlainTimeStringAt(entry.time, false)}`;
    getElement("marks").append(tickMark);
  }
  const AUDIO_ICON_PATH = "M8 2.5a2 2 0 0 1 2 2v3.5a2 2 0 0 1-4 0V4.5a2 2 0 0 1 2-2ZM4 8a4 4 0 0 0 8 0M8 12v2.5";
  const VIDEO_ICON_PATH =
    "M3 5.5h7.5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1ZM11.5 8.2 15 6v6l-3.5-2.2";
  const waves: { path: Element; data: Uint8Array; step: number; startSeconds: number; durationSeconds: number }[] = [];
  const lanes = viewerData.lanes.map((lane, laneIndex) => {
    const row = createElement("div", `timeline-row lane kind-${lane.kind}`);
    const labelCell = createElement("div", "timeline-label");
    labelCell.insertAdjacentHTML(
      "beforeend",
      `<span class="kind-badge"><svg class="svg-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="${lane.kind === "video" ? VIDEO_ICON_PATH : AUDIO_ICON_PATH}"/></svg></span>`,
    );
    const name = createElement("span", "name", lane.title);
    name.title = lane.title + (lane.ref ? " (Referenzuhr)" : "");
    labelCell.append(name);
    if (lane.ref)
      labelCell.insertAdjacentHTML(
        "beforeend",
        '<svg class="context-ref" viewBox="0 0 13 14" role="img" aria-label="Referenzuhr"><title>Referenzuhr</title><path d="M1.5 1v12" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><path d="M1.5 1.2 12 4.2 1.5 7.2Z" fill="currentColor"/></svg>',
      );
    let soloButton: HTMLElement | null = null;
    let muteButton: HTMLElement | null = null;
    // Solo and mute button only if the device has its own audio track in the video (track 0 is the mix).
    if (lane.audio > 0) {
      soloButton = createElement("button", "track-button solo", "S");
      muteButton = createElement("button", "track-button mute", "M");
      for (const button of [soloButton, muteButton]) {
        (button as HTMLButtonElement).type = "button";
        button.setAttribute("aria-pressed", "false");
      }
      soloButton.setAttribute("aria-label", `Nur ${lane.title} hören`);
      soloButton.title = `Nur diese Spur hören (${laneIndex + 1})`;
      muteButton.setAttribute("aria-label", `${lane.title} stumm`);
      muteButton.title = "Stumm";
      soloButton.addEventListener("click", () => {
        toggleSet(state.solo, laneIndex);
        applyMix();
      });
      muteButton.addEventListener("click", () => {
        toggleSet(state.mute, laneIndex);
        applyMix();
      });
      labelCell.append(soloButton, muteButton);
    }
    const track = createElement("div", "timeline-track");
    const zoomLayer = createElement("div", "zoom-inner");
    for (const clip of lane.clips) {
      const clipElement = createElement("div", "clip");
      clipElement.style.left = formatPercent(clip.m0 / 1000);
      clipElement.style.width = formatPercent((clip.m1 - clip.m0) / 1000);
      clipElement.title = `${clip.label} · ${clip.file} · ${toPlainTimeStringAt(clip.m0 / 1000)}–${toPlainTimeStringAt(clip.m1 / 1000 - 0.001)}`;
      if (clip.w && clip.ws) {
        // Envelope of the recording; only the visible section is drawn (drawWaves).
        const binary = atob(clip.w);
        const data = new Uint8Array(binary.length);
        for (let byteIndex = 0; byteIndex < binary.length; byteIndex++) data[byteIndex] = binary.charCodeAt(byteIndex);
        const startSeconds = clip.m0 / 1000;
        const durationSeconds = Math.max(0.001, (clip.m1 - clip.m0) / 1000);
        clipElement.insertAdjacentHTML(
          "beforeend",
          '<svg preserveAspectRatio="none" aria-hidden="true"><path fill="none" stroke="currentColor" vector-effect="non-scaling-stroke" style="stroke-width:1.5px"/></svg>',
        );
        const svg = clipElement.firstElementChild!;
        svg.setAttribute("viewBox", `0 0 ${durationSeconds} 100`);
        waves.push({
          path: svg.firstElementChild!,
          data,
          step: clip.ws / 1000,
          startSeconds,
          durationSeconds,
        });
      }
      clipElement.append(createElement("span", "", clip.label));
      zoomLayer.append(clipElement);
    }
    track.append(zoomLayer);
    row.append(labelCell, track);
    getElement("lanes").append(row);
    return { lane, row, soloButton, muteButton };
  });
  if (!viewerData.lanes.length) getElement("lanes-header").hidden = true;
  const toggleSet = (set: Set<number>, value: number) => (set.has(value) ? set.delete(value) : set.add(value));
  const isAudible = (laneIndex: number) =>
    !state.mute.has(laneIndex) && (!state.solo.size || state.solo.has(laneIndex));
  const controllable = lanes.filter((laneRow) => laneRow.lane.audio > 0);
  // Device tracks exist only if the video has them (from two devices with audio).
  getElement("track-control-button").hidden = controllable.length < 2;

  const seekSlider = getElement<HTMLInputElement>("seek");
  seekSlider.max = String(Math.floor(DURATION_SECONDS));
  seekSlider.addEventListener("input", () => seek(Number(seekSlider.value)));

  // Zoom: visible section v0…v1 (s). The lanes only shift their content (.zin).
  const MIN_VIEW_LENGTH = Math.min(DURATION_SECONDS, 20);
  function setView(fromSeconds: number, toSeconds: number) {
    const viewLength = Math.min(DURATION_SECONDS, Math.max(MIN_VIEW_LENGTH, toSeconds - fromSeconds));
    let start = fromSeconds;
    if (start + viewLength > DURATION_SECONDS) start = DURATION_SECONDS - viewLength;
    if (start < 0) start = 0;
    state.viewFrom = start;
    state.viewTo = start + viewLength;
    timeline.style.setProperty("--zoom-offset", `${(-start / viewLength) * 100}%`);
    timeline.style.setProperty("--zoom-width", `${(DURATION_SECONDS / viewLength) * 100}%`);
    const zoom = DURATION_SECONDS / viewLength;
    timeline.dataset.zoom = zoom < 1.01 ? "1" : "n";
    getElement("zoom-level").textContent = ` · ${zoom < 10 ? zoom.toFixed(1).replace(".", ",") : Math.round(zoom)}×`;
    // The episodes' labels stay visible even if their start sticks out of the section on the left.
    episodeTrack.querySelectorAll<HTMLElement>(".segment.episode").forEach((episodeElement) => {
      const cut = ((state.viewFrom - Number(episodeElement.dataset.m0) / 1000) / viewLength) * state.trackWidth;
      episodeElement.style.paddingLeft = cut > 0 ? `${cut + 11}px` : "";
    });
    drawGrid();
    queueWaves();
    placeHead();
  }
  function zoomAt(factor: number, at: number) {
    const viewLength = state.viewTo - state.viewFrom;
    const next = Math.min(DURATION_SECONDS, Math.max(MIN_VIEW_LENGTH, viewLength * factor));
    const pointerFraction = (at - state.viewFrom) / viewLength;
    setView(at - pointerFraction * next, at - pointerFraction * next + next);
  }
  /** Waveforms: one bar per BAR_PX, only in the visible section (and a bit beyond). */
  const BAR_PX = 1.6;
  function drawWaves() {
    if (!state.trackWidth) return;
    const viewLength = state.viewTo - state.viewFrom;
    for (const wave of waves) {
      // Bar width in seconds: bound to a fixed grid so nothing flickers when shifting.
      const bar = Math.max(wave.step, (viewLength / state.trackWidth) * BAR_PX);
      const firstBar = Math.max(0, Math.floor((state.viewFrom - viewLength * 0.5 - wave.startSeconds) / bar));
      const endBar = Math.min(
        Math.ceil(wave.durationSeconds / bar),
        Math.ceil((state.viewTo + viewLength * 0.5 - wave.startSeconds) / bar),
      );
      let path = "";
      for (let barIndex = firstBar; barIndex < endBar; barIndex++) {
        const fromIndex = Math.floor((barIndex * bar) / wave.step);
        const toIndex = Math.min(
          wave.data.length,
          Math.max(fromIndex + 1, Math.floor(((barIndex + 1) * bar) / wave.step)),
        );
        let peak = 0;
        for (let waveIndex = fromIndex; waveIndex < toIndex; waveIndex++)
          if (wave.data[waveIndex]! > peak) peak = wave.data[waveIndex]!;
        const halfHeight = (0.05 + (peak / 255) * 0.95) * 46;
        path += `M${((barIndex + 0.5) * bar).toFixed(3)} ${(50 - halfHeight).toFixed(1)}V${(50 + halfHeight).toFixed(1)}`;
      }
      wave.path.setAttribute("d", path);
      // Zoomed in far, the bars get wider so no comb appears.
      (wave.path as SVGElement).style.strokeWidth =
        `${Math.max(1.5, (bar / viewLength) * state.trackWidth - 0.6).toFixed(2)}px`;
    }
  }
  let waveFrame = 0;
  const queueWaves = () => {
    if (waveFrame) return;
    waveFrame = requestAnimationFrame(() => {
      waveFrame = 0;
      drawWaves();
    });
  };
  const STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 14400];
  function drawGrid() {
    const grid = getElement("grid");
    grid.textContent = "";
    if (!state.trackWidth) return;
    const viewLength = state.viewTo - state.viewFrom;
    const step =
      STEPS.find((stepSeconds) => (stepSeconds / viewLength) * state.trackWidth >= 78) ?? STEPS[STEPS.length - 1]!;
    // In real time round by time of day (full quarter hours), otherwise by video time.
    const offset = viewerData.realtime ? (getPlainDateTimeMsAt(0) / 1000) % step : 0;
    for (let time = Math.ceil((state.viewFrom + offset) / step) * step - offset; time <= state.viewTo; time += step) {
      const tickX = ((time - state.viewFrom) / viewLength) * state.trackWidth;
      if (tickX < 30 || tickX > state.trackWidth - 20) continue;
      const line = createElement("i");
      line.style.left = `${tickX}px`;
      const labelText = viewerData.realtime ? toPlainTimeStringAt(time, step < 60) : formatVideoTime(time);
      const labelElement = createElement("span", "tabular-digits", labelText);
      labelElement.style.left = `${tickX}px`;
      grid.append(line, labelElement);
    }
  }
  /** Measures the timeline anew (after resizing, full screen, expanding and collapsing) and redraws. */
  function layoutTimeline() {
    const timelineRect = timeline.getBoundingClientRect();
    const trackRect = episodeTrack.parentElement!.parentElement!.getBoundingClientRect();
    state.labelWidth = trackRect.left - timelineRect.left;
    state.trackWidth = trackRect.width;
    timeline.style.setProperty("--label-width", `${state.labelWidth}px`);
    timeline.style.setProperty("--track-width", `${state.trackWidth}px`);
    getElement("stage").style.setProperty("--label-width", `${state.labelWidth}px`);
    drawGrid();
    queueWaves();
    placeHead();
  }
  function placeHead() {
    const viewLength = state.viewTo - state.viewFrom;
    const playheadX = ((state.time - state.viewFrom) / viewLength) * state.trackWidth;
    const playhead = getElement("playhead");
    playhead.style.visibility = playheadX < -1 || playheadX > state.trackWidth + 1 ? "hidden" : "visible";
    playhead.style.transform = `translateX(${playheadX}px)`;
  }
  /** When playing and jumping, the playhead stays in the section. */
  function keepInView() {
    const viewLength = state.viewTo - state.viewFrom;
    if (viewLength >= DURATION_SECONDS) return;
    if (state.time < state.viewFrom || state.time > state.viewTo - viewLength * 0.04)
      setView(state.time - viewLength * 0.1, state.time + viewLength * 0.9);
  }
  const getTimeAtPointer = (event: { clientX: number }) => {
    const rect = timeline.getBoundingClientRect();
    return clamp(
      state.viewFrom +
        ((event.clientX - rect.left - state.labelWidth) / (state.trackWidth || 1)) * (state.viewTo - state.viewFrom),
    );
  };
  let drag: "seek" | "pan" | null = null;
  let panFrom = { x: 0, viewFrom: 0 };
  timeline.addEventListener("pointerdown", (event) => {
    const target = event.target as HTMLElement;
    if (target.closest("button") || !target.closest(".timeline-track")) return;
    timeline.setPointerCapture(event.pointerId);
    if (target.closest("#ruler")) {
      drag = "pan";
      panFrom = { x: event.clientX, viewFrom: state.viewFrom };
      timeline.classList.add("panning");
      return;
    }
    drag = "seek";
    seek(getTimeAtPointer(event));
  });
  timeline.addEventListener("pointermove", (event) => {
    if (drag === "pan") {
      const viewLength = state.viewTo - state.viewFrom;
      const fromSeconds = panFrom.viewFrom - ((event.clientX - panFrom.x) / (state.trackWidth || 1)) * viewLength;
      setView(fromSeconds, fromSeconds + viewLength);
      return;
    }
    if (drag === "seek") seek(getTimeAtPointer(event));
    const tip = getElement("tooltip");
    if (!(event.target as HTMLElement).closest(".timeline-track") && !drag) {
      tip.style.display = "none";
      return;
    }
    const time = getTimeAtPointer(event);
    tip.style.display = "block";
    tip.style.left = `${state.labelWidth + ((time - state.viewFrom) / (state.viewTo - state.viewFrom)) * state.trackWidth}px`;
    tip.textContent = `${toPlainTimeStringAt(time)} · Video ${formatVideoTime(time)}`;
  });
  const endDrag = () => {
    drag = null;
    timeline.classList.remove("panning");
  };
  timeline.addEventListener("pointerup", endDrag);
  timeline.addEventListener("pointercancel", endDrag);
  timeline.addEventListener("pointerleave", () => (getElement("tooltip").style.display = "none"));
  // Mouse wheel zooms (without Ctrl), Shift+wheel or sideways swiping shifts.
  timeline.addEventListener(
    "wheel",
    (event) => {
      if (
        !(event.target as HTMLElement).closest(".timeline-track, .grid") &&
        !(event.target as HTMLElement).closest(".timeline")
      )
        return;
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
      const dx = event.deltaX * unit;
      const dy = event.deltaY * unit;
      const viewLength = state.viewTo - state.viewFrom;
      if (event.shiftKey || Math.abs(dx) > Math.abs(dy)) {
        const panSeconds = ((event.shiftKey && !dx ? dy : dx) / (state.trackWidth || 1)) * viewLength;
        setView(state.viewFrom + panSeconds, state.viewTo + panSeconds);
        return;
      }
      zoomAt(Math.exp(dy * 0.0016), getTimeAtPointer(event));
    },
    { passive: false },
  );
  getElement("zoom-in").addEventListener("click", () =>
    zoomAt(
      0.5,
      state.time >= state.viewFrom && state.time <= state.viewTo ? state.time : (state.viewFrom + state.viewTo) / 2,
    ),
  );
  getElement("zoom-out").addEventListener("click", () =>
    zoomAt(
      2,
      state.time >= state.viewFrom && state.time <= state.viewTo ? state.time : (state.viewFrom + state.viewTo) / 2,
    ),
  );
  getElement("zoom-all").addEventListener("click", () => setView(0, DURATION_SECONDS));
  addEventListener("resize", layoutTimeline);
  // Playhead, grid and waves compute in px with the measured width, the content of the lanes sits in %. If
  // the width of the lanes changes without a new window size (scroll bar, labels on the left, notice bars, granting
  // the individual tracks), it must be measured again, otherwise everything in px slips against the content.
  let layoutFrame = 0;
  new ResizeObserver(() => {
    if (layoutFrame) return;
    layoutFrame = requestAnimationFrame(() => {
      layoutFrame = 0;
      layoutTimeline();
    });
  }).observe(episodeTrack.parentElement!.parentElement!);

  // ───── Video ─────
  function setMissing(on: boolean) {
    state.missing = on;
    app.dataset.video = on ? "missing" : "ok";
    if (on) setPlayingUI(false);
  }
  video.addEventListener("error", () => setMissing(true));
  video.querySelector("source")?.addEventListener("error", () => setMissing(true));
  video.addEventListener("loadedmetadata", () => {
    setMissing(false);
    const duration = video.duration;
    const warn = getElement("warn");
    if (Number.isFinite(duration) && Math.abs(duration - DURATION_SECONDS) > 2) {
      getElement("warn-text").textContent =
        `Das Video ist ${formatVideoTime(duration)} lang, erwartet sind ${formatVideoTime(DURATION_SECONDS)}. Vielleicht gehört es zu einer anderen Ausgabe: Die Zeilen passen dann nicht zum Bild.`;
      warn.hidden = false;
    } else warn.hidden = true;
    const native = getNativeTracks();
    if (native && native.length > 1 && native.length === viewerData.audio.length) nativeOk = true;
    if (Math.abs(video.currentTime - state.time) > 0.3) video.currentTime = state.time;
  });
  function setPlayingUI(on: boolean) {
    state.playing = on;
    getElement("video").dataset.playing = String(on);
    getElement("play").setAttribute("aria-label", on ? "Anhalten" : "Abspielen");
    getElement("play-icon").innerHTML = on
      ? '<path d="M4 2.5h3v11H4zM9 2.5h3v11H9z"/>'
      : '<path d="M4.5 2.5v11l9-5.5z"/>';
  }
  // Playing always goes through the <video>; `state.playing` and the audio playback follow its events below.
  function setPlaying(on: boolean) {
    if (state.missing) return;
    if (on) {
      if (state.time >= DURATION_SECONDS - 0.05) seek(0);
      void video.play().catch(() => setPlayingUI(false));
      engine?.audioContext.resume().catch(() => {});
    } else video.pause();
  }
  video.addEventListener("play", () => {
    setPlayingUI(true);
    requestAnimationFrame(tick);
  });
  video.addEventListener("pause", () => {
    setPlayingUI(false);
    stopEngine();
  });
  video.addEventListener("ended", () => setPlayingUI(false));
  video.addEventListener("playing", () => restartEngine());
  video.addEventListener("waiting", () => stopEngine());
  video.addEventListener("seeking", () => stopEngine());
  video.addEventListener("seeked", () => {
    if (!video.paused) restartEngine();
  });
  video.addEventListener("ratechange", () => applyMix());
  video.addEventListener("timeupdate", () => {
    if (!state.playing) {
      state.time = video.currentTime;
      updateForPosition();
    }
  });
  function tick() {
    if (!state.playing) return;
    state.time = clamp(video.currentTime);
    updateForPosition();
    keepInView();
    requestAnimationFrame(tick);
  }
  /**
   * Restore a remembered state (the preview in the app after changing steps): position `t` (s), whether
   * the text follows, and which line was at the top (`top`: position of the line in s, `dy` its distance to the top
   * edge).
   * Nothing is animated, because one was already there; until the text is in place, it stays invisible.
   */
  function restore(saved: { t: number; follow: boolean; top?: { t: number; dy: number } | null }) {
    state.time = clamp(saved.t);
    if (!state.missing && video.readyState > 0) video.currentTime = state.time;
    keepInView();
    // Determine the current line without following already scrolling.
    state.follow = false;
    updateForPosition();
    state.follow = saved.follow;
    getElement("sheet").dataset.follows = String(saved.follow);
    getElement("follow").setAttribute("aria-checked", String(saved.follow));
    const anchor = saved.top
      ? entries.find((entry) => entry.time >= saved.top!.t - 0.0005 && isVisible(entry))?.item
      : undefined;
    const current = state.currentIndex >= 0 ? entries[state.currentIndex]!.item : undefined;
    const item = anchor ?? (saved.follow ? current : undefined);
    if (!item) return updateBackButton();
    scroller.style.visibility = "hidden";
    scrollLineTo(item, anchor ? saved.top!.dy : getFollowOffset(), () => {
      // If the text was following and the current line is still outside the calm area, go there, also without
      // animation.
      if (saved.follow && current && anchor) {
        const top = getOffsetInScroller(current);
        if (
          top <= Math.max(scroller.clientHeight * 0.12, 70) ||
          top + current.offsetHeight >= scroller.clientHeight * 0.7
        )
          return scrollLineTo(current, getFollowOffset(), () => {
            scroller.style.visibility = "";
            updateBackButton();
          });
      }
      scroller.style.visibility = "";
      updateBackButton();
    });
  }
  /** Jump to position `seconds`; `follow` switches “Text läuft mit” (text follows) back on. */
  function seek(seconds: number, follow?: boolean) {
    state.time = clamp(seconds);
    if (!state.missing && video.readyState > 0) video.currentTime = state.time;
    keepInView();
    // First determine the current line, then follow: otherwise the text scrolls to the previous line.
    updateForPosition();
    if (follow) setFollow(true, true);
  }
  /** Update everything that depends on the current position: clock, playhead, episode, current line. */
  function updateForPosition() {
    getElement("current-plain-time").textContent = toPlainTimeStringAt(state.time);
    getElement("current-video-time").textContent = formatVideoTime(state.time);
    seekSlider.value = String(Math.floor(state.time));
    seekSlider.setAttribute(
      "aria-valuetext",
      `Uhrzeit ${toPlainTimeStringAt(state.time)}, Video ${formatVideoTime(state.time)}`,
    );
    placeHead();
    const montageMs = state.time * 1000;
    episodeTrack.querySelectorAll<HTMLElement>(".segment.episode").forEach((episodeElement) => {
      const on = montageMs >= Number(episodeElement.dataset.m0) && montageMs < Number(episodeElement.dataset.m1);
      if (on) episodeElement.setAttribute("aria-current", "true");
      else episodeElement.removeAttribute("aria-current");
    });
    // Current line: the last visible line that has already begun (episode heads do not count).
    let low = 0;
    let high = entries.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (entries[mid]!.time <= state.time + 0.005) low = mid + 1;
      else high = mid;
    }
    let current = low - 1;
    while (current >= 0 && (entries[current]!.kind === "episode" || !isVisible(entries[current]!))) current--;
    if (current !== state.currentIndex) {
      if (state.currentIndex >= 0) entries[state.currentIndex]?.item.removeAttribute("aria-current");
      state.currentIndex = current;
      if (current >= 0) entries[current]!.item.setAttribute("aria-current", "true");
      if (state.follow) scrollToCurrent(false);
    }
    updateBackButton();
  }
  const getOffsetInScroller = (item: HTMLElement) =>
    item.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
  /** Where the current line stands while following: a good quarter below the top edge. */
  const getFollowOffset = () => Math.max(scroller.clientHeight * 0.28, 76);
  /**
   * Put the line `item` immediately at `want` px below the top edge of the text. Lines outside the view have only
   * an estimated height (content-visibility, images load late); as soon as they are drawn, the target shifts.
   * Therefore it is adjusted without animation in the next frames until the line stays put.
   */
  function scrollLineTo(item: HTMLElement, want: number, done?: () => void) {
    scrollTarget = null;
    // Lines out of view have only estimated heights (content-visibility); only once shown do they get their real one,
    // and the
    // line moves. Therefore keep adjusting until it stays still for two frames (at most about 1 s).
    let rounds = 0;
    let calm = 0;
    const adjust = () => {
      const distance = getOffsetInScroller(item) - want;
      if (Math.abs(distance) >= 1) {
        state.scriptScrollUntil = performance.now() + 300;
        scroller.scrollTop += distance;
        calm = 0;
      } else calm++;
      if (calm < 2 && ++rounds < 60) requestAnimationFrame(adjust);
      else done?.();
    };
    adjust();
  }
  function scrollToCurrent(always: boolean) {
    const item = state.currentIndex >= 0 ? entries[state.currentIndex]!.item : null;
    if (!item) return;
    const top = getOffsetInScroller(item);
    const height = scroller.clientHeight;
    // Only shift when the line leaves the calm area: that way the text stands still most of the time.
    if (!always && top > Math.max(height * 0.12, 70) && top + item.offsetHeight < height * 0.7) return;
    const want = getFollowOffset();
    // Do not animate long distances: across estimated heights a smooth scroll lands off target and would have to
    // jump at the end. Smooth only when the target is almost in view already.
    if (reducedMotion.matches || Math.abs(top - want) > height * 1.5) return scrollLineTo(item, want);
    state.scriptScrollUntil = performance.now() + 900;
    scrollTarget = item;
    scroller.scrollTo({ top: Math.max(0, scroller.scrollTop + top - want), behavior: "smooth" });
  }
  // Lines outside the view have only an estimated height (content-visibility, images load late). If the
  // line is not where it should be after scrolling, adjust once without animation.
  let scrollTarget: HTMLElement | null = null;
  scroller.addEventListener("scrollend", () => {
    const item = scrollTarget;
    scrollTarget = null;
    if (!item || !state.follow || state.currentIndex < 0 || entries[state.currentIndex]!.item !== item) return;
    if (Math.abs(getOffsetInScroller(item) - getFollowOffset()) >= 24) scrollLineTo(item, getFollowOffset());
  });
  function setFollow(on: boolean, quiet?: boolean) {
    state.follow = on;
    getElement("sheet").dataset.follows = String(on);
    getElement("follow").setAttribute("aria-checked", String(on));
    if (on) scrollToCurrent(!quiet);
    updateBackButton();
  }
  /** Button “back to the current position”: only without following and when the current line is out of view. */
  function updateBackButton() {
    const item = state.currentIndex >= 0 ? entries[state.currentIndex]!.item : null;
    const button = getElement("back");
    if (!item) {
      button.classList.remove("show");
      return;
    }
    const top = getOffsetInScroller(item);
    const isOutOfView = top + item.offsetHeight < 30 || top > scroller.clientHeight - 10;
    button.classList.toggle("show", !state.follow && isOutOfView);
    button.dataset.dir = top < 0 ? "up" : "down";
    getElement("back-text").textContent = `· ${toPlainTimeStringAt(state.time)}`;
  }
  // Following ends only when someone scrolls themselves (wheel, finger, scroll bar, page keys).
  let userAt = -1e9;
  const noteUserScroll = () => {
    userAt = performance.now();
    state.scriptScrollUntil = 0;
  };
  for (const eventName of ["wheel", "touchstart", "touchmove"])
    scroller.addEventListener(eventName, noteUserScroll, { passive: true });
  // Scroll bar: the click hits the scroll area itself. A click on a line is not scrolling.
  scroller.addEventListener("pointerdown", (event) => event.target === scroller && noteUserScroll(), { passive: true });
  scroller.addEventListener("keydown", (event) => {
    if (["PageUp", "PageDown", "Home", "End"].includes(event.key)) noteUserScroll();
  });
  scroller.addEventListener(
    "scroll",
    () => {
      const now = performance.now();
      if (state.follow && now > state.scriptScrollUntil && now - userAt < 1500) setFollow(false);
      else updateBackButton();
      noteAnchor();
    },
    { passive: true },
  );
  // Own scroll anchor: if the height of the text changes (a line is drawn for the first time and replaces its
  // estimated height, an image loads, the window changes size), the topmost visible line stays where it was.
  // The browser's anchor does not work reliably here, because the lines outside the view are skipped.
  let anchor: { li: HTMLElement; dy: number } | null = null;
  let noting = false;
  function noteAnchor() {
    if (noting) return;
    noting = true;
    requestAnimationFrame(() => {
      noting = false;
      const scrollerTop = scroller.getBoundingClientRect().top;
      const entry = entries.find(
        (shownDiaryEntry) =>
          shownDiaryEntry.item.offsetParent !== null &&
          shownDiaryEntry.item.getBoundingClientRect().bottom > scrollerTop,
      );
      anchor = entry ? { li: entry.item, dy: getOffsetInScroller(entry.item) } : null;
    });
  }
  new ResizeObserver(() => {
    // During smooth scrolling `scrollend` catches up; an intervention here would cancel the scrolling.
    if (!anchor || scrollTarget || noting) return;
    const scrollOffset = getOffsetInScroller(anchor.li) - anchor.dy;
    if (Math.abs(scrollOffset) < 1) return;
    state.scriptScrollUntil = Math.max(state.scriptScrollUntil, performance.now() + 100);
    scroller.scrollTop += scrollOffset;
  }).observe(transcriptList);
  getElement("back").addEventListener("click", () => setFollow(true));
  getElement("follow").addEventListener("click", () => setFollow(!state.follow));
  getElement("play").addEventListener("click", () => setPlaying(!state.playing));
  getElement("video").addEventListener("click", (event) => {
    if (!(event.target as HTMLElement).closest(".video-missing")) setPlaying(!state.playing);
  });
  getElement("video").addEventListener("dblclick", (event) => {
    if (!(event.target as HTMLElement).closest(".video-missing")) toggleFullscreen();
  });
  getElement("back-5s").addEventListener("click", () => seek(state.time - 5));
  getElement("forward-5s").addEventListener("click", () => seek(state.time + 5));
  let toastTimer = 0;
  function showToast(text: string) {
    const toastElement = getElement("toast");
    toastElement.textContent = text;
    toastElement.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastElement.classList.remove("show"), 2600) as unknown as number;
  }
  getElement("copy").addEventListener("click", async () => {
    const citation = `${viewerData.title} ${viewerData.date} · Uhrzeit ${toPlainTimeStringAt(state.time)} · ${formatTimeMark(state.time)} · ${viewerData.montageId}`;
    try {
      history.replaceState(null, "", `#t=${Math.floor(state.time)}`);
    } catch {
      // Some browsers do not allow this with file://; the position is then only in the copied text.
    }
    try {
      await navigator.clipboard.writeText(citation);
      showToast(`Stelle kopiert: ${citation}`);
    } catch {
      showToast(citation);
    }
  });
  function setRate(rate: number) {
    state.rate = rate;
    video.playbackRate = rate;
    getElement("rate").textContent = `${String(rate).replace(".", ",")}×`;
  }
  getElement("rate").addEventListener("click", () => setRate(RATES[(RATES.indexOf(state.rate) + 1) % RATES.length]!));
  function applyVolume() {
    // If the viewer plays the device tracks itself, the video stays muted, otherwise the mix would be heard twice.
    const engineOn = isEngineWanted();
    video.muted = state.userMuted || engineOn;
    video.volume = state.volume;
    if (engine) engine.master.gain.value = state.userMuted ? 0 : state.volume;
    getElement("mute").setAttribute("aria-pressed", String(state.userMuted));
  }
  getElement("mute").addEventListener("click", () => {
    state.userMuted = !state.userMuted;
    applyVolume();
  });
  getElement<HTMLInputElement>("volume").addEventListener("input", (event) => {
    state.volume = Number((event.target as HTMLInputElement).value) / 100;
    applyVolume();
  });
  getElement("tracks-button").addEventListener("click", () => {
    const isOpen = getElement("stage").dataset.tracks !== "open";
    getElement("stage").dataset.tracks = isOpen ? "open" : "closed";
    getElement("tracks-button").setAttribute("aria-expanded", String(isOpen));
    layoutTimeline();
  });

  // Full screen: image and control bar.
  const videoStage = getElement("video-stage");
  function toggleFullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else if (videoStage.requestFullscreen) void videoStage.requestFullscreen().catch(() => {});
  }
  if (!document.fullscreenEnabled) getElement("fullscreen").hidden = true;
  getElement("fullscreen").addEventListener("click", toggleFullscreen);
  document.addEventListener("fullscreenchange", () => {
    getElement("fullscreen").setAttribute("aria-label", document.fullscreenElement ? "Vollbild verlassen" : "Vollbild");
    requestAnimationFrame(layoutTimeline);
  });

  // Video missing: choose it yourself. The chosen file then also counts as granting the individual tracks.
  async function pickVideo(): Promise<{ file: File; handle: FileSystemFileHandle | null } | null> {
    const pickerWindow = window as unknown as {
      showOpenFilePicker?: (options: unknown) => Promise<FileSystemFileHandle[]>;
    };
    if (pickerWindow.showOpenFilePicker) {
      try {
        const [fileHandle] = await pickerWindow.showOpenFilePicker({
          id: "feldspur-viewer",
          types: [{ description: "Montagevideo", accept: { "video/mp4": [".mp4"] } }],
        });
        return fileHandle ? { file: await fileHandle.getFile(), handle: fileHandle } : null;
      } catch (error) {
        if ((error as Error).name === "AbortError") return null;
      }
    }
    return new Promise((resolve) => {
      const input = createElement("input") as HTMLInputElement;
      input.type = "file";
      input.accept = "video/mp4,.mp4";
      input.addEventListener("change", () => {
        const file = input.files?.[0];
        resolve(file ? { file: file, handle: null } : null);
      });
      input.addEventListener("cancel", () => resolve(null));
      input.click();
    });
  }
  getElement("pick-video").addEventListener("click", async (event) => {
    event.stopPropagation();
    const got = await pickVideo();
    if (!got) return;
    state.picked = got.file;
    state.pickedHandle = got.handle;
    video.src = URL.createObjectURL(got.file);
  });

  // ───── Audio tracks ─────
  // Default: the mix (track 1), as every player plays it. Only after access is granted does the viewer play
  // the device tracks itself: read the file (readMp4), decode packets with WebCodecs, output via Web Audio in sync
  // with the (then muted) video. Safari can handle several audio tracks itself (audioTracks).
  interface NativeTrack {
    enabled: boolean;
  }
  const getNativeTracks = () =>
    (video as unknown as { audioTracks?: { length: number; [trackIndex: number]: NativeTrack } }).audioTracks;
  // The browser offers the video's audio tracks itself (set as soon as the video is loaded).
  let nativeOk = !!host;
  const canUseEngine = () =>
    typeof (window as unknown as { AudioDecoder?: unknown }).AudioDecoder === "function" &&
    typeof AudioContext === "function";

  /** Own audio playback of the device tracks from the granted video file. */
  interface Engine {
    file: File;
    info: Mp4AudioInfo;
    audioContext: AudioContext;
    master: GainNode;
    /** One gain node per audio track of the file (index like `info.audio`). */
    gains: GainNode[];
    /** Decoded blocks, key “track:block”. */
    cache: Map<string, Promise<{ buffer: AudioBuffer; start: number } | null>>;
    sources: Set<AudioBufferSourceNode>;
    scheduled: Set<string>;
    /**
     * The video time `videoSeconds` plays at the audio time `audioSeconds` (seconds of `audioContext`); null = stopped.
     */
    anchor: { audioSeconds: number; videoSeconds: number } | null;
    /** Counts up at every stop: blocks requested for an earlier run are discarded. */
    generation: number;
    timer: number;
  }
  let engine: Engine | null = null;
  // The audio is decoded and scheduled in blocks of this many seconds.
  const BLOCK = 2;

  // The own playback only steps in when something really is solo or muted, and only at normal speed:
  // it cannot go faster or slower, then the video's mix stays.
  function isEngineWanted() {
    return (
      state.trackControl === "free" &&
      !nativeOk &&
      !!engine &&
      (state.solo.size > 0 || state.mute.size > 0) &&
      state.rate === 1
    );
  }
  function createEngine(file: File, info: Mp4AudioInfo): Engine {
    const audioContext = new AudioContext({ latencyHint: "playback" });
    const master = audioContext.createGain();
    master.connect(audioContext.destination);
    const gains = info.audio.map(() => {
      const gain = audioContext.createGain();
      gain.connect(master);
      return gain;
    });
    return {
      file,
      info,
      audioContext: audioContext,
      master,
      gains,
      cache: new Map(),
      sources: new Set(),
      scheduled: new Set(),
      anchor: null,
      generation: 0,
      timer: 0,
    };
  }
  const findLowerBound = (values: Float64Array, target: number) => {
    let low = 0;
    let high = values.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (values[mid]! < target) low = mid + 1;
      else high = mid;
    }
    return low;
  };
  async function decodeBlock(engine: Engine, track: Mp4AudioTrack, blockIndex: number) {
    const startSeconds = blockIndex * BLOCK;
    const fromIndex = findLowerBound(track.times, startSeconds);
    const toIndex = findLowerBound(track.times, startSeconds + BLOCK);
    if (toIndex <= fromIndex) return null;
    // Two packets before it to let the decoder settle; their output is discarded.
    const decodeFrom = Math.max(0, fromIndex - 2);
    let from = Infinity;
    let to = 0;
    for (let packetIndex = decodeFrom; packetIndex < toIndex; packetIndex++) {
      from = Math.min(from, track.offsets[packetIndex]!);
      to = Math.max(to, track.offsets[packetIndex]! + track.sizes[packetIndex]!);
    }
    const bytes = new Uint8Array(await engine.file.slice(from, to).arrayBuffer());
    const decoded: AudioData[] = [];
    let failed: unknown = null;
    const decoder = new AudioDecoder({
      output: (audioData) => decoded.push(audioData),
      error: (err) => (failed = err),
    });
    decoder.configure({
      codec: track.codec,
      sampleRate: track.sampleRate,
      numberOfChannels: track.channels,
      ...(track.config ? { description: track.config } : {}),
    });
    for (let packetIndex = decodeFrom; packetIndex < toIndex; packetIndex++) {
      const offset = track.offsets[packetIndex]! - from;
      decoder.decode(
        new EncodedAudioChunk({
          type: "key",
          timestamp: Math.round(track.times[packetIndex]! * 1e6),
          duration: Math.round(track.durations[packetIndex]! * 1e6),
          data: bytes.subarray(offset, offset + track.sizes[packetIndex]!),
        }),
      );
    }
    await decoder.flush().catch((err) => (failed = err));
    if (decoder.state !== "closed") decoder.close();
    const keep = decoded.filter((audioData) => audioData.timestamp >= track.times[fromIndex]! * 1e6 - 500);
    for (const chunk of decoded) if (!keep.includes(chunk)) chunk.close();
    if (failed || !keep.length) {
      for (const chunk of keep) chunk.close();
      return null;
    }
    const first = keep[0]!;
    const channels = first.numberOfChannels;
    const frameCount = keep.reduce((frameSum, audioData) => frameSum + audioData.numberOfFrames, 0);
    const buffer = engine.audioContext.createBuffer(channels, frameCount, first.sampleRate);
    let frameOffset = 0;
    for (const chunk of keep) {
      for (let channel = 0; channel < channels; channel++) {
        const samples = new Float32Array(chunk.numberOfFrames);
        chunk.copyTo(samples, { planeIndex: channel, format: "f32-planar" });
        buffer.copyToChannel(samples, channel, frameOffset);
      }
      frameOffset += chunk.numberOfFrames;
      chunk.close();
    }
    return { buffer, start: first.timestamp / 1e6 };
  }
  function loadBlock(engine: Engine, trackIndex: number, blockIndex: number) {
    const key = `${trackIndex}:${blockIndex}`;
    let pending = engine.cache.get(key);
    if (!pending) {
      pending = decodeBlock(engine, engine.info.audio[trackIndex]!, blockIndex).catch(() => null);
      engine.cache.set(key, pending);
      // At most about one minute of audio per track in memory.
      if (engine.cache.size > 30 * engine.info.audio.length) engine.cache.delete(engine.cache.keys().next().value!);
    }
    return pending;
  }
  /** Audio tracks that should be audible right now (indices in the video). */
  const getWantedTracks = () =>
    lanes
      .filter((laneRow, laneIndex) => laneRow.lane.audio > 0 && isAudible(laneIndex))
      .map((laneRow) => laneRow.lane.audio);
  /** Schedules the next seconds of audio (every 200 ms) and restarts when image and audio drift apart. */
  function scheduleAudio() {
    const active = engine;
    if (!active || !active.anchor) return;
    const now = active.audioContext.currentTime;
    const videoNow = active.anchor.videoSeconds + (now - active.anchor.audioSeconds);
    if (Math.abs(video.currentTime - videoNow) > 0.12 && now > active.anchor.audioSeconds + 0.3) {
      restartEngine();
      return;
    }
    const gen = active.generation;
    const firstBlock = Math.floor(Math.max(0, videoNow) / BLOCK);
    const lastBlock = Math.floor((videoNow + 4) / BLOCK);
    for (const trackIndex of getWantedTracks())
      for (let blockIndex = firstBlock; blockIndex <= lastBlock; blockIndex++) {
        const key = `${trackIndex}:${blockIndex}`;
        if (active.scheduled.has(key)) continue;
        active.scheduled.add(key);
        void loadBlock(active, trackIndex, blockIndex).then((decoded) => {
          if (!decoded || active.generation !== gen || !active.anchor) return;
          const when = active.anchor.audioSeconds + (decoded.start - active.anchor.videoSeconds);
          const source = active.audioContext.createBufferSource();
          source.buffer = decoded.buffer;
          source.connect(active.gains[trackIndex]!);
          const soon = active.audioContext.currentTime + 0.02;
          if (when >= soon) source.start(when);
          else if (soon - when < decoded.buffer.duration) source.start(soon, soon - when);
          else return;
          active.sources.add(source);
          source.addEventListener("ended", () => active.sources.delete(source));
        });
      }
  }
  function stopEngine() {
    const active = engine;
    if (!active) return;
    active.generation++;
    active.anchor = null;
    clearInterval(active.timer);
    for (const source of active.sources) {
      try {
        source.stop();
      } catch {
        // already ended
      }
    }
    active.sources.clear();
    active.scheduled.clear();
  }
  function restartEngine() {
    stopEngine();
    const active = engine;
    if (!active || !isEngineWanted() || video.paused) return;
    void active.audioContext.resume().catch(() => {});
    const lead = 0.15;
    active.anchor = { audioSeconds: active.audioContext.currentTime + lead, videoSeconds: video.currentTime + lead };
    scheduleAudio();
    active.timer = setInterval(scheduleAudio, 200) as unknown as number;
  }

  /** Applies solo and mute: buttons, labels, the browser's audio tracks or own playback. */
  function applyMix() {
    const solos = lanes.filter((_, laneIndex) => state.solo.has(laneIndex));
    const mutes = lanes.filter((_, laneIndex) => state.mute.has(laneIndex));
    const custom = state.trackControl === "free" && (solos.length > 0 || mutes.length > 0);
    lanes.forEach((item, laneIndex) => {
      item.soloButton?.setAttribute("aria-pressed", String(state.solo.has(laneIndex)));
      item.muteButton?.setAttribute("aria-pressed", String(state.mute.has(laneIndex)));
      item.row.dataset.audible = String(!custom || (item.lane.audio > 0 && isAudible(laneIndex)));
    });
    getElement("mix-reset").hidden = !solos.length && !mutes.length;
    const formatNames = (laneList: typeof lanes) => laneList.map((laneRow) => laneRow.lane.title).join(", ");
    getElement("mix-state").textContent =
      custom && state.rate !== 1 && !nativeOk
        ? `Bei ${String(state.rate).replace(".", ",")}× ist die Mischung zu hören`
        : solos.length
          ? `Nur ${formatNames(solos)}`
          : mutes.length
            ? `Stumm: ${formatNames(mutes)}`
            : state.trackControl === "free"
              ? "Zu hören: alle Geräte"
              : "Zu hören: Mischung";
    if (nativeOk && state.trackControl === "free") {
      const list = getNativeTracks();
      if (list) {
        const want = new Set(custom ? getWantedTracks() : [0]);
        for (let trackIndex = 0; trackIndex < list.length; trackIndex++)
          list[trackIndex]!.enabled = want.has(trackIndex);
      }
    }
    if (engine)
      engine.gains.forEach(
        (gainNode, trackIndex) => (gainNode.gain.value = getWantedTracks().includes(trackIndex) ? 1 : 0),
      );
    host?.mix(custom ? getWantedTracks() : null);
    applyVolume();
    restartEngine();
  }
  getElement("mix-reset").addEventListener("click", () => {
    state.solo.clear();
    state.mute.clear();
    applyMix();
  });

  // Assistent „Erweiterte Tonspurkontrolle“
  const trackControlDialog = getElement<HTMLDialogElement>("track-control");
  function setTrackControl(mode: "mix" | "known" | "free") {
    state.trackControl = mode;
    app.dataset.trackControl = mode;
    if (mode !== "free") {
      state.solo.clear();
      state.mute.clear();
    }
    getElement("track-control-button-label").textContent =
      mode === "free" ? "Einzelspuren" : "Erweiterte Tonspurkontrolle";
    getElement("track-control-button").title =
      mode === "free"
        ? "Die Einzelspuren sind freigegeben. Klick zeigt die Kurzanleitung."
        : "Jedes Gerät einzeln hören, stumm oder solo schalten";
    applyMix();
    layoutTimeline();
  }
  function showTrackControlStep(stepNumber: number) {
    trackControlDialog.dataset.at = String(stepNumber);
    [...getElement("track-control-steps").children].forEach((item, index) => {
      item.classList.toggle("done", index + 1 < stepNumber);
      if (index + 1 === stepNumber) item.setAttribute("aria-current", "step");
      else item.removeAttribute("aria-current");
    });
    if (stepNumber !== 2) getElement("track-control-error").hidden = true;
  }
  function openTrackControlDialog(stepNumber: number) {
    showTrackControlStep(stepNumber);
    const supported = nativeOk || canUseEngine();
    getElement("track-control-unsupported").hidden = supported;
    getElement("track-control-next").hidden = !supported;
    if (!trackControlDialog.open) trackControlDialog.showModal();
    // Not every browser knows focusVisible yet; without it, it shows the focus ring after a key press, which is fine.
    (
      trackControlDialog.querySelector<HTMLElement>(`.wizard-footer[data-step="${stepNumber}"] .fill`) ??
      getElement("track-control-pick-file")
    ).focus({
      focusVisible: false,
    } as FocusOptions);
  }
  function showTrackControlError(head: string, got: string) {
    getElement("track-control-error-heading").textContent = head;
    getElement("track-control-chosen-file").textContent = got;
    getElement("track-control-error").hidden = false;
  }
  getElement("track-control-expected-file").textContent =
    `${viewerData.mediaFile} · ${formatVideoTime(DURATION_SECONDS)} · ${viewerData.audio.length} Tonspuren`;
  getElement("track-control-found").textContent =
    `${viewerData.audio.length} Tonspuren gefunden: ${viewerData.audio.join(", ")}.`;

  // Remember access (only Chrome and Edge can store a file handle), in IndexedDB (nothing else is stored).
  function requestVideoStore<T>(
    mode: IDBTransactionMode,
    makeRequest: (store: IDBObjectStore) => IDBRequest,
  ): Promise<T | undefined> {
    return new Promise((resolve) => {
      try {
        const openRequest = indexedDB.open("feldspur-viewer", 1);
        openRequest.onupgradeneeded = () => openRequest.result.createObjectStore("videos");
        openRequest.onerror = () => resolve(undefined);
        openRequest.onsuccess = () => {
          try {
            const request = makeRequest(openRequest.result.transaction("videos", mode).objectStore("videos"));
            request.onsuccess = () => resolve(request.result as T);
            request.onerror = () => resolve(undefined);
          } catch {
            resolve(undefined);
          }
        };
      } catch {
        resolve(undefined);
      }
    });
  }

  /**
   * Access: checks whether `file` is the expected montage video (number of audio tracks, duration) and whether the
   * browser can
   * decode the audio, and then grants the individual tracks. `quiet`: without messages in the wizard (when
   * recognizing it again after loading). `handle` is remembered for next time, if present.
   */
  async function grantTracks(file: File, handle: FileSystemFileHandle | null, quiet = false): Promise<boolean> {
    getElement("track-control-wait").hidden = quiet;
    getElement("track-control-error").hidden = true;
    let info: Mp4AudioInfo | null = null;
    try {
      info = await readMp4(
        async (offset, length) => new Uint8Array(await file.slice(offset, offset + length).arrayBuffer()),
        file.size,
      );
    } catch {
      info = null;
    }
    getElement("track-control-wait").hidden = true;
    if (
      !info ||
      info.audio.length !== viewerData.audio.length ||
      Math.abs(info.durationSeconds - DURATION_SECONDS) > 2
    ) {
      if (!quiet)
        showTrackControlError(
          "Das ist ein anderes Video.",
          `${file.name} · ${info ? `${formatVideoTime(info.durationSeconds)} · ${info.audio.length} Tonspuren` : "kein MP4-Video"}`,
        );
      return false;
    }
    const track = info.audio[1] ?? info.audio[0]!;
    const support = await AudioDecoder.isConfigSupported({
      codec: track.codec,
      sampleRate: track.sampleRate,
      numberOfChannels: track.channels,
      ...(track.config ? { description: track.config } : {}),
    }).catch(() => ({ supported: false }));
    if (!support.supported) {
      if (!quiet) showTrackControlError("Dieser Browser kann den Ton nicht lesen.", `${file.name} · ${track.codec}`);
      return false;
    }
    if (engine) {
      stopEngine();
      void engine.audioContext.close().catch(() => {});
    }
    engine = createEngine(file, info);
    if (handle) await requestVideoStore("readwrite", (store) => store.put(handle, videoKey));
    setTrackControl("free");
    return true;
  }
  async function grantTracksAndShow(file: File, handle: FileSystemFileHandle | null) {
    if (await grantTracks(file, handle)) openTrackControlDialog(3);
  }
  getElement("track-control-button").addEventListener("click", () =>
    openTrackControlDialog(state.trackControl === "free" ? 3 : 1),
  );
  getElement("track-control-next").addEventListener("click", () => {
    if (nativeOk) {
      setTrackControl("free");
      openTrackControlDialog(3);
    } else if (state.picked) {
      showTrackControlStep(2);
      void grantTracksAndShow(state.picked, state.pickedHandle);
    } else openTrackControlDialog(2);
  });
  getElement("track-control-previous").addEventListener("click", () => showTrackControlStep(1));
  getElement("track-control-pick-file").addEventListener("click", async () => {
    const got = await pickVideo();
    if (got) await grantTracksAndShow(got.file, got.handle);
  });
  getElement("track-control-allow-again").addEventListener("click", async () => {
    const handle = state.knownHandle as unknown as {
      requestPermission?: (options: unknown) => Promise<string>;
      getFile: () => Promise<File>;
    } | null;
    if (!handle?.requestPermission) return;
    const permission = await handle.requestPermission({ mode: "read" }).catch(() => "denied");
    if (permission !== "granted") return;
    if (await grantTracks(await handle.getFile(), state.knownHandle, true))
      showToast("Einzelspuren sind wieder frei. S und M stehen an den Gerätespuren.");
    else openTrackControlDialog(2);
  });
  {
    const dropZone = getElement("track-control-drop-zone");
    for (const eventName of ["dragenter", "dragover"])
      dropZone.addEventListener(eventName, (event) => {
        event.preventDefault();
        dropZone.classList.add("over");
      });
    dropZone.addEventListener("dragleave", () => dropZone.classList.remove("over"));
    dropZone.addEventListener("drop", async (event) => {
      event.preventDefault();
      dropZone.classList.remove("over");
      const item = event.dataTransfer?.items[0] as
        | (DataTransferItem & { getAsFileSystemHandle?: () => Promise<FileSystemHandle | null> })
        | undefined;
      const handlePromise = item?.getAsFileSystemHandle?.().catch(() => null);
      const file = event.dataTransfer?.files[0];
      if (!file) return;
      const handle = await handlePromise;
      await grantTracksAndShow(file, handle && handle.kind === "file" ? (handle as FileSystemFileHandle) : null);
    });
  }

  // ───── Suche ─────
  function search() {
    state.query = getElement<HTMLInputElement>("search-query").value.trim();
    state.hits = [];
    for (const entry of entries)
      for (const body of entry.bodies) {
        const matchCount = fillText(body.node, body.text);
        if (matchCount && isVisible(entry))
          body.node.querySelectorAll("mark").forEach((mark) => state.hits.push({ entry, mark: mark }));
      }
    let contextMatchCount = 0;
    for (const item of contextItems) if (item.body) contextMatchCount += fillText(item.body, item.text);
    getElement("marks")
      .querySelectorAll(".hit")
      .forEach((hitMark) => hitMark.remove());
    for (const hit of state.hits) {
      const tick = createElement("i", "tick hit");
      tick.style.left = formatPercent(hit.entry.time);
      getElement("marks").append(tick);
    }
    const hasQuery = !!state.query;
    getElement("search-previous").hidden = getElement("search-next").hidden = !hasQuery || !state.hits.length;
    getElement("hit-legend").hidden = !hasQuery || !state.hits.length;
    state.hitIndex = -1;
    getElement("search-count").textContent = hasQuery
      ? (state.hits.length ? `${state.hits.length} Treffer` : "kein Treffer") +
        (contextMatchCount ? ` · ${contextMatchCount} im Kontext` : "")
      : "";
    getElement("empty").style.display = entries.some(
      (entry) => entry.kind !== "episode" && entry.kind !== "end" && isVisible(entry),
    )
      ? "none"
      : "block";
    // Invalid value, so `update` determines the current line anew (visibility may have changed).
    state.currentIndex = -2;
    updateForPosition();
  }
  function goToHit(direction: number) {
    if (!state.hits.length) return;
    if (state.hitIndex >= 0) state.hits[state.hitIndex]!.mark.classList.remove("current");
    state.hitIndex = (state.hitIndex + direction + state.hits.length) % state.hits.length;
    const hit = state.hits[state.hitIndex]!;
    hit.mark.classList.add("current");
    getElement("search-count").textContent = `${state.hitIndex + 1} von ${state.hits.length}`;
    if (state.follow) setFollow(false);
    state.scriptScrollUntil = performance.now() + 900;
    scroller.scrollTo({
      top: Math.max(0, scroller.scrollTop + getOffsetInScroller(hit.entry.item) - scroller.clientHeight * 0.3),
      behavior: reducedMotion.matches ? "auto" : "smooth",
    });
  }
  const queryInput = getElement<HTMLInputElement>("search-query");
  queryInput.addEventListener("input", search);
  queryInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      goToHit(event.shiftKey ? -1 : 1);
    }
    if (event.key === "Escape") {
      queryInput.value = "";
      search();
      queryInput.blur();
    }
  });
  getElement("search-next").addEventListener("click", () => goToHit(1));
  getElement("search-previous").addEventListener("click", () => goToHit(-1));

  // ───── View ─────
  // Toggle group (font size, time in the margin, light/dark): exactly one button is pressed.
  function setUpToggleGroup(id: string, onChoose: (value: string) => void) {
    getElement(id).addEventListener("click", (event) => {
      const button = (event.target as HTMLElement).closest("button");
      if (!button) return;
      getElement(id)
        .querySelectorAll("button")
        .forEach((groupButton) => groupButton.setAttribute("aria-pressed", String(groupButton === button)));
      onChoose(button.dataset.value ?? "");
    });
  }
  setUpToggleGroup("font-size", (fontScale) => document.documentElement.style.setProperty("--font-scale", fontScale));
  setUpToggleGroup("line-time-format", (lineTimeFormat) => (transcriptList.dataset.lineTime = lineTimeFormat));
  setUpToggleGroup("theme", (value) => {
    if (value) document.documentElement.dataset.theme = value;
    else delete document.documentElement.dataset.theme;
  });
  document.addEventListener("click", (event) => {
    const viewMenu = getElement<HTMLDetailsElement>("view-menu");
    if (viewMenu.open && !viewMenu.contains(event.target as Node)) viewMenu.open = false;
  });

  // ───── Tasten (angelehnt an Feldspur: F8/F9 = 5 s, F7 = Tempo) ─────
  document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.isComposing) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "f") {
      event.preventDefault();
      queryInput.focus();
      queryInput.select();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (document.querySelector("dialog[open]")) return;
    const target = event.target as HTMLElement;
    const inField = target.closest("input:not([type=range]), textarea, select");
    if (event.key === "Escape") {
      const viewMenu = getElement<HTMLDetailsElement>("view-menu");
      if (viewMenu.open) viewMenu.open = false;
      else if (app.dataset.context === "open") toggleContext(false);
      return;
    }
    if (inField) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    const onButton = target.closest("button, summary, a");
    const stepLine = (direction: number) => {
      let lineIndex = state.currentIndex;
      do lineIndex += direction;
      while (entries[lineIndex] && (entries[lineIndex]!.kind === "episode" || !isVisible(entries[lineIndex]!)));
      if (entries[lineIndex]) seek(entries[lineIndex]!.time, true);
    };
    const getCenter = () =>
      state.time >= state.viewFrom && state.time <= state.viewTo ? state.time : (state.viewFrom + state.viewTo) / 2;
    const actions: Record<string, () => boolean | void> = {
      " ": () => {
        if (onButton) return false;
        setPlaying(!state.playing);
      },
      k: () => setPlaying(!state.playing),
      ArrowLeft: () => {
        if (target === seekSlider) return false;
        seek(state.time - 5);
      },
      ArrowRight: () => {
        if (target === seekSlider) return false;
        seek(state.time + 5);
      },
      F8: () => seek(state.time - 5),
      F9: () => seek(state.time + 5),
      j: () => seek(state.time - 30),
      l: () => seek(state.time + 30),
      ArrowUp: () => stepLine(-1),
      ArrowDown: () => stepLine(1),
      n: () => {
        const episodeStarts = viewerData.segments
          .filter((segment) => segment.k === "e")
          .map((segment) => segment.m0 / 1000);
        const target = event.shiftKey
          ? episodeStarts.filter((episodeStart) => episodeStart < state.time - 2).pop()
          : episodeStarts.find((episodeStart) => episodeStart > state.time + 0.5);
        if (target !== undefined) seek(target, true);
      },
      F7: () => {
        const rateIndex = RATES.indexOf(state.rate) + (event.shiftKey ? 1 : -1);
        if (RATES[rateIndex]) setRate(RATES[rateIndex]);
      },
      m: () => getElement("mute").click(),
      f: () => toggleFullscreen(),
      t: () => setFollow(!state.follow),
      c: () => toggleContext(),
      "+": () => zoomAt(0.5, getCenter()),
      "=": () => zoomAt(0.5, getCenter()),
      "-": () => zoomAt(2, getCenter()),
      "/": () => queryInput.focus(),
      "?": () => getElement<HTMLDialogElement>("keyboard-shortcuts").showModal(),
      "0": () => getElement("mix-reset").click(),
    };
    const action = actions[key];
    const lane = /^[1-9]$/.test(key) ? lanes[Number(key) - 1] : undefined;
    if (lane && lane.lane.audio > 0) {
      event.preventDefault();
      if (state.trackControl !== "free") {
        showToast("Einzelne Tonspuren gibt es nach der Freigabe: „Erweiterte Tonspurkontrolle“ unter dem Video.");
        return;
      }
      const laneIndex = lanes.indexOf(lane);
      const isOnlySolo = state.solo.has(laneIndex) && state.solo.size === 1;
      state.solo.clear();
      if (!isOnlySolo) state.solo.add(laneIndex);
      applyMix();
      return;
    }
    if (action && action() !== false) event.preventDefault();
  });

  // ───── Start ─────
  // An address with “#t=seconds” opens at this position (the button “Stelle kopieren” (copy position) sets it).
  const match = /^#t=(\d+)/.exec(location.hash);
  if (match) state.time = clamp(Number(match[1]));
  getElement("video-duration").textContent = ` von ${formatVideoTime(DURATION_SECONDS)}`;
  layoutTimeline();
  setView(0, DURATION_SECONDS);
  applyMix();
  updateForPosition();
  state.scriptScrollUntil = performance.now() + 500;
  scrollToCurrent(true);
  void document.fonts?.ready.then(() => {
    layoutTimeline();
    state.scriptScrollUntil = performance.now() + 500;
    scrollToCurrent(true);
  });
  // Already granted once? Then only ask briefly (Chrome, Edge).
  if (controllable.length >= 2 && "showOpenFilePicker" in window && canUseEngine())
    void requestVideoStore<FileSystemFileHandle>("readonly", (store) => store.get(videoKey)).then(async (handle) => {
      if (!handle) return;
      state.knownHandle = handle;
      const queryPermission = (handle as unknown as { queryPermission?: (options: unknown) => Promise<string> })
        .queryPermission;
      const permission = queryPermission
        ? await queryPermission.call(handle, { mode: "read" }).catch(() => "prompt")
        : "prompt";
      if (permission === "granted" && (await grantTracks(await handle.getFile(), handle, true))) return;
      setTrackControl("known");
    });
  // For tests and for looking things up in the console.
  (window as unknown as { feldspur: unknown }).feldspur = {
    state,
    viewerData,
    seek,
    restore,
    setView,
    mix: applyMix,
    setTrackControl,
    openTrackControl: openTrackControlDialog,
    grant: grantTracks,
    get engine() {
      return engine;
    },
  };
}
