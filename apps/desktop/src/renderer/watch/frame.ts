/**
 * Der Rahmen des Schritts „Vorschau“ (Issue #131): zeigt die Seite des Viewers in der App und spielt dazu die
 * Originale ab. Einstieg von `watch.html`; die Oberfläche (`Watch.tsx`) bindet die Seite als `<iframe>` ein.
 *
 * Ablauf: Nach dem Laden meldet der Rahmen `ready`, bekommt mit `load` die Seite (`WatchPreview`), baut sie auf, legt
 * die Wiedergabe aus den Originalen an (`player.ts`) und startet dann denselben `viewerMain` wie die ausgegebene
 * HTML-Datei (`packages/media/src/viewer/runtime.ts`). Für einen neuen Stand lädt die Oberfläche den Rahmen neu,
 * denn `viewerMain` hängt sich einmal an das Dokument. Die Nachrichten stehen in `messages.ts`.
 */
import { viewerMain } from "@feldspur/media/viewer-runtime";
import type { FrameView, FromFrame, ToFrame } from "./messages.ts";
import { createPlayer, type MontagePlayer } from "./player.ts";

/** Was `viewerMain` zum Nachsehen an `window.feldspur` hängt, soweit der Rahmen es braucht. */
interface ViewerHandle {
  S: { t: number; cur: number; follow: boolean };
  seek: (t: number, follow?: boolean) => void;
  restore: (v: FrameView) => void;
}

const send = (m: FromFrame, transfer: Transferable[] = []) => window.parent.postMessage(m, "*", transfer);
let player: MontagePlayer | null = null;

/** Die oberste sichtbare Zeile des Textes und ihr Abstand zum oberen Rand; null ohne Zeilen. */
function topLine(): FrameView["top"] {
  const sc = document.getElementById("scroll");
  if (!sc) return null;
  const y0 = sc.getBoundingClientRect().top;
  for (const li of document.querySelectorAll<HTMLElement>("#tr > li[data-m]")) {
    if (li.offsetParent === null) continue;
    const r = li.getBoundingClientRect();
    if (r.bottom > y0) return { t: Number(li.dataset.m) / 1000, dy: Math.round(r.top - y0) };
  }
  return null;
}

/** Die Seite aufbauen und den Viewer starten; `m.view` ist der Stand, an dem es weitergeht. */
function load(m: Extract<ToFrame, { type: "load" }>): void {
  const style = document.createElement("style");
  style.textContent = m.preview.css;
  document.head.append(style);
  // Die Seite kommt fertig aus dem Hauptprozess (`viewerParts`), alle Texte sind dort maskiert.
  document.body.innerHTML = m.preview.body;

  player = createPlayer(document.getElementById("vid")!, m.preview.plan, {
    levels: new Map(m.levels),
    tracks: m.preview.tracks,
  });
  // Die Freigabe einer Videodatei gibt es in der App nicht: Die Einzelspuren spielt `player` selbst.
  viewerMain(() => Promise.reject(new Error("In der App gibt es keine Videodatei")), player);
  const viewer = (window as unknown as { feldspur: ViewerHandle }).feldspur;
  if (m.view) viewer.restore(m.view);

  // Stand melden, sobald er sich ändert: Stelle, Mitlaufen und was oben im Text steht (auch nach eigenem Scrollen).
  let told = "";
  const tell = (view: FrameView) => {
    const key = JSON.stringify({ ...view, t: Math.round(view.t * 4) });
    if (key === told) return;
    told = key;
    send({ type: "view", view });
  };
  setInterval(() => {
    // Solange der Viewer den Stand noch unsichtbar herstellt, gibt es nichts Neues zu merken.
    if (document.getElementById("scroll")?.style.visibility === "hidden") return;
    tell({ t: viewer.S.t, follow: viewer.S.follow, top: topLine() });
  }, 400);

  // „Bearbeiten“: an der Zeile oder mit E an der aktuellen Zeile.
  const edit = (li: Element | null | undefined) => {
    const index = Number((li as HTMLElement | null)?.dataset.i);
    if (!li?.querySelector(".edit") || !Number.isInteger(index)) return;
    player?.pause();
    // Zurück im Schritt soll die bearbeitete Zeile dastehen, auch wenn gerade eine andere lief.
    if (li.getAttribute("aria-current") !== "true") viewer.seek(Number((li as HTMLElement).dataset.m) / 1000, true);
    // Zurück steht diese Zeile als aktuelle da; wo der Text gerade hinscrollt, zählt nicht.
    tell({ t: viewer.S.t, follow: true, top: null });
    send({ type: "edit", index });
  };
  document.addEventListener("click", (ev) => {
    const b = (ev.target as HTMLElement).closest(".edit");
    if (b) edit(b.closest("li"));
  });
  document.addEventListener("keydown", (ev) => {
    const typing = (ev.target as HTMLElement).closest("input:not([type=range]), textarea, select");
    // Kürzel der App (Suche, Rückgängig) gelten auch hier; Strg+F gehört der Suche im Text.
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() !== "f") {
      // Im Suchfeld gehören Rückgängig, Wiederholen und die Zwischenablage dem Feld. Weitergereicht nähme Strg+Z
      // zusätzlich den letzten Schritt am Projekt zurück: Die App sieht von außen nicht, dass hier getippt wird.
      if (typing && /^[zyacxv]$/i.test(ev.key)) return;
      const { key, ctrlKey, metaKey, shiftKey, altKey } = ev;
      send({ type: "key", key, ctrlKey, metaKey, shiftKey, altKey });
      return;
    }
    if (ev.key.toLowerCase() !== "e" || typing || ev.altKey || document.querySelector("dialog[open]")) return;
    ev.preventDefault();
    edit(document.querySelector('#tr > li[aria-current="true"]'));
  });

  // Bilder erst holen, wenn sie ins Bild kommen: Die Oberfläche rendert sie aus den Originalen (auch PDF-Seiten).
  const seen = new IntersectionObserver(
    (list) => {
      for (const e of list) {
        if (!e.isIntersecting) continue;
        seen.unobserve(e.target);
        send({ type: "image", n: Number((e.target as HTMLElement).dataset.img) });
      }
    },
    { rootMargin: "400px" },
  );
  document.querySelectorAll("img[data-img]").forEach((img) => seen.observe(img));
}

window.addEventListener("message", (ev) => {
  if (ev.source !== window.parent) return;
  const m = ev.data as ToFrame;
  if (m.type === "load" && !player) load(m);
  else if (m.type === "pause") player?.pause();
  else if (m.type === "image") {
    const img = document.querySelector<HTMLImageElement>(`img[data-img="${m.n}"]`);
    if (!img) return;
    if (m.data) img.src = URL.createObjectURL(new Blob([m.data], { type: "image/jpeg" }));
    else img.closest(".img")?.replaceWith(Object.assign(document.createElement("span"), noImage));
  }
});
/** Platzhalter für ein Bild, das sich in der App nicht zeigen lässt. */
const noImage = { className: "noimg", textContent: "[Bild lässt sich hier nicht zeigen, siehe Originaldatei]" };

send({ type: "ready" });
