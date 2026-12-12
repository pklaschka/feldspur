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
 * embeds the function. In the app the same function runs in the “Vorschau” (preview) step (issue #131): there
 * `apps/desktop/src/renderer/watch/frame.ts` calls it in a frame of its own and gives it, with `ViewerHost`, a
 * playback from the originals instead of the montage video. The HTML skeleton with all IDs and the data (`D`,
 * type `ViewerData`) come from `html.ts`, the look from `style.ts`. Structure below: helpers, state (`S`), lines,
 * context, images, timeline, video, audio tracks, search, view, keys, start. There is no framework: the script
 * sets `data-` attributes and CSS variables, the CSS does the rest.
 * Comments inside the function can end up in the exported HTML file, so keep them sparse there.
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
 * outside.
 * Times without suffix are seconds of video time here (like `video.currentTime`), the data in `D` on the other hand ms.
 */
export function viewerMain(readMp4: typeof readMp4Audio, host?: ViewerHost): void {
  // ───── Hilfen ─────
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const element = (tag: string, cls?: string, text?: string | number) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = String(text);
    return e;
  };
  const p2 = (n: number) => String(n).padStart(2, "0");
  const D = JSON.parse($("feldspur-daten").textContent || "{}") as ViewerData;
  // Remember access to the video under the first two blocks of the montage ID: they stand for the video,
  // the third block only for the text state.
  const videoKey = D.montageId.split("-").slice(0, 3).join("-");
  const DUR = Math.max(0.001, D.durationMs / 1000);
  const clamp = (t: number) => Math.min(DUR, Math.max(0, t));
  /** Time of day (ms) at a position of the video (s); in a card it stands still. */
  const clockMsAt = (t: number) => {
    const ms = t * 1000;
    const s = D.segments.find((x) => ms >= x.m0 && ms < x.m1) ?? D.segments[D.segments.length - 1];
    if (!s) return 0;
    return s.k === "c" ? s.c0 : s.c0 + Math.min(ms - s.m0, s.c1 - s.c0);
  };
  const fmtClock = (ms: number, withSeconds = true) => new Date(ms).toISOString().slice(11, withSeconds ? 19 : 16);
  const clock = (t: number, withSeconds = true) => fmtClock(clockMsAt(t), withSeconds);
  const vt = (t: number) => {
    const a = Math.floor(t);
    return `${Math.floor(a / 3600)}:${p2(Math.floor(a / 60) % 60)}:${p2(a % 60)}`;
  };
  const stamp = (t: number) => {
    const z = Math.round(t * 10);
    const s = Math.floor(z / 10);
    return `#${p2(Math.floor(s / 3600))}:${p2(Math.floor(s / 60) % 60)}:${p2(s % 60)}-${z % 10}#`;
  };
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const percent = (t: number) => `${(t / DUR) * 100}%`;
  const app = $("app");
  const vid = host ? host.video : $<HTMLVideoElement>("vid");
  const tr = $("tr");
  const sc = $("scroll");

  // ───── Zustand ─────
  const S = {
    // Aktuelle Stelle in Sekunden Videozeit.
    t: 0,
    playing: false,
    rate: 1,
    // “Text läuft mit” (text follows): the session transcript scrolls to the current line.
    follow: true,
    // Index of the current line in `entries`, −1 = none.
    cur: -1,
    q: "",
    hits: [] as { e: Entry; m: HTMLElement }[],
    hit: -1,
    // Device tracks switched to solo and mute (index in `lanes`).
    solo: new Set<number>(),
    mute: new Set<number>(),
    // Audio tracks: only the mix · video known from earlier, access still to be confirmed · individual tracks granted.
    sound: (host ? "free" : "mix") as "mix" | "known" | "free",
    // Until then (performance.now) scrolling counts as triggered by the script and does not end following.
    progUntil: 0,
    userMuted: false,
    volume: 1,
    // The montage video is not next to the HTML file or cannot be loaded.
    missing: false,
    // Visible section of the timeline (s) and its dimensions in px: width of the labels, width of the lane.
    v0: 0,
    v1: DUR,
    tlLab: 0,
    tlW: 0,
    // Video file chosen by hand and, where the browser can, its file handle (for remembering access).
    picked: null as File | null,
    pickedHandle: null as FileSystemFileHandle | null,
    knownHandle: null as FileSystemFileHandle | null,
  };
  const RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];

  // ───── Lines (already in the page as HTML) ─────
  interface Entry {
    li: HTMLElement;
    t: number;
    kind: string;
    body: HTMLElement | null;
    text: string;
  }
  const entries: Entry[] = [...tr.children].map((li) => {
    const h = li as HTMLElement;
    const body = h.classList.contains("k-episode") ? null : h.querySelector<HTMLElement>(".tx > .body");
    return {
      li: h,
      t: Number(h.dataset.m) / 1000,
      kind: (/\bk-(\w+)/.exec(h.className) ?? ["", ""])[1]!,
      body,
      text: body?.textContent ?? "",
    };
  });
  const hiddenKinds = new Set<string>();
  // Start of a recording, sync note and card share one toggle (“Beginn, Sync, Leerlauf”).
  const GROUP_OF: Record<string, string> = { start: "tech", sync: "tech", card: "tech" };
  const visible = (e: Entry) => !hiddenKinds.has(GROUP_OF[e.kind] ?? e.kind);
  entries.forEach((e) =>
    e.li.addEventListener("click", (event) => {
      const sel = getSelection();
      if ((sel && !sel.isCollapsed) || (event.target as HTMLElement).closest(".img, .ref, .edit")) return;
      seek(e.t, true);
    }),
  );

  function fillText(node: HTMLElement, text: string): number {
    // Only text nodes, never innerHTML with data.
    node.textContent = "";
    const q = S.q.toLowerCase();
    if (!q) {
      node.textContent = text;
      return 0;
    }
    let i = 0;
    let n = 0;
    const low = text.toLowerCase();
    for (;;) {
      const j = low.indexOf(q, i);
      if (j < 0) break;
      node.append(text.slice(i, j), element("mark", "", text.slice(j, j + q.length)));
      i = j + q.length;
      n++;
    }
    node.append(text.slice(i));
    return n;
  }

  // Show and hide line kinds
  const GROUPS: [string, string, string][] = [
    ["line", "Mitschrift", "var(--ink-2)"],
    ["diary", "Tagebuch", "var(--session-transcript-diary-color)"],
    ["photo", "Fotos", "var(--session-transcript-photo-color)"],
    ["tech", "Beginn, Sync, Leerlauf", "var(--session-transcript-start-color)"],
  ];
  for (const [k, label, col] of GROUPS) {
    const n = entries.filter((e) => (GROUP_OF[e.kind] ?? e.kind) === k).length;
    if (!n) continue;
    const b = element("label", "kind");
    const box = element("input") as HTMLInputElement;
    box.type = "checkbox";
    box.checked = true;
    box.dataset.n = String(n);
    box.dataset.k = k;
    b.style.setProperty("--c", col);
    b.append(box, element("i"), label, element("span", "num", n));
    box.addEventListener("change", () => {
      if (box.checked) hiddenKinds.delete(k);
      else hiddenKinds.add(k);
      tr.classList.toggle(`no-${k}`, !box.checked);
      filterState();
      search();
    });
    $("chips").append(b);
  }
  function filterState() {
    const off = [...$("chips").querySelectorAll<HTMLInputElement>("input:not(:checked)")];
    const n = off.reduce((a, b) => a + Number(b.dataset.n), 0);
    $("hidden-n").hidden = $("filtered").hidden = !off.length;
    $("hidden-n").textContent = `−${n}`;
    $("filtered-t").textContent = `${n} Zeilen sind ausgeblendet.`;
  }
  $("show-all").addEventListener("click", () => {
    $("chips")
      .querySelectorAll<HTMLInputElement>("input")
      .forEach((b) => {
        b.checked = true;
        tr.classList.remove(`no-${b.dataset.k}`);
      });
    hiddenKinds.clear();
    filterState();
    search();
  });

  // ───── Kontext ─────
  const ctxBtn = document.getElementById("ctx-btn");
  const ctxItems = [...document.querySelectorAll<HTMLElement>(".c-item")].map((li) => {
    const body = li.querySelector<HTMLElement>(".body");
    return { li, body, text: body?.textContent ?? "" };
  });
  function toggleContext(open?: boolean) {
    if (!ctxBtn) return;
    const now = open ?? app.dataset.context !== "open";
    app.dataset.context = now ? "open" : "closed";
    ctxBtn.setAttribute("aria-expanded", String(now));
    if (now) $("ctx-close").focus({ preventScroll: true });
    else ctxBtn.focus({ preventScroll: true });
    requestAnimationFrame(layoutTimeline);
  }
  function openContext(id: string) {
    toggleContext(true);
    const li = document.getElementById(id);
    if (!li) return;
    li.scrollIntoView({ block: "start", behavior: reduce.matches ? "auto" : "smooth" });
    li.classList.add("flash");
    setTimeout(() => li.classList.remove("flash"), 1600);
  }
  ctxBtn?.addEventListener("click", () => toggleContext());
  $("ctx-close").addEventListener("click", () => toggleContext(false));
  document.querySelectorAll<HTMLElement>(".det button[data-m]").forEach((b) =>
    b.addEventListener("click", () => {
      seek(Number(b.dataset.m) / 1000, true);
      if (innerWidth <= 860) toggleContext(false);
    }),
  );
  document.querySelectorAll<HTMLElement>(".ref[data-ctx]").forEach((b) =>
    b.addEventListener("click", (event) => {
      event.stopPropagation();
      openContext(b.dataset.ctx!);
    }),
  );

  // ───── Images large ─────
  document.querySelectorAll<HTMLButtonElement>("button.img").forEach((b) =>
    b.addEventListener("click", (event) => {
      event.stopPropagation();
      const image = b.querySelector("img");
      if (!image) return;
      const caption = image.alt;
      $("lb-h").textContent = caption.split(" · ")[0] ?? caption;
      const big = image.cloneNode() as HTMLImageElement;
      big.removeAttribute("loading");
      big.removeAttribute("width");
      big.removeAttribute("height");
      $("lb-img").replaceChildren(big);
      $("lb-cap").textContent = caption;
      $<HTMLDialogElement>("lb").showModal();
    }),
  );
  document.querySelectorAll("dialog").forEach((d) => {
    d.addEventListener("click", (event) => {
      const t = event.target as HTMLElement;
      if (t === d || t.closest("[data-close]")) d.close();
    });
  });
  $("keys-btn").addEventListener("click", () => $<HTMLDialogElement>("keys").showModal());

  // ───── Zeitleiste ─────
  const tl = $("tl");
  const eps = $("eps");
  for (const s of D.segments) {
    const isEp = s.k === "e";
    const b = element(isEp ? "button" : "div", `seg ${isEp ? "ep" : "gap"}`, isEp && s.n ? `Episode ${s.n}` : "");
    b.style.left = percent(s.m0 / 1000);
    b.style.width = `calc(${percent((s.m1 - s.m0) / 1000)} - 2px)`;
    if (isEp) {
      (b as HTMLButtonElement).type = "button";
      b.title = `${s.n ? `Episode ${s.n}` : "Aufnahmen"}: ${fmtClock(s.c0)}–${fmtClock(s.c1)}`;
      b.addEventListener("click", (event) => {
        event.stopPropagation();
        seek(s.m0 / 1000, true);
      });
      b.dataset.m0 = String(s.m0);
      b.dataset.m1 = String(s.m1);
    } else b.title = `Zwischenzeit ${fmtClock(s.c0)}–${fmtClock(s.c1)}`;
    eps.append(b);
  }
  for (const e of entries) {
    if (e.kind !== "photo" && e.kind !== "diary") continue;
    const i = element("i", `tick ${e.kind}`);
    i.style.left = percent(e.t);
    i.title = `${e.li.querySelector(".hd")?.textContent?.replace(/:\s*$/, "") ?? ""} · ${clock(e.t, false)}`;
    $("marks").append(i);
  }
  const IC_AUDIO = "M8 2.5a2 2 0 0 1 2 2v3.5a2 2 0 0 1-4 0V4.5a2 2 0 0 1 2-2ZM4 8a4 4 0 0 0 8 0M8 12v2.5";
  const IC_VIDEO =
    "M3 5.5h7.5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1ZM11.5 8.2 15 6v6l-3.5-2.2";
  const waves: { path: Element; data: Uint8Array; step: number; t0: number; dur: number }[] = [];
  const lanes = D.lanes.map((lane, n) => {
    const row = element("div", `tl-row lane k-${lane.kind}`);
    const lab = element("div", "tl-lab");
    lab.insertAdjacentHTML(
      "beforeend",
      `<span class="badge-k"><svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="${lane.kind === "video" ? IC_VIDEO : IC_AUDIO}"/></svg></span>`,
    );
    const name = element("span", "name", lane.title);
    name.title = lane.title + (lane.ref ? " (Referenzuhr)" : "");
    lab.append(name);
    if (lane.ref)
      lab.insertAdjacentHTML(
        "beforeend",
        '<svg class="ref" viewBox="0 0 13 14" role="img" aria-label="Referenzuhr"><title>Referenzuhr</title><path d="M1.5 1v12" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><path d="M1.5 1.2 12 4.2 1.5 7.2Z" fill="currentColor"/></svg>',
      );
    let s: HTMLElement | null = null;
    let m: HTMLElement | null = null;
    // Solo and mute button only if the device has its own audio track in the video (track 0 is the mix).
    if (lane.audio > 0) {
      s = element("button", "ms solo", "S");
      m = element("button", "ms mute", "M");
      for (const b of [s, m]) {
        (b as HTMLButtonElement).type = "button";
        b.setAttribute("aria-pressed", "false");
      }
      s.setAttribute("aria-label", `Nur ${lane.title} hören`);
      s.title = `Nur diese Spur hören (${n + 1})`;
      m.setAttribute("aria-label", `${lane.title} stumm`);
      m.title = "Stumm";
      s.addEventListener("click", () => {
        toggleSet(S.solo, n);
        mix();
      });
      m.addEventListener("click", () => {
        toggleSet(S.mute, n);
        mix();
      });
      lab.append(s, m);
    }
    const track = element("div", "tl-track");
    const zin = element("div", "zin");
    for (const c of lane.clips) {
      const d = element("div", "clip");
      d.style.left = percent(c.m0 / 1000);
      d.style.width = percent((c.m1 - c.m0) / 1000);
      d.title = `${c.label} · ${c.file} · ${clock(c.m0 / 1000)}–${clock(c.m1 / 1000 - 0.001)}`;
      if (c.w && c.ws) {
        // Envelope of the recording; only the visible section is drawn (drawWaves).
        const bin = atob(c.w);
        const data = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i);
        const t0 = c.m0 / 1000;
        const durationSeconds = Math.max(0.001, (c.m1 - c.m0) / 1000);
        d.insertAdjacentHTML(
          "beforeend",
          '<svg preserveAspectRatio="none" aria-hidden="true"><path fill="none" stroke="currentColor" vector-effect="non-scaling-stroke" style="stroke-width:1.5px"/></svg>',
        );
        const svg = d.firstElementChild!;
        svg.setAttribute("viewBox", `0 0 ${durationSeconds} 100`);
        waves.push({ path: svg.firstElementChild!, data, step: c.ws / 1000, t0, dur: durationSeconds });
      }
      d.append(element("span", "", c.label));
      zin.append(d);
    }
    track.append(zin);
    row.append(lab, track);
    $("lanes").append(row);
    return { lane, row, s, m };
  });
  if (!D.lanes.length) $("tl-head").hidden = true;
  const toggleSet = (set: Set<number>, n: number) => (set.has(n) ? set.delete(n) : set.add(n));
  const audible = (n: number) => !S.mute.has(n) && (!S.solo.size || S.solo.has(n));
  const controllable = lanes.filter((l) => l.lane.audio > 0);
  // Device tracks exist only if the video has them (from two devices with audio).
  $("sound-btn").hidden = controllable.length < 2;

  const seekEl = $<HTMLInputElement>("seek");
  seekEl.max = String(Math.floor(DUR));
  seekEl.addEventListener("input", () => seek(Number(seekEl.value)));

  // Zoom: visible section v0…v1 (s). The lanes only shift their content (.zin).
  const MIN_SPAN = Math.min(DUR, 20);
  function setView(v0: number, v1: number) {
    const span = Math.min(DUR, Math.max(MIN_SPAN, v1 - v0));
    let a = v0;
    if (a + span > DUR) a = DUR - span;
    if (a < 0) a = 0;
    S.v0 = a;
    S.v1 = a + span;
    tl.style.setProperty("--zx", `${(-a / span) * 100}%`);
    tl.style.setProperty("--zw", `${(DUR / span) * 100}%`);
    const z = DUR / span;
    tl.dataset.zoom = z < 1.01 ? "1" : "n";
    $("zoom-lvl").textContent = ` · ${z < 10 ? z.toFixed(1).replace(".", ",") : Math.round(z)}×`;
    // The episodes' labels stay visible even if their start sticks out of the section on the left.
    eps.querySelectorAll<HTMLElement>(".seg.ep").forEach((b) => {
      const cut = ((S.v0 - Number(b.dataset.m0) / 1000) / span) * S.tlW;
      b.style.paddingLeft = cut > 0 ? `${cut + 11}px` : "";
    });
    drawGrid();
    queueWaves();
    placeHead();
  }
  function zoomAt(factor: number, at: number) {
    const span = S.v1 - S.v0;
    const next = Math.min(DUR, Math.max(MIN_SPAN, span * factor));
    const f = (at - S.v0) / span;
    setView(at - f * next, at - f * next + next);
  }
  /** Waveforms: one bar per BAR_PX, only in the visible section (and a bit beyond). */
  const BAR_PX = 1.6;
  function drawWaves() {
    if (!S.tlW) return;
    const span = S.v1 - S.v0;
    for (const w of waves) {
      // Bar width in seconds: bound to a fixed grid so nothing flickers when shifting.
      const bar = Math.max(w.step, (span / S.tlW) * BAR_PX);
      const a = Math.max(0, Math.floor((S.v0 - span * 0.5 - w.t0) / bar));
      const b = Math.min(Math.ceil(w.dur / bar), Math.ceil((S.v1 + span * 0.5 - w.t0) / bar));
      let d = "";
      for (let k = a; k < b; k++) {
        const i0 = Math.floor((k * bar) / w.step);
        const i1 = Math.min(w.data.length, Math.max(i0 + 1, Math.floor(((k + 1) * bar) / w.step)));
        let v = 0;
        for (let i = i0; i < i1; i++) if (w.data[i]! > v) v = w.data[i]!;
        const h = (0.05 + (v / 255) * 0.95) * 46;
        d += `M${((k + 0.5) * bar).toFixed(3)} ${(50 - h).toFixed(1)}V${(50 + h).toFixed(1)}`;
      }
      w.path.setAttribute("d", d);
      // Zoomed in far, the bars get wider so no comb appears.
      (w.path as SVGElement).style.strokeWidth = `${Math.max(1.5, (bar / span) * S.tlW - 0.6).toFixed(2)}px`;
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
    const g = $("grid");
    g.textContent = "";
    if (!S.tlW) return;
    const span = S.v1 - S.v0;
    const step = STEPS.find((s) => (s / span) * S.tlW >= 78) ?? STEPS[STEPS.length - 1]!;
    // In real time round by time of day (full quarter hours), otherwise by video time.
    const offset = D.realtime ? (clockMsAt(0) / 1000) % step : 0;
    for (let t = Math.ceil((S.v0 + offset) / step) * step - offset; t <= S.v1; t += step) {
      const x = ((t - S.v0) / span) * S.tlW;
      if (x < 30 || x > S.tlW - 20) continue;
      const i = element("i");
      i.style.left = `${x}px`;
      const lbl = D.realtime ? clock(t, step < 60) : vt(t);
      const s = element("span", "num", lbl);
      s.style.left = `${x}px`;
      g.append(i, s);
    }
  }
  /** Measures the timeline anew (after resizing, full screen, expanding and collapsing) and redraws. */
  function layoutTimeline() {
    const a = tl.getBoundingClientRect();
    const b = eps.parentElement!.parentElement!.getBoundingClientRect();
    S.tlLab = b.left - a.left;
    S.tlW = b.width;
    tl.style.setProperty("--lab", `${S.tlLab}px`);
    tl.style.setProperty("--tlw", `${S.tlW}px`);
    $("stage").style.setProperty("--lab", `${S.tlLab}px`);
    drawGrid();
    queueWaves();
    placeHead();
  }
  function placeHead() {
    const span = S.v1 - S.v0;
    const x = ((S.t - S.v0) / span) * S.tlW;
    const ph = $("ph");
    ph.style.visibility = x < -1 || x > S.tlW + 1 ? "hidden" : "visible";
    ph.style.transform = `translateX(${x}px)`;
  }
  /** When playing and jumping, the playhead stays in the section. */
  function keepInView() {
    const span = S.v1 - S.v0;
    if (span >= DUR) return;
    if (S.t < S.v0 || S.t > S.v1 - span * 0.04) setView(S.t - span * 0.1, S.t + span * 0.9);
  }
  const tAt = (event: { clientX: number }) => {
    const r = tl.getBoundingClientRect();
    return clamp(S.v0 + ((event.clientX - r.left - S.tlLab) / (S.tlW || 1)) * (S.v1 - S.v0));
  };
  let drag: "seek" | "pan" | null = null;
  let panFrom = { x: 0, v0: 0 };
  tl.addEventListener("pointerdown", (event) => {
    const t = event.target as HTMLElement;
    if (t.closest("button") || !t.closest(".tl-track")) return;
    tl.setPointerCapture(event.pointerId);
    if (t.closest("#ruler")) {
      drag = "pan";
      panFrom = { x: event.clientX, v0: S.v0 };
      tl.classList.add("panning");
      return;
    }
    drag = "seek";
    seek(tAt(event));
  });
  tl.addEventListener("pointermove", (event) => {
    if (drag === "pan") {
      const span = S.v1 - S.v0;
      const v0 = panFrom.v0 - ((event.clientX - panFrom.x) / (S.tlW || 1)) * span;
      setView(v0, v0 + span);
      return;
    }
    if (drag === "seek") seek(tAt(event));
    const tip = $("tip");
    if (!(event.target as HTMLElement).closest(".tl-track") && !drag) {
      tip.style.display = "none";
      return;
    }
    const t = tAt(event);
    tip.style.display = "block";
    tip.style.left = `${S.tlLab + ((t - S.v0) / (S.v1 - S.v0)) * S.tlW}px`;
    tip.textContent = `${clock(t)} · Video ${vt(t)}`;
  });
  const endDrag = () => {
    drag = null;
    tl.classList.remove("panning");
  };
  tl.addEventListener("pointerup", endDrag);
  tl.addEventListener("pointercancel", endDrag);
  tl.addEventListener("pointerleave", () => ($("tip").style.display = "none"));
  // Mouse wheel zooms (without Ctrl), Shift+wheel or sideways swiping shifts.
  tl.addEventListener(
    "wheel",
    (event) => {
      if (!(event.target as HTMLElement).closest(".tl-track, .grid") && !(event.target as HTMLElement).closest(".tl"))
        return;
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
      const dx = event.deltaX * unit;
      const dy = event.deltaY * unit;
      const span = S.v1 - S.v0;
      if (event.shiftKey || Math.abs(dx) > Math.abs(dy)) {
        const d = ((event.shiftKey && !dx ? dy : dx) / (S.tlW || 1)) * span;
        setView(S.v0 + d, S.v1 + d);
        return;
      }
      zoomAt(Math.exp(dy * 0.0016), tAt(event));
    },
    { passive: false },
  );
  $("zoom-in").addEventListener("click", () => zoomAt(0.5, S.t >= S.v0 && S.t <= S.v1 ? S.t : (S.v0 + S.v1) / 2));
  $("zoom-out").addEventListener("click", () => zoomAt(2, S.t >= S.v0 && S.t <= S.v1 ? S.t : (S.v0 + S.v1) / 2));
  $("zoom-all").addEventListener("click", () => setView(0, DUR));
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
  }).observe(eps.parentElement!.parentElement!);

  // ───── Video ─────
  function setMissing(on: boolean) {
    S.missing = on;
    app.dataset.video = on ? "missing" : "ok";
    if (on) setPlayingUi(false);
  }
  vid.addEventListener("error", () => setMissing(true));
  vid.querySelector("source")?.addEventListener("error", () => setMissing(true));
  vid.addEventListener("loadedmetadata", () => {
    setMissing(false);
    const d = vid.duration;
    const warn = $("warn");
    if (Number.isFinite(d) && Math.abs(d - DUR) > 2) {
      $("warn-t").textContent =
        `Das Video ist ${vt(d)} lang, erwartet sind ${vt(DUR)}. Vielleicht gehört es zu einer anderen Ausgabe: Die Zeilen passen dann nicht zum Bild.`;
      warn.hidden = false;
    } else warn.hidden = true;
    const native = nativeTracks();
    if (native && native.length > 1 && native.length === D.audio.length) nativeOk = true;
    if (Math.abs(vid.currentTime - S.t) > 0.3) vid.currentTime = S.t;
  });
  function setPlayingUi(on: boolean) {
    S.playing = on;
    $("video").dataset.playing = String(on);
    $("play").setAttribute("aria-label", on ? "Anhalten" : "Abspielen");
    $("play-ic").innerHTML = on ? '<path d="M4 2.5h3v11H4zM9 2.5h3v11H9z"/>' : '<path d="M4.5 2.5v11l9-5.5z"/>';
  }
  // Playing always goes through the <video>; `S.playing` and the audio playback follow its events below.
  function setPlaying(on: boolean) {
    if (S.missing) return;
    if (on) {
      if (S.t >= DUR - 0.05) seek(0);
      void vid.play().catch(() => setPlayingUi(false));
      engine?.ctx.resume().catch(() => {});
    } else vid.pause();
  }
  vid.addEventListener("play", () => {
    setPlayingUi(true);
    requestAnimationFrame(tick);
  });
  vid.addEventListener("pause", () => {
    setPlayingUi(false);
    engineStop();
  });
  vid.addEventListener("ended", () => setPlayingUi(false));
  vid.addEventListener("playing", () => engineRestart());
  vid.addEventListener("waiting", () => engineStop());
  vid.addEventListener("seeking", () => engineStop());
  vid.addEventListener("seeked", () => {
    if (!vid.paused) engineRestart();
  });
  vid.addEventListener("ratechange", () => mix());
  vid.addEventListener("timeupdate", () => {
    if (!S.playing) {
      S.t = vid.currentTime;
      update();
    }
  });
  function tick() {
    if (!S.playing) return;
    S.t = clamp(vid.currentTime);
    update();
    keepInView();
    requestAnimationFrame(tick);
  }
  /**
   * Restore a remembered state (the preview in the app after changing steps): position `t` (s), whether
   * the text follows, and which line was at the top (`top`: position of the line in s, `dy` its distance to the top
   * edge).
   * Nothing is animated, because one was already there; until the text is in place, it stays invisible.
   */
  function restore(r: { t: number; follow: boolean; top?: { t: number; dy: number } | null }) {
    S.t = clamp(r.t);
    if (!S.missing && vid.readyState > 0) vid.currentTime = S.t;
    keepInView();
    // Determine the current line without following already scrolling.
    S.follow = false;
    update();
    S.follow = r.follow;
    $("sheet").dataset.follows = String(r.follow);
    $("follow").setAttribute("aria-checked", String(r.follow));
    const anchor = r.top ? entries.find((e) => e.t >= r.top!.t - 0.0005 && visible(e))?.li : undefined;
    const current = S.cur >= 0 ? entries[S.cur]!.li : undefined;
    const li = anchor ?? (r.follow ? current : undefined);
    if (!li) return backState();
    sc.style.visibility = "hidden";
    place(li, anchor ? r.top!.dy : followAt(), () => {
      // If the text was following and the current line is still outside the calm area, go there, also without
      // animation.
      if (r.follow && current && anchor) {
        const top = rel(current);
        if (top <= Math.max(sc.clientHeight * 0.12, 70) || top + current.offsetHeight >= sc.clientHeight * 0.7)
          return place(current, followAt(), () => {
            sc.style.visibility = "";
            backState();
          });
      }
      sc.style.visibility = "";
      backState();
    });
  }
  /** Jump to position `t` (s); `follow` switches “Text läuft mit” (text follows) back on. */
  function seek(t: number, follow?: boolean) {
    S.t = clamp(t);
    if (!S.missing && vid.readyState > 0) vid.currentTime = S.t;
    keepInView();
    // First determine the current line, then follow: otherwise the text scrolls to the previous line.
    update();
    if (follow) setFollow(true, true);
  }
  /** Update everything that depends on the current position: clock, playhead, episode, current line. */
  function update() {
    $("now-clock").textContent = clock(S.t);
    $("now-vt-t").textContent = vt(S.t);
    seekEl.value = String(Math.floor(S.t));
    seekEl.setAttribute("aria-valuetext", `Uhrzeit ${clock(S.t)}, Video ${vt(S.t)}`);
    placeHead();
    const ms = S.t * 1000;
    eps.querySelectorAll<HTMLElement>(".seg.ep").forEach((b) => {
      const on = ms >= Number(b.dataset.m0) && ms < Number(b.dataset.m1);
      if (on) b.setAttribute("aria-current", "true");
      else b.removeAttribute("aria-current");
    });
    // Current line: the last visible line that has already begun (episode heads do not count).
    let lo = 0;
    let hi = entries.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (entries[mid]!.t <= S.t + 0.005) lo = mid + 1;
      else hi = mid;
    }
    let current = lo - 1;
    while (current >= 0 && (entries[current]!.kind === "episode" || !visible(entries[current]!))) current--;
    if (current !== S.cur) {
      if (S.cur >= 0) entries[S.cur]?.li.removeAttribute("aria-current");
      S.cur = current;
      if (current >= 0) entries[current]!.li.setAttribute("aria-current", "true");
      if (S.follow) toCurrent(false);
    }
    backState();
  }
  const rel = (li: HTMLElement) => li.getBoundingClientRect().top - sc.getBoundingClientRect().top;
  /** Where the current line stands while following: a good quarter below the top edge. */
  const followAt = () => Math.max(sc.clientHeight * 0.28, 76);
  /**
   * Put the line `li` immediately at `want` px below the top edge of the text. Lines outside the view have only
   * an estimated height (content-visibility, images load late); as soon as they are drawn, the target shifts.
   * Therefore it is adjusted without animation in the next frames until the line stays put.
   */
  function place(li: HTMLElement, want: number, done?: () => void) {
    scrollTarget = null;
    // Lines out of view have only estimated heights (content-visibility); only once shown do they get their real one,
    // and the
    // line moves. Therefore keep adjusting until it stays still for two frames (at most about 1 s).
    let rounds = 0;
    let calm = 0;
    const fix = () => {
      const d = rel(li) - want;
      if (Math.abs(d) >= 1) {
        S.progUntil = performance.now() + 300;
        sc.scrollTop += d;
        calm = 0;
      } else calm++;
      if (calm < 2 && ++rounds < 60) requestAnimationFrame(fix);
      else done?.();
    };
    fix();
  }
  function toCurrent(always: boolean) {
    const li = S.cur >= 0 ? entries[S.cur]!.li : null;
    if (!li) return;
    const top = rel(li);
    const h = sc.clientHeight;
    // Only shift when the line leaves the calm area: that way the text stands still most of the time.
    if (!always && top > Math.max(h * 0.12, 70) && top + li.offsetHeight < h * 0.7) return;
    const want = followAt();
    // Do not animate long distances: across estimated heights a smooth scroll lands off target and would have to
    // jump at the end. Smooth only when the target is almost in view already.
    if (reduce.matches || Math.abs(top - want) > h * 1.5) return place(li, want);
    S.progUntil = performance.now() + 900;
    scrollTarget = li;
    sc.scrollTo({ top: Math.max(0, sc.scrollTop + top - want), behavior: "smooth" });
  }
  // Lines outside the view have only an estimated height (content-visibility, images load late). If the
  // line is not where it should be after scrolling, adjust once without animation.
  let scrollTarget: HTMLElement | null = null;
  sc.addEventListener("scrollend", () => {
    const li = scrollTarget;
    scrollTarget = null;
    if (!li || !S.follow || S.cur < 0 || entries[S.cur]!.li !== li) return;
    if (Math.abs(rel(li) - followAt()) >= 24) place(li, followAt());
  });
  function setFollow(on: boolean, quiet?: boolean) {
    S.follow = on;
    $("sheet").dataset.follows = String(on);
    $("follow").setAttribute("aria-checked", String(on));
    if (on) toCurrent(!quiet);
    backState();
  }
  /** Button “back to the current position”: only without following and when the current line is out of view. */
  function backState() {
    const li = S.cur >= 0 ? entries[S.cur]!.li : null;
    const b = $("back");
    if (!li) {
      b.classList.remove("show");
      return;
    }
    const top = rel(li);
    const out = top + li.offsetHeight < 30 || top > sc.clientHeight - 10;
    b.classList.toggle("show", !S.follow && out);
    b.dataset.dir = top < 0 ? "up" : "down";
    $("back-t").textContent = `· ${clock(S.t)}`;
  }
  // Following ends only when someone scrolls themselves (wheel, finger, scroll bar, page keys).
  let userAt = -1e9;
  const user = () => {
    userAt = performance.now();
    S.progUntil = 0;
  };
  for (const n of ["wheel", "touchstart", "touchmove"]) sc.addEventListener(n, user, { passive: true });
  // Scroll bar: the click hits the scroll area itself. A click on a line is not scrolling.
  sc.addEventListener("pointerdown", (ev) => ev.target === sc && user(), { passive: true });
  sc.addEventListener("keydown", (event) => {
    if (["PageUp", "PageDown", "Home", "End"].includes(event.key)) user();
  });
  sc.addEventListener(
    "scroll",
    () => {
      const now = performance.now();
      if (S.follow && now > S.progUntil && now - userAt < 1500) setFollow(false);
      else backState();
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
      const y0 = sc.getBoundingClientRect().top;
      const e = entries.find((x) => x.li.offsetParent !== null && x.li.getBoundingClientRect().bottom > y0);
      anchor = e ? { li: e.li, dy: rel(e.li) } : null;
    });
  }
  new ResizeObserver(() => {
    // During smooth scrolling `scrollend` catches up; an intervention here would cancel the scrolling.
    if (!anchor || scrollTarget || noting) return;
    const d = rel(anchor.li) - anchor.dy;
    if (Math.abs(d) < 1) return;
    S.progUntil = Math.max(S.progUntil, performance.now() + 100);
    sc.scrollTop += d;
  }).observe(tr);
  $("back").addEventListener("click", () => setFollow(true));
  $("follow").addEventListener("click", () => setFollow(!S.follow));
  $("play").addEventListener("click", () => setPlaying(!S.playing));
  $("video").addEventListener("click", (event) => {
    if (!(event.target as HTMLElement).closest(".v-missing")) setPlaying(!S.playing);
  });
  $("video").addEventListener("dblclick", (event) => {
    if (!(event.target as HTMLElement).closest(".v-missing")) toggleFullscreen();
  });
  $("back5").addEventListener("click", () => seek(S.t - 5));
  $("fwd5").addEventListener("click", () => seek(S.t + 5));
  let toastTimer = 0;
  function toast(s: string) {
    const t = $("toast");
    t.textContent = s;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 2600) as unknown as number;
  }
  $("copy").addEventListener("click", async () => {
    const s = `${D.title} ${D.date} · Uhrzeit ${clock(S.t)} · ${stamp(S.t)} · ${D.montageId}`;
    try {
      history.replaceState(null, "", `#t=${Math.floor(S.t)}`);
    } catch {
      // Some browsers do not allow this with file://; the position is then only in the copied text.
    }
    try {
      await navigator.clipboard.writeText(s);
      toast(`Stelle kopiert: ${s}`);
    } catch {
      toast(s);
    }
  });
  function setRate(r: number) {
    S.rate = r;
    vid.playbackRate = r;
    $("rate").textContent = `${String(r).replace(".", ",")}×`;
  }
  $("rate").addEventListener("click", () => setRate(RATES[(RATES.indexOf(S.rate) + 1) % RATES.length]!));
  function applyVolume() {
    // If the viewer plays the device tracks itself, the video stays muted, otherwise the mix would be heard twice.
    const engineOn = engineWanted();
    vid.muted = S.userMuted || engineOn;
    vid.volume = S.volume;
    if (engine) engine.master.gain.value = S.userMuted ? 0 : S.volume;
    $("mute").setAttribute("aria-pressed", String(S.userMuted));
  }
  $("mute").addEventListener("click", () => {
    S.userMuted = !S.userMuted;
    applyVolume();
  });
  $<HTMLInputElement>("volume").addEventListener("input", (event) => {
    S.volume = Number((event.target as HTMLInputElement).value) / 100;
    applyVolume();
  });
  $("tracks-btn").addEventListener("click", () => {
    const open = $("stage").dataset.tracks !== "open";
    $("stage").dataset.tracks = open ? "open" : "closed";
    $("tracks-btn").setAttribute("aria-expanded", String(open));
    layoutTimeline();
  });

  // Full screen: image and control bar.
  const proj = $("proj");
  function toggleFullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else if (proj.requestFullscreen) void proj.requestFullscreen().catch(() => {});
  }
  if (!document.fullscreenEnabled) $("fs").hidden = true;
  $("fs").addEventListener("click", toggleFullscreen);
  document.addEventListener("fullscreenchange", () => {
    $("fs").setAttribute("aria-label", document.fullscreenElement ? "Vollbild verlassen" : "Vollbild");
    requestAnimationFrame(layoutTimeline);
  });

  // Video missing: choose it yourself. The chosen file then also counts as granting the individual tracks.
  async function pickVideo(): Promise<{ file: File; handle: FileSystemFileHandle | null } | null> {
    const w = window as unknown as {
      showOpenFilePicker?: (o: unknown) => Promise<FileSystemFileHandle[]>;
    };
    if (w.showOpenFilePicker) {
      try {
        const [h] = await w.showOpenFilePicker({
          id: "feldspur-viewer",
          types: [{ description: "Montagevideo", accept: { "video/mp4": [".mp4"] } }],
        });
        return h ? { file: await h.getFile(), handle: h } : null;
      } catch (error) {
        if ((error as Error).name === "AbortError") return null;
      }
    }
    return new Promise((resolve) => {
      const input = element("input") as HTMLInputElement;
      input.type = "file";
      input.accept = "video/mp4,.mp4";
      input.addEventListener("change", () => {
        const f = input.files?.[0];
        resolve(f ? { file: f, handle: null } : null);
      });
      input.addEventListener("cancel", () => resolve(null));
      input.click();
    });
  }
  $("pick-video").addEventListener("click", async (event) => {
    event.stopPropagation();
    const got = await pickVideo();
    if (!got) return;
    S.picked = got.file;
    S.pickedHandle = got.handle;
    vid.src = URL.createObjectURL(got.file);
  });

  // ───── Audio tracks ─────
  // Default: the mix (track 1), as every player plays it. Only after access is granted does the viewer play
  // the device tracks itself: read the file (readMp4), decode packets with WebCodecs, output via Web Audio in sync
  // with the (then muted) video. Safari can handle several audio tracks itself (audioTracks).
  interface NativeTrack {
    enabled: boolean;
  }
  const nativeTracks = () =>
    (vid as unknown as { audioTracks?: { length: number; [i: number]: NativeTrack } }).audioTracks;
  // The browser offers the video's audio tracks itself (set as soon as the video is loaded).
  let nativeOk = !!host;
  const canEngine = () =>
    typeof (window as unknown as { AudioDecoder?: unknown }).AudioDecoder === "function" &&
    typeof AudioContext === "function";

  /** Own audio playback of the device tracks from the granted video file. */
  interface Engine {
    file: File;
    info: Mp4AudioInfo;
    ctx: AudioContext;
    master: GainNode;
    /** One gain node per audio track of the file (index like `info.audio`). */
    gains: GainNode[];
    /** Decoded blocks, key “track:block”. */
    cache: Map<string, Promise<{ buf: AudioBuffer; start: number } | null>>;
    sources: Set<AudioBufferSourceNode>;
    scheduled: Set<string>;
    /** This point of the audio clock (`ctx`) corresponds to this video time (`v`); null = stopped. */
    anchor: { ctx: number; v: number } | null;
    /** Counts up at every stop: blocks requested for an earlier run are discarded. */
    gen: number;
    timer: number;
  }
  let engine: Engine | null = null;
  // The audio is decoded and scheduled in blocks of this many seconds.
  const BLOCK = 2;

  // The own playback only steps in when something really is solo or muted, and only at normal speed:
  // it cannot go faster or slower, then the video's mix stays.
  function engineWanted() {
    return S.sound === "free" && !nativeOk && !!engine && (S.solo.size > 0 || S.mute.size > 0) && S.rate === 1;
  }
  function makeEngine(file: File, info: Mp4AudioInfo): Engine {
    const ctx = new AudioContext({ latencyHint: "playback" });
    const master = ctx.createGain();
    master.connect(ctx.destination);
    const gains = info.audio.map(() => {
      const g = ctx.createGain();
      g.connect(master);
      return g;
    });
    return {
      file,
      info,
      ctx,
      master,
      gains,
      cache: new Map(),
      sources: new Set(),
      scheduled: new Set(),
      anchor: null,
      gen: 0,
      timer: 0,
    };
  }
  const lowerBound = (a: Float64Array, x: number) => {
    let lo = 0;
    let hi = a.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (a[mid]! < x) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
  async function decodeBlock(e: Engine, tk: Mp4AudioTrack, b: number) {
    const t0 = b * BLOCK;
    const i0 = lowerBound(tk.times, t0);
    const i1 = lowerBound(tk.times, t0 + BLOCK);
    if (i1 <= i0) return null;
    // Two packets before it to let the decoder settle; their output is discarded.
    const p0 = Math.max(0, i0 - 2);
    let from = Infinity;
    let to = 0;
    for (let i = p0; i < i1; i++) {
      from = Math.min(from, tk.offsets[i]!);
      to = Math.max(to, tk.offsets[i]! + tk.sizes[i]!);
    }
    const bytes = new Uint8Array(await e.file.slice(from, to).arrayBuffer());
    const outs: AudioData[] = [];
    let failed: unknown = null;
    const dec = new AudioDecoder({
      output: (d) => outs.push(d),
      error: (err) => (failed = err),
    });
    dec.configure({
      codec: tk.codec,
      sampleRate: tk.sampleRate,
      numberOfChannels: tk.channels,
      ...(tk.config ? { description: tk.config } : {}),
    });
    for (let i = p0; i < i1; i++) {
      const o = tk.offsets[i]! - from;
      dec.decode(
        new EncodedAudioChunk({
          type: "key",
          timestamp: Math.round(tk.times[i]! * 1e6),
          duration: Math.round(tk.durations[i]! * 1e6),
          data: bytes.subarray(o, o + tk.sizes[i]!),
        }),
      );
    }
    await dec.flush().catch((err) => (failed = err));
    if (dec.state !== "closed") dec.close();
    const keep = outs.filter((d) => d.timestamp >= tk.times[i0]! * 1e6 - 500);
    for (const d of outs) if (!keep.includes(d)) d.close();
    if (failed || !keep.length) {
      for (const d of keep) d.close();
      return null;
    }
    const first = keep[0]!;
    const channels = first.numberOfChannels;
    const total = keep.reduce((a, d) => a + d.numberOfFrames, 0);
    const buffer = e.ctx.createBuffer(channels, total, first.sampleRate);
    let at = 0;
    for (const d of keep) {
      for (let c = 0; c < channels; c++) {
        const temporary = new Float32Array(d.numberOfFrames);
        d.copyTo(temporary, { planeIndex: c, format: "f32-planar" });
        buffer.copyToChannel(temporary, c, at);
      }
      at += d.numberOfFrames;
      d.close();
    }
    return { buf: buffer, start: first.timestamp / 1e6 };
  }
  function block(e: Engine, k: number, b: number) {
    const key = `${k}:${b}`;
    let p = e.cache.get(key);
    if (!p) {
      p = decodeBlock(e, e.info.audio[k]!, b).catch(() => null);
      e.cache.set(key, p);
      // At most about one minute of audio per track in memory.
      if (e.cache.size > 30 * e.info.audio.length) e.cache.delete(e.cache.keys().next().value!);
    }
    return p;
  }
  /** Audio tracks that should be audible right now (indices in the video). */
  const wantedTracks = () => lanes.filter((l, n) => l.lane.audio > 0 && audible(n)).map((l) => l.lane.audio);
  /** Schedules the next seconds of audio (every 200 ms) and restarts when image and audio drift apart. */
  function pump() {
    const e = engine;
    if (!e || !e.anchor) return;
    const now = e.ctx.currentTime;
    const vNow = e.anchor.v + (now - e.anchor.ctx);
    if (Math.abs(vid.currentTime - vNow) > 0.12 && now > e.anchor.ctx + 0.3) {
      engineRestart();
      return;
    }
    const gen = e.gen;
    const b0 = Math.floor(Math.max(0, vNow) / BLOCK);
    const b1 = Math.floor((vNow + 4) / BLOCK);
    for (const k of wantedTracks())
      for (let b = b0; b <= b1; b++) {
        const key = `${k}:${b}`;
        if (e.scheduled.has(key)) continue;
        e.scheduled.add(key);
        void block(e, k, b).then((r) => {
          if (!r || e.gen !== gen || !e.anchor) return;
          const when = e.anchor.ctx + (r.start - e.anchor.v);
          const source = e.ctx.createBufferSource();
          source.buffer = r.buf;
          source.connect(e.gains[k]!);
          const soon = e.ctx.currentTime + 0.02;
          if (when >= soon) source.start(when);
          else if (soon - when < r.buf.duration) source.start(soon, soon - when);
          else return;
          e.sources.add(source);
          source.addEventListener("ended", () => e.sources.delete(source));
        });
      }
  }
  function engineStop() {
    const e = engine;
    if (!e) return;
    e.gen++;
    e.anchor = null;
    clearInterval(e.timer);
    for (const s of e.sources) {
      try {
        s.stop();
      } catch {
        // already ended
      }
    }
    e.sources.clear();
    e.scheduled.clear();
  }
  function engineRestart() {
    engineStop();
    const e = engine;
    if (!e || !engineWanted() || vid.paused) return;
    void e.ctx.resume().catch(() => {});
    const lead = 0.15;
    e.anchor = { ctx: e.ctx.currentTime + lead, v: vid.currentTime + lead };
    pump();
    e.timer = setInterval(pump, 200) as unknown as number;
  }

  /** Applies solo and mute: buttons, labels, the browser's audio tracks or own playback. */
  function mix() {
    const solos = lanes.filter((_, n) => S.solo.has(n));
    const mutes = lanes.filter((_, n) => S.mute.has(n));
    const custom = S.sound === "free" && (solos.length > 0 || mutes.length > 0);
    lanes.forEach((l, n) => {
      l.s?.setAttribute("aria-pressed", String(S.solo.has(n)));
      l.m?.setAttribute("aria-pressed", String(S.mute.has(n)));
      l.row.dataset.audible = String(!custom || (l.lane.audio > 0 && audible(n)));
    });
    $("mix-reset").hidden = !solos.length && !mutes.length;
    const names = (ls: typeof lanes) => ls.map((l) => l.lane.title).join(", ");
    $("mix-state").textContent =
      custom && S.rate !== 1 && !nativeOk
        ? `Bei ${String(S.rate).replace(".", ",")}× ist die Mischung zu hören`
        : solos.length
          ? `Nur ${names(solos)}`
          : mutes.length
            ? `Stumm: ${names(mutes)}`
            : S.sound === "free"
              ? "Zu hören: alle Geräte"
              : "Zu hören: Mischung";
    if (nativeOk && S.sound === "free") {
      const list = nativeTracks();
      if (list) {
        const want = new Set(custom ? wantedTracks() : [0]);
        for (let k = 0; k < list.length; k++) list[k]!.enabled = want.has(k);
      }
    }
    if (engine) engine.gains.forEach((g, k) => (g.gain.value = wantedTracks().includes(k) ? 1 : 0));
    host?.mix(custom ? wantedTracks() : null);
    applyVolume();
    engineRestart();
  }
  $("mix-reset").addEventListener("click", () => {
    S.solo.clear();
    S.mute.clear();
    mix();
  });

  // Assistent „Erweiterte Tonspurkontrolle“
  const soundDialog = $<HTMLDialogElement>("sound");
  function setSound(z: "mix" | "known" | "free") {
    S.sound = z;
    app.dataset.sound = z;
    if (z !== "free") {
      S.solo.clear();
      S.mute.clear();
    }
    $("sound-lbl").textContent = z === "free" ? "Einzelspuren" : "Erweiterte Tonspurkontrolle";
    $("sound-btn").title =
      z === "free"
        ? "Die Einzelspuren sind freigegeben. Klick zeigt die Kurzanleitung."
        : "Jedes Gerät einzeln hören, stumm oder solo schalten";
    mix();
    layoutTimeline();
  }
  function soundStep(n: number) {
    soundDialog.dataset.at = String(n);
    [...$("sound-steps").children].forEach((li, i) => {
      li.classList.toggle("done", i + 1 < n);
      if (i + 1 === n) li.setAttribute("aria-current", "step");
      else li.removeAttribute("aria-current");
    });
    if (n !== 2) $("sound-err").hidden = true;
  }
  function soundOpen(n: number) {
    soundStep(n);
    const supported = nativeOk || canEngine();
    $("sound-unsupported").hidden = supported;
    $("sound-next").hidden = !supported;
    if (!soundDialog.open) soundDialog.showModal();
    // Not every browser knows focusVisible yet; without it, it shows the focus ring after a key press, which is fine.
    (soundDialog.querySelector<HTMLElement>(`.wiz-foot[data-step="${n}"] .fill`) ?? $("sound-pick")).focus({
      focusVisible: false,
    } as FocusOptions);
  }
  function soundError(head: string, got: string) {
    $("sound-err-h").textContent = head;
    $("sound-got").textContent = got;
    $("sound-err").hidden = false;
  }
  $("sound-exp").textContent = `${D.mediaFile} · ${vt(DUR)} · ${D.audio.length} Tonspuren`;
  $("sound-found").textContent = `${D.audio.length} Tonspuren gefunden: ${D.audio.join(", ")}.`;

  // Remember access (only Chrome and Edge can store a file handle), in IndexedDB (nothing else is stored).
  function idb<T>(mode: IDBTransactionMode, makeRequest: (s: IDBObjectStore) => IDBRequest): Promise<T | undefined> {
    return new Promise((resolve) => {
      try {
        const r = indexedDB.open("feldspur-viewer", 1);
        r.onupgradeneeded = () => r.result.createObjectStore("videos");
        r.onerror = () => resolve(undefined);
        r.onsuccess = () => {
          try {
            const request = makeRequest(r.result.transaction("videos", mode).objectStore("videos"));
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
  async function grant(file: File, handle: FileSystemFileHandle | null, quiet = false): Promise<boolean> {
    $("sound-wait").hidden = quiet;
    $("sound-err").hidden = true;
    let info: Mp4AudioInfo | null = null;
    try {
      info = await readMp4(async (o, l) => new Uint8Array(await file.slice(o, o + l).arrayBuffer()), file.size);
    } catch {
      info = null;
    }
    $("sound-wait").hidden = true;
    if (!info || info.audio.length !== D.audio.length || Math.abs(info.durationS - DUR) > 2) {
      if (!quiet)
        soundError(
          "Das ist ein anderes Video.",
          `${file.name} · ${info ? `${vt(info.durationS)} · ${info.audio.length} Tonspuren` : "kein MP4-Video"}`,
        );
      return false;
    }
    const tk = info.audio[1] ?? info.audio[0]!;
    const support = await AudioDecoder.isConfigSupported({
      codec: tk.codec,
      sampleRate: tk.sampleRate,
      numberOfChannels: tk.channels,
      ...(tk.config ? { description: tk.config } : {}),
    }).catch(() => ({ supported: false }));
    if (!support.supported) {
      if (!quiet) soundError("Dieser Browser kann den Ton nicht lesen.", `${file.name} · ${tk.codec}`);
      return false;
    }
    if (engine) {
      engineStop();
      void engine.ctx.close().catch(() => {});
    }
    engine = makeEngine(file, info);
    if (handle) await idb("readwrite", (s) => s.put(handle, videoKey));
    setSound("free");
    return true;
  }
  async function grantAndShow(file: File, handle: FileSystemFileHandle | null) {
    if (await grant(file, handle)) soundOpen(3);
  }
  $("sound-btn").addEventListener("click", () => soundOpen(S.sound === "free" ? 3 : 1));
  $("sound-next").addEventListener("click", () => {
    if (nativeOk) {
      setSound("free");
      soundOpen(3);
    } else if (S.picked) {
      soundStep(2);
      void grantAndShow(S.picked, S.pickedHandle);
    } else soundOpen(2);
  });
  $("sound-prev").addEventListener("click", () => soundStep(1));
  $("sound-pick").addEventListener("click", async () => {
    const got = await pickVideo();
    if (got) await grantAndShow(got.file, got.handle);
  });
  $("sound-again").addEventListener("click", async () => {
    const h = S.knownHandle as unknown as {
      requestPermission?: (o: unknown) => Promise<string>;
      getFile: () => Promise<File>;
    } | null;
    if (!h?.requestPermission) return;
    const p = await h.requestPermission({ mode: "read" }).catch(() => "denied");
    if (p !== "granted") return;
    if (await grant(await h.getFile(), S.knownHandle, true))
      toast("Einzelspuren sind wieder frei. S und M stehen an den Gerätespuren.");
    else soundOpen(2);
  });
  {
    const dz = $("sound-drop");
    for (const n of ["dragenter", "dragover"])
      dz.addEventListener(n, (event) => {
        event.preventDefault();
        dz.classList.add("over");
      });
    dz.addEventListener("dragleave", () => dz.classList.remove("over"));
    dz.addEventListener("drop", async (event) => {
      event.preventDefault();
      dz.classList.remove("over");
      const item = event.dataTransfer?.items[0] as
        | (DataTransferItem & { getAsFileSystemHandle?: () => Promise<FileSystemHandle | null> })
        | undefined;
      const handlePromise = item?.getAsFileSystemHandle?.().catch(() => null);
      const f = event.dataTransfer?.files[0];
      if (!f) return;
      const h = await handlePromise;
      await grantAndShow(f, h && h.kind === "file" ? (h as FileSystemFileHandle) : null);
    });
  }

  // ───── Suche ─────
  function search() {
    S.q = $<HTMLInputElement>("q").value.trim();
    S.hits = [];
    for (const e of entries) {
      if (!e.body) continue;
      const n = fillText(e.body, e.text);
      if (n && visible(e)) e.body.querySelectorAll("mark").forEach((m) => S.hits.push({ e, m }));
    }
    let inCtx = 0;
    for (const c of ctxItems) if (c.body) inCtx += fillText(c.body, c.text);
    $("marks")
      .querySelectorAll(".hit")
      .forEach((n) => n.remove());
    for (const h of S.hits) {
      const i = element("i", "tick hit");
      i.style.left = percent(h.e.t);
      $("marks").append(i);
    }
    const has = !!S.q;
    $("q-prev").hidden = $("q-next").hidden = !has || !S.hits.length;
    $("hit-legend").hidden = !has || !S.hits.length;
    S.hit = -1;
    $("q-cnt").textContent = has
      ? (S.hits.length ? `${S.hits.length} Treffer` : "kein Treffer") + (inCtx ? ` · ${inCtx} im Kontext` : "")
      : "";
    $("empty").style.display = entries.some((e) => e.kind !== "episode" && e.kind !== "end" && visible(e))
      ? "none"
      : "block";
    // Invalid value, so `update` determines the current line anew (visibility may have changed).
    S.cur = -2;
    update();
  }
  function gotoHit(d: number) {
    if (!S.hits.length) return;
    if (S.hit >= 0) S.hits[S.hit]!.m.classList.remove("cur");
    S.hit = (S.hit + d + S.hits.length) % S.hits.length;
    const h = S.hits[S.hit]!;
    h.m.classList.add("cur");
    $("q-cnt").textContent = `${S.hit + 1} von ${S.hits.length}`;
    if (S.follow) setFollow(false);
    S.progUntil = performance.now() + 900;
    sc.scrollTo({
      top: Math.max(0, sc.scrollTop + rel(h.e.li) - sc.clientHeight * 0.3),
      behavior: reduce.matches ? "auto" : "smooth",
    });
  }
  const q = $<HTMLInputElement>("q");
  q.addEventListener("input", search);
  q.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      gotoHit(event.shiftKey ? -1 : 1);
    }
    if (event.key === "Escape") {
      q.value = "";
      search();
      q.blur();
    }
  });
  $("q-next").addEventListener("click", () => gotoHit(1));
  $("q-prev").addEventListener("click", () => gotoHit(-1));

  // ───── View ─────
  // Toggle group (font size, time in the margin, light/dark): exactly one button is pressed.
  function seg3(id: string, onChoose: (v: string) => void) {
    $(id).addEventListener("click", (event) => {
      const b = (event.target as HTMLElement).closest("button");
      if (!b) return;
      $(id)
        .querySelectorAll("button")
        .forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      onChoose(b.dataset.v ?? "");
    });
  }
  seg3("fsz", (v) => document.documentElement.style.setProperty("--fs", v));
  seg3("margin-time", (v) => (tr.dataset.time = v));
  seg3("theme", (v) => {
    if (v) document.documentElement.dataset.theme = v;
    else delete document.documentElement.dataset.theme;
  });
  document.addEventListener("click", (event) => {
    const m = $<HTMLDetailsElement>("ansicht");
    if (m.open && !m.contains(event.target as Node)) m.open = false;
  });

  // ───── Tasten (angelehnt an Feldspur: F8/F9 = 5 s, F7 = Tempo) ─────
  document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.isComposing) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "f") {
      event.preventDefault();
      q.focus();
      q.select();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (document.querySelector("dialog[open]")) return;
    const target = event.target as HTMLElement;
    const inField = target.closest("input:not([type=range]), textarea, select");
    if (event.key === "Escape") {
      const m = $<HTMLDetailsElement>("ansicht");
      if (m.open) m.open = false;
      else if (app.dataset.context === "open") toggleContext(false);
      return;
    }
    if (inField) return;
    const k = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    const onButton = target.closest("button, summary, a");
    const step = (d: number) => {
      let i = S.cur;
      do i += d;
      while (entries[i] && (entries[i]!.kind === "episode" || !visible(entries[i]!)));
      if (entries[i]) seek(entries[i]!.t, true);
    };
    const center = () => (S.t >= S.v0 && S.t <= S.v1 ? S.t : (S.v0 + S.v1) / 2);
    const act: Record<string, () => boolean | void> = {
      " ": () => {
        if (onButton) return false;
        setPlaying(!S.playing);
      },
      k: () => setPlaying(!S.playing),
      ArrowLeft: () => {
        if (target === seekEl) return false;
        seek(S.t - 5);
      },
      ArrowRight: () => {
        if (target === seekEl) return false;
        seek(S.t + 5);
      },
      F8: () => seek(S.t - 5),
      F9: () => seek(S.t + 5),
      j: () => seek(S.t - 30),
      l: () => seek(S.t + 30),
      ArrowUp: () => step(-1),
      ArrowDown: () => step(1),
      n: () => {
        const list = D.segments.filter((s) => s.k === "e").map((s) => s.m0 / 1000);
        const nx = event.shiftKey ? list.filter((t) => t < S.t - 2).pop() : list.find((t) => t > S.t + 0.5);
        if (nx !== undefined) seek(nx, true);
      },
      F7: () => {
        const i = RATES.indexOf(S.rate) + (event.shiftKey ? 1 : -1);
        if (RATES[i]) setRate(RATES[i]);
      },
      m: () => $("mute").click(),
      f: () => toggleFullscreen(),
      t: () => setFollow(!S.follow),
      c: () => toggleContext(),
      "+": () => zoomAt(0.5, center()),
      "=": () => zoomAt(0.5, center()),
      "-": () => zoomAt(2, center()),
      "/": () => q.focus(),
      "?": () => $<HTMLDialogElement>("keys").showModal(),
      "0": () => $("mix-reset").click(),
    };
    const action = act[k];
    const lane = /^[1-9]$/.test(k) ? lanes[Number(k) - 1] : undefined;
    if (lane && lane.lane.audio > 0) {
      event.preventDefault();
      if (S.sound !== "free") {
        toast("Einzelne Tonspuren gibt es nach der Freigabe: „Erweiterte Tonspurkontrolle“ unter dem Video.");
        return;
      }
      const n = lanes.indexOf(lane);
      const only = S.solo.has(n) && S.solo.size === 1;
      S.solo.clear();
      if (!only) S.solo.add(n);
      mix();
      return;
    }
    if (action && action() !== false) event.preventDefault();
  });

  // ───── Start ─────
  // An address with “#t=seconds” opens at this position (the button “Stelle kopieren” (copy position) sets it).
  const match = /^#t=(\d+)/.exec(location.hash);
  if (match) S.t = clamp(Number(match[1]));
  $("now-dur").textContent = ` von ${vt(DUR)}`;
  layoutTimeline();
  setView(0, DUR);
  mix();
  update();
  S.progUntil = performance.now() + 500;
  toCurrent(true);
  void document.fonts?.ready.then(() => {
    layoutTimeline();
    S.progUntil = performance.now() + 500;
    toCurrent(true);
  });
  // Already granted once? Then only ask briefly (Chrome, Edge).
  if (controllable.length >= 2 && "showOpenFilePicker" in window && canEngine())
    void idb<FileSystemFileHandle>("readonly", (s) => s.get(videoKey)).then(async (h) => {
      if (!h) return;
      S.knownHandle = h;
      const q = (h as unknown as { queryPermission?: (o: unknown) => Promise<string> }).queryPermission;
      const p = q ? await q.call(h, { mode: "read" }).catch(() => "prompt") : "prompt";
      if (p === "granted" && (await grant(await h.getFile(), h, true))) return;
      setSound("known");
    });
  // For tests and for looking things up in the console.
  (window as unknown as { feldspur: unknown }).feldspur = {
    S,
    D,
    seek,
    restore,
    setView,
    mix,
    setSound,
    soundOpen,
    grant,
    get engine() {
      return engine;
    },
  };
}
