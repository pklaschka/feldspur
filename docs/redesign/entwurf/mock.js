const q = new URLSearchParams(location.search);
const screen = q.get("s") || "zeitachse";
if (q.get("dark")) document.documentElement.classList.add("dark");
const anno = q.get("anno");

const P = {
  video: '<path d="M3 7h11v10H3z"/><path d="m14 10 6-3v10l-6-3"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  cam: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  book: '<path d="M5 4h13v16H5z"/><path d="M9 4v16M12 8h3M12 12h3"/>',
  undo: '<path d="M4 9h10a5 5 0 0 1 0 10H8"/><path d="m8 5-4 4 4 4"/>',
  redo: '<path d="M20 9H10a5 5 0 0 0 0 10h6"/><path d="m16 5 4 4-4 4"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  play: '<path d="M7 5v14l12-7z"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  folder: '<path d="M3 6h6l2 3h10v10H3z"/>',
  file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
  pen: '<path d="m4 20 1-4L16 5l3 3L8 19z"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  chev: '<path d="m8 10 4 4 4-4"/>',
  updown: '<path d="m8 9 4-4 4 4M8 15l4 4 4-4"/>',
  anchor: '<circle cx="12" cy="5" r="2"/><path d="M12 7v13M5 13a7 7 0 0 0 14 0M9 11h6"/>',
  pause: '<path d="M9 6v12M15 6v12"/>',
  zoom: '<circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5M11 8v6M8 11h6"/>',
  help: '<circle cx="12" cy="12" r="8"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01"/>',
  shield: '<path d="M12 3 5 6v6c0 4 3 7 7 9 4-2 7-5 7-9V6z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
  cal: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  ear: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5H4v12h4"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  plug: '<path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4"/>',
  hist: '<path d="M4 12a8 8 0 1 0 3-6.2L4 8"/><path d="M4 4v4h4M12 8v4l3 2"/>',
  save: '<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>',
  users: '<circle cx="9" cy="9" r="3.5"/><path d="M3 20a6 6 0 0 1 12 0M16 6a3 3 0 0 1 0 6M17 14a5 5 0 0 1 4 6"/>',
  lock: '<rect x="6" y="11" width="12" height="9" rx="2"/><path d="M9 11V8a3 3 0 0 1 6 0v3"/>',
  box: '<path d="M4 8 12 4l8 4v8l-8 4-8-4z"/><path d="m4 8 8 4 8-4M12 12v8"/>',
};
const ic = (n, s = "") => `<svg class="i" viewBox="0 0 24 24" style="${s}">${P[n]}</svg>`;
const ki = (k) => `<span class="ki ${k}">${ic({ v: "video", a: "mic", p: "cam", d: "book", o: "file" }[k])}</span>`;
const sw = (on, label, cls = "") => `<span class="sw ${on ? "on" : ""} ${cls}"><i></i>${label}</span>`;
const cb = (on, lock) => `<span class="cb ${on ? "on" : ""} ${lock ? "lock" : ""}">${lock ? ic("lock") : on ? ic("check") : ""}</span>`;

// kleine erfundene Szene als Standbild
const scene = (v) => `<svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice"><rect width="320" height="180" fill="${v ? "#b9c6cf" : "#c9cdbd"}"/><rect y="118" width="320" height="62" fill="${v ? "#8d8a80" : "#9a968a"}"/>
<g transform="translate(${v ? 30 : 110} 0)"><path d="M20 62h120l14 26H6z" fill="#b5532c"/><path d="M20 62h20l-6 26H6zM60 62h20l-2 26H56zM100 62h20l6 26h-22z" fill="#f3e5cc"/><rect x="18" y="88" width="4" height="52" fill="#5a4a3c"/><rect x="138" y="88" width="4" height="52" fill="#5a4a3c"/><rect x="14" y="112" width="132" height="30" fill="#6e5a48"/><circle cx="40" cy="108" r="7" fill="#d9a23c"/><circle cx="58" cy="108" r="7" fill="#c9562f"/><circle cx="76" cy="108" r="7" fill="#7f8f5a"/><circle cx="94" cy="108" r="7" fill="#d9a23c"/></g>
<g fill="#3a3530"><circle cx="${v ? 230 : 60}" cy="96" r="9"/><rect x="${v ? 221 : 51}" y="106" width="18" height="46" rx="7"/><circle cx="${v ? 262 : 88}" cy="102" r="8"/><rect x="${v ? 254 : 80}" y="111" width="16" height="42" rx="7"/></g></svg>`;

// ---------- Schale ----------
const MANY = q.get("many");
// [Datum, Name, Zustand: o = offen, ok = ausgegeben, "" = neu]
const sessions = [
  ["07.09.", "Wochenmarkt Südstadt", "ok"],
  ["10.09.", "Vorstandssitzung im Vereinsheim", "o"],
  ["14.09.", "Wochenmarkt, zweiter Besuch", "o"],
  ["19.09.", "Sommerfest am Alten Hafen", ""],
];
const many = [
  ["Juni 2026", [["03.06.", "Wochenmarkt Südstadt", "ok"], ["06.06.", "Wochenmarkt Nordend", "ok"], ["10.06.", "Flohmarkt am Kanal", "ok"], ["17.06.", "Marktbeirat, Sitzung", "ok"], ["24.06.", "Wochenmarkt Südstadt", "ok"]]],
  ["Juli 2026", [["01.07.", "Abendmarkt Altstadt", "ok"], ["08.07.", "Wochenmarkt Nordend", "ok"], ["15.07.", "Aufbau ab 5 Uhr", "o"], ["22.07.", "Gespräch im Ordnungsamt", "ok"], ["29.07.", "Wochenmarkt Südstadt", "ok"]]],
  ["August 2026", [["05.08.", "Abendmarkt Altstadt", "ok"], ["12.08.", "Flohmarkt am Kanal", "o"], ["19.08.", "Wochenmarkt Nordend", "ok"], ["26.08.", "Erntefest der Händler", "ok"]]],
  ["September 2026", [["02.09.", "Wochenmarkt Nordend", "ok"], ["05.09.", "Marktbeirat, Sitzung", "ok"], ["07.09.", "Wochenmarkt Südstadt", "ok"], ["10.09.", "Vorstandssitzung im Vereinsheim", "o"], ["14.09.", "Wochenmarkt, zweiter Besuch", "o"], ["19.09.", "Sommerfest am Alten Hafen", ""]]],
];
function rail(active, job) {
  const a = (s, on) => `<a class="s ${on ? "on" : ""}"><span class="nm2"><span class="d">${s[0]}${MANY ? "" : "2026"}</span>${MANY ? " " : "<br>"}${s[1]}</span>${on && !MANY ? `<span class="rmo" title="Einsatzdaten, umbenennen, löschen">${ic("more")}</span>` : s[2] === "o" ? '<i class="o" title="10 Punkte offen, ausgeben geht trotzdem"></i>' : s[2] === "ok" ? `<span class="ok" title="Ausgegeben am 16.09.2026, Ausgabe aktuell">${ic("check")}</span>` : ""}</a>`;
  const list = MANY
    ? `<div class="flt">${ic("search")}Einsatz finden</div>` + many.map((m, mi) => (mi < 2 ? `<div class="mon">${m[0]} · ${m[1].length} Einsätze ›</div>` : `<div class="mon">${m[0]}</div>` + m[1].map((s) => a(s, active === 2 && s[0] === "14.09.")).join(""))).join("")
    : sessions.map((s, i) => a(s, active === i)).join("");
  return `<nav class="rail ${MANY ? "many" : ""}">
  <div class="brand"><img src="../../../packaging/icon.svg" alt="">Feldspur</div>
  <div class="proj"><div><small>Projekt</small>Stadtteilmärkte</div>${ic("updown", "color:var(--rail-muted)")}</div>
  <a class="${active === "uebersicht" ? "on" : ""}">${ic("cal")}Übersicht</a>
  <h6>Einsätze${MANY ? " · 20" : ""}</h6>
  ${list}
  <a class="add">${ic("plus")}Neuer Einsatz</a>
  <div class="foot">
    ${job ? `<div class="job"><b>${job[0]}</b><br><span style="color:var(--rail-muted)">${job[1]}</span><div class="pb"><i style="width:${job[2]}%"></i></div></div>` : ""}
    <a class="${active === "projekt" ? "on" : ""}">${ic("gear")}Projekt und Datensatz</a>
    <a>${ic("help")}Handbuch</a>
    <div class="ver"><span>Feldspur 0.6.0</span><span style="text-decoration:underline">Zitieren</span></div>
  </div></nav>`;
}
// Raumnamen: Platzhalter, bis Zuri entschieden hat
const rooms = [
  ["material", "Material", 1],
  ["zeitachse", "Zeitachse", 1],
  ["text", "Transkription", 0],
  ["vorschau", "Vorschau", 0],
  ["ausgabe", "Ausgabe", 1],
];
const NEXT = { material: ["Zeitachse", "Alles da? Dann die Uhren abgleichen (Strg 2)"], zeitachse: ["Transkription", "Mitschreiben und Tagebuch abtippen (Strg 3)"], text: ["Vorschau", "Ansehen, wie alles zusammenkommt (Strg 4)"], vorschau: ["Ausgabe", "Stimmt es so? Dann ausgeben (Strg 5)"] };
function head(room, o = {}) {
  return `<header class="head"><div class="t">
    <span class="date">14.09.2026</span><h1>Wochenmarkt, zweiter Besuch</h1><span class="place">Marktplatz</span>
    <span class="btn ghost sm" title="Einsatzdaten">${ic("pen")}Einsatzdaten</span>
    <div class="acts">
      ${o.n === 0 ? `<span class="btn sm" style="color:var(--good)">${ic("check")}Nichts offen</span>` : `<span class="btn sm ${o.open ? "" : "warn"}" ${o.open ? 'style="background:var(--ink);color:var(--panel);border-color:var(--ink)"' : ""}>${ic("list")}${o.n ?? 10} offen</span>`}
      <span class="btn ghost sm" title="Rückgängig: Vorschlag für Handy Testperson A übernommen (Strg Z)">${ic("undo")}</span><span class="btn ghost sm" style="opacity:.4" title="Wiederholen">${ic("redo")}</span>
      <span class="btn sm">${ic("search")}Suchen <span class="kbd">Strg K</span></span>
      <span class="btn ghost sm" title="Hilfe zu diesem Raum: Handbuch, alle Tasten (F1), Zeichenerklärung">${ic("help")}</span>
    </div></div>
    <div class="tabs">${rooms.map((r, ri) => `<span class="tab ${r[0] === room ? "on" : ""}" title="${r[1]} (Strg ${ri + 1})">${r[1]}</span>`).join("")}
    ${o.future ? `<span class="tab future">${ic("shield")}Schutz · später</span>` : ""}${NEXT[room] ? `<span class="btn sm nxt ${o.next ? "pri" : ""}" title="${NEXT[room][1]}">Weiter zur ${NEXT[room][0]} ${ic("arrow")}</span>` : ""}</div>
  </header>`;
}
// Tagesleiste: 09:45–13:45 = 240 Min.
const dp = (h, m) => (((h - 9) * 60 + m - 45) / 240) * 100;
function day(o = {}) {
  const b = (k, a, z, top) => `<b style="left:${dp(...a)}%;width:${dp(...z) - dp(...a)}%;top:${top}px;background:var(--k-${k})"></b>`;
  const lane = `<div class="lane">
    ${[10, 11, 12, 13].map((h) => `<i class="tk" style="left:${dp(h, 0)}%"><span>${h}:00</span></i>`).join("")}
    <i class="ep" style="left:${dp(10, 2)}%;width:${dp(10, 58) - dp(10, 2)}%"></i><i class="ep" style="left:${dp(11, 40)}%;width:${dp(12, 31) - dp(11, 40)}%"></i><i class="ep" style="left:${dp(13, 5)}%;width:${dp(13, 40) - dp(13, 5)}%"></i>
    ${b("audio", [10, 2], [12, 31], 8)}${b("audio", [13, 5], [13, 40], 8)}
    ${b("video", [10, 8], [10, 21], 14)}${b("video", [10, 24], [10, 30], 14)}${b("video", [10, 33], [10, 52], 14)}${b("video", [11, 44], [12, 10], 14)}${b("video", [13, 12], [13, 30], 14)}
    ${[[9, 57], [10, 14], [10, 19], [10, 41], [10, 47], [11, 2], [11, 50], [12, 20], [13, 20], [13, 42]].map((t) => `<i class="dot" style="left:${dp(...t)}%"></i>`).join("")}
    ${o.win ? `<i class="win" style="left:${dp(10, 0)}%;width:${dp(11, 0) - dp(10, 0)}%"></i>` : ""}
    <i class="ph" style="left:${dp(...(o.ph || [10, 36]))}%"></i>
  </div>`;
  if (o.inline) return lane;
  return `<div class="day"><div class="lab" title="Der ganze Einsatz. Ein Klick springt an die Uhrzeit.">${ic("clock")}09:57 – 13:42</div>${lane}</div>`;
}
const shell = (active, inner, job) => `<div class="app">${rail(active, job)}<div class="main" style="position:relative">${inner}</div></div>`;

// ---------- Zeitachse ----------
const tp = (m) => (m / 60) * 100; // 10:00–11:00
const wf = `<svg class="wf" viewBox="0 0 400 34" preserveAspectRatio="none"><path fill="currentColor" d="M0 17${Array.from({ length: 100 }, (_, i) => `L${i * 4} ${17 - (3 + ((i * 37) % 11) + (i % 7 === 0 ? 4 : 0))}`).join("")}L400 17${Array.from({ length: 100 }, (_, i) => `L${400 - i * 4} ${17 + (3 + (((100 - i) * 37) % 11))}`).join("")}Z"/></svg>`;

function pruefen() {
  const li = (on, chip, txt, act) => `<div class="li" ${on ? 'style="background:var(--accent-soft);margin:0 -14px;padding:7px 14px"' : ""}>${chip}<span>${txt}</span><span class="link go">${act}</span></div>`;
  return `<div style="display:flex;gap:6px;align-items:center;padding:8px 0 4px"><span class="chip f sel">Alle 2</span><span class="chip f">Widerspruch 1</span><span class="chip f">ohne Uhrzeit 1</span><span class="chip f">Entschieden 3</span><span class="muted small" style="margin-left:auto">Größter Abstand zuerst</span></div>
    ${li(1, `<span class="chip r">≠ 7:28 Min.</span>`, `<b class="code cv">V-03</b> Metadaten und Dateiname nennen verschiedene Uhrzeiten`, "gerade geöffnet")}
    ${li(0, `<span class="chip">ohne Uhrzeit</span>`, `<b class="code cp">F-014</b> IMG_0234.jpg hat keine lesbare Uhrzeit`, "Uhrzeit eintragen · Als Kontext führen")}
    <div class="li muted"><span class="chip">wartet auf die Uhr</span><span>9 Fotos liegen unsicher, bis die Uhr von Fotos Marktstand abgeglichen ist.</span><span class="link go">Zu den Uhren</span></div>`;
}
function lauf() {
  const t = (n, on) => `<div class="vt" style="grid-template-columns:1fr auto"><span>${n}</span><span class="muted small">${on}</span></div>`;
  return `<div style="display:flex;gap:16px;padding:12px 0;height:100%"><div class="frame" style="height:100%;max-height:240px;flex:none">${scene(0)}<span class="tag">V-03 · Handy Testperson A</span><span class="tag r">Lage unsicher</span></div>
    <div style="width:300px"><div class="serif" style="font-size:17px;font-weight:600">Vorschlag: Handy Testperson A geht 0:12 vor.</div><div class="muted small" style="margin:4px 0 10px">Du hörst beide Tonspuren so, wie der Vorschlag sie legt. Passt er, klingen sie wie eine.</div>
    ${t("A-01 · Audiorekorder ZOOM", "im linken Ohr")}${t("V-03 · Handy Testperson A", "im rechten Ohr")}
    <div style="display:flex;gap:8px;margin-top:14px;align-items:center"><span class="btn sm pri">Übernehmen</span><span class="btn sm">Verwerfen</span><span class="btn ghost sm">Fein abgleichen</span></div></div></div>`;
}
function inspDatei() {
  return `<aside class="insp">
    <div style="display:flex;gap:8px;align-items:center"><b class="code cv" style="font-size:13px">V-02</b><h2>C0002.MP4</h2><span class="btn ghost sm" style="margin-left:auto">${ic("x")}</span></div>
    <div class="muted small">Kamera Stativ · 19:04 Min.</div>
    <div class="frame" style="margin-top:10px">${scene(1)}</div>
    <div style="display:flex;gap:6px;margin-top:10px"><span class="btn sm pri">${ic("pen")}Mitschreiben</span><span class="btn sm">Notiz</span><span class="btn ghost sm" title="Umbenennen, anderes Gerät, als Tagebuchseite führen, entfernen">${ic("more")}</span></div>
    <h3>Lage</h3>
    <div style="font-size:15px"><b>10:33:12 – 10:52:16</b> <span class="chip g">sicher · ± 1 s</span></div>
    <h3>Zeitbelege</h3>
    <div class="ev use"><i class="rd"></i><div><b>Metadaten</b><br><span class="muted small">Kamera sagt 10:35:59, sie geht 2:47 vor</span></div><div class="r">gilt<br>± 1 s</div></div>
    <div class="ev"><i class="rd"></i><div><b>Dateiname</b><br><span class="muted small">kein Datum im Namen</span></div><div class="r">–</div></div>
    <div class="ev"><i class="rd"></i><div><b>Folgeaufnahme</b><br><span class="muted small">schließt ohne Pause an V-01 an und übernimmt deren Uhr</span></div><div class="r">–</div></div>
    <div class="link small" style="margin-top:8px">${ic("plus")}Uhrzeit eintragen oder Stelle mit Uhrzeit markieren</div>
    <div class="more">${ic("chev")}Lautstärke im Montagevideo <span class="muted">automatisch</span></div>
    <div class="more">${ic("chev")}Datei und Prüfsumme <span class="muted">Original unverändert</span></div>
  </aside>`;
}
function inspWiderspruch() {
  const o = (on, t, s) => `<div class="opt ${on ? "on" : ""}"><i class="rd"></i><div><b>${t}</b><br><span class="muted small">${s}</span></div></div>`;
  return `<aside class="insp wide">
    <div style="display:flex;gap:8px;align-items:center"><span class="chip r">≠ Widerspruch</span><b class="code cv" style="font-size:13px">V-03</b><span class="muted small">PXL_20260914_102412.mp4</span><span class="btn ghost sm" style="margin-left:auto">${ic("x")}</span></div>
    <h2 style="margin-top:10px;white-space:normal">Zwei Zeitbelege nennen verschiedene Uhrzeiten.</h2>
    <div class="band"><i style="left:6%;background:var(--k-video)"></i><span style="left:calc(6% + 7px)">Dateiname 10:24:12</span><i style="left:54%;background:var(--warn)"></i><span style="left:calc(54% + 7px)">Metadaten 10:31:40</span></div>
    <div class="muted small">Abstand 7:28 Min. · das Video ist 7:28 Min. lang</div>
    <div class="note" style="margin:10px 0 0;display:block;font-size:13.5px"><b>Wahrscheinliche Ursache:</b> Die Metadaten nennen das Ende der Aufnahme. 10:24:12 plus 7:28 Länge ergibt genau 10:31:40.<div style="margin-top:6px"><span class="btn sm">Bei Handy Testperson A immer als Ende lesen</span><div class="muted small" style="margin-top:4px">Gilt für 1 Video in diesem Einsatz und für alle, die du später von diesem Gerät einsammelst.</div></div></div>
    <h3>Welche Uhrzeit gilt?</h3>
    ${o(1, "Dateiname: Beginn 10:24:12", "dann deckt sich der Ton mit A-01")}
    ${o(0, "Metadaten: Beginn 10:31:40", "dann liegt der Ton 7:28 Min. neben dem von A-01")}
    ${o(0, "Keine der beiden", "Uhrzeit von Hand eintragen oder Ansage markieren")}
    <h3>Begründung <span style="text-transform:none;letter-spacing:0;font-weight:400">· freiwillig, steht im Begleitprotokoll</span></h3>
    <div class="inp" style="min-height:48px;align-items:flex-start;font-size:13.5px">Pixel schreibt das Aufnahmeende in die Metadaten.</div>
    <div style="display:flex;gap:8px;margin-top:12px;align-items:center"><span class="btn pri">Entscheidung festhalten</span><span class="btn sm" style="height:32px">${ic("ear")}Anhören</span></div>
    <div class="muted small" style="margin-top:10px">Lässt sich jederzeit zurücknehmen. Festhalten mit <span class="kbd">Strg Enter</span>, nächster Punkt mit <span class="kbd">N</span>, zurück mit <span class="kbd">Umschalt N</span></div>
  </aside>`;
}
function offen() {
  return `<div class="open sheet">
    <div style="display:flex;align-items:baseline;gap:8px"><span class="h3">10 Punkte offen</span><span class="muted small" style="margin-left:auto">Ausgeben geht trotzdem</span></div>
    <div class="grp">Material</div>
    <div class="li"><span><b>2</b> Originaldateien fehlen, V-04 und V-05</span><span class="link go">Originale suchen…</span></div>
    <div class="grp">Zeitachse · Uhren</div>
    <div class="li"><span>Uhr von <b>Fotos Marktstand</b> nicht abgeglichen</span><span class="link go">Anker setzen</span></div>
    <div class="li"><span><b>Handy Testperson A</b>: Vorschlag 0:12 vor</span><span class="link go">Vorschlag prüfen</span></div>
    <div class="grp">Zeitachse · Tagebuch</div>
    <div class="li"><span><b>3</b> Scanseiten von T-02 nicht eingeordnet</span><span class="link go">Einordnen</span></div>
    <div class="grp">Zeitachse · Zu entscheiden</div>
    <div class="li"><span><b>1 Widerspruch</b>, V-03</span><span class="link go">Entscheiden</span></div>
    <div class="li"><span><b>1 Quelle</b> ohne Uhrzeit, F-014</span><span class="link go">Uhrzeit eintragen</span></div>
    <div class="grp">Ausgabe</div>
    <div class="li"><span>Ausgabe vom 16.09. ist <b>veraltet</b></span><span class="link go">Erneut ausgeben</span></div>
    <div class="grp">Deine Notizen · zählen nicht mit</div>
    <div class="li">${cb(0)}<span>A-01 ab 12:30 noch mitschreiben, Gespräch am Brunnen</span><span class="link go">Öffnen</span></div>
    <div class="li">${cb(0)}<span>T-02 S. 3: Name unleserlich, nachfragen</span><span class="link go">Öffnen</span></div>
  </div>`;
}
// ---------- Text ----------
function textList(sel) {
  const it = (id, k, code, name, m) => `<div class="it ${sel === id ? "on" : ""}">${ki(k)}<b class="code c${k}">${code}</b><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${name}</span><span class="m">${m}</span></div>`;
  return `<div class="lst">
    <div style="padding:4px 10px 0;display:flex;gap:6px"><div class="inp" style="flex:1;color:var(--muted);font-size:13px">${ic("search")}&nbsp; Im Transkript suchen</div></div>
    <h2 class="h4" style="display:flex">Aufnahmen<span class="link small" style="margin-left:auto;text-transform:none;letter-spacing:0;font-weight:400" title="Nur Aufnahmen ohne Zeilen zeigen">2 noch ohne Zeilen</span></h2>
    ${it("a1", "a", "A-01", "ZOOM0001", "360 Zeilen")}${it("v1", "v", "V-01", "C0001", "14")}${it("v2", "v", "V-02", "C0002", "38")}${it("v3", "v", "V-03", "PXL_…2412", "noch nichts")}${it("v4", "v", "V-04", "C0003", `<span class="chip r">Original fehlt</span>`)}${it("v5", "v", "V-05", "C0004", `<span class="chip r">Original fehlt</span>`)}${it("a2", "a", "A-02", "ZOOM0002", "noch nichts")}
    <h2 class="h4">Tagebuch</h2>
    ${it("t1", "d", "T-01", "S. 1", "abgetippt")}${it("t2", "d", "T-02", "Heft, S. 2–A1", "2 von 3 abgetippt")}
    <h2 class="h4" style="display:flex">Kontext<span class="link small" style="margin-left:auto;text-transform:none;letter-spacing:0;font-weight:400">Nach Seite ordnen</span></h2>
    ${it("k1", "o", "K 1", "Zwischenstand", `<span class="ord" title="Ziehen oder Alt + Pfeil: Reihenfolge ändern">${ic("grip")}</span>`)}${it("k2", "o", "K 2", "Lageplan", `<span class="ord" title="Ziehen oder Alt + Pfeil: Reihenfolge ändern">${ic("grip")}</span>`)}
    <div class="it link" style="font-size:13px">${ic("plus")}Kontext schreiben, ohne Scan</div>
    <h2 class="h4">Fotos</h2>
    <div class="it muted">${ki("p")}<span>13 Fotos mit Uhrzeit, 1 ohne</span></div>
  </div>`;
}

// ---------- Material ----------
function leer(o = {}) {
  return shell(3, `<header class="head"><div class="t">${o.neu ? `<span class="inp focus" style="font:600 20px 'Source Serif 4',serif;min-width:330px">Neuer Einsatz<span style="width:1.5px;height:22px;background:var(--accent);display:inline-block;margin-left:2px"></span></span><span class="inp" style="color:var(--muted);min-width:0" title="Feldspur liest das Datum aus dem Material. Du kannst es hier schon eintragen.">Datum: aus dem Material</span><span class="inp" style="color:var(--muted);min-width:0">Ort, freiwillig</span><span class="muted small">Gib dem Einsatz einen Namen. Alles andere kannst du später unter „Einsatzdaten“ nachtragen.</span>` : `<span class="date">19.09.2026</span><h1>Sommerfest am Alten Hafen</h1><span class="place">Alter Hafen</span><span class="btn ghost sm">${ic("pen")}Einsatzdaten</span>`}<div class="acts"><span class="btn sm">${ic("search")}Suchen <span class="kbd">Strg K</span></span><span class="btn ghost sm">${ic("help")}</span></div></div>
    <div class="tabs"><span class="tab on">Material</span><span class="tab">Zeitachse</span><span class="tab">Transkription</span><span class="tab">Vorschau</span><span class="tab">Ausgabe</span></div></header>
  <div class="room"><div class="empty">
    <div class="drop" style="margin:0;padding:34px 30px;flex-direction:column;align-items:flex-start;gap:8px;background:var(--panel)">
      <span class="serif" style="font-size:24px;font-weight:600;color:var(--ink)">Zieh alles hierher, was bei diesem Einsatz entstanden ist.</span>
      <span style="font-size:15.5px;max-width:52ch">Videos, Tonaufnahmen, Fotos, Tagebuchscans und Notizen, einzeln oder als ganze Ordner. Feldspur kopiert und verändert nichts.</span>
      <span style="display:flex;gap:8px;margin-top:10px"><span class="btn pri">${ic("plus")}Dateien wählen…</span><span class="btn">${ic("folder")}Ordner wählen…</span></span>
    </div>
    <div style="margin-top:18px;font-size:15px;max-width:60ch">Feldspur legt alles nach Uhrzeit auf die Zeitachse. Dort gleichst du die Uhren ab und ordnest das Tagebuch ein, in der Transkription schreibst du mit, in der Vorschau siehst du alles zusammen. Die Ausgabe ist ein Ordner für MAXQDA und fürs Archiv.</div>
    <div class="muted small" style="margin-top:10px"><span class="link">Welche Formate gehen?</span> · <span class="link">Tagebuch nicht gescannt? Eintrag ohne Scan anlegen</span></div>
  </div></div>`);
}

// ---------- Ausgabe ----------
function ordner(o = {}) {
  const run = o.run, done = o.done, stale = 1;
  const stat = !run && !done && !o.err && !o.first, stays = o.textonly ? /Dokumentvariablen|Begleitprotokoll|Montagevideo/ : /^$/;
  const mark = (s) => `<span style="width:18px;text-align:center;color:${s === 2 ? "var(--good)" : s === 3 ? "var(--bad)" : s === 1 ? "var(--accent)" : "var(--muted)"}" title="${s === 2 ? "liegt im Ordner" : s === 3 ? "nicht geschrieben" : s === 1 ? "wird gerade geschrieben" : "noch nicht geschrieben"}">${s === 2 ? ic("check") : s === 3 ? ic("x") : s === 1 ? "●" : "○"}</span>`;
  const fx = (ext) => `<span class="fext">${ext}</span>`;
  const f = (on, lock, icn, name, why, sz, st, extra = "") => ((done || run || o.err) && !on && !lock ? "" : `<div class="frow">${run || o.err ? mark(o.err && st === 1 ? 3 : st) : done ? mark(2) : cb(on, lock)}<span class="muted">${ic(icn)}</span><div><span class="fn">${name}</span> <span class="why">${o.err ? (st === 2 ? "liegt im Ordner" : st === 1 ? `<b style="color:var(--bad)">nicht geschrieben</b> · 1,2 GB Platz fehlen` : "noch nicht geschrieben") : why}</span></div><span class="sz">${o.err && st !== 2 ? "" : stat && (on || lock) ? `<span class="fst ${stays.test(name) ? "" : "n"}">${stays.test(name) ? "bleibt liegen" : "wird neu geschrieben"}</span>` : sz}</span>${o.err ? "" : extra}</div>`);
  return shell(2, `${head("ausgabe", done ? { n: 9, clean: ["ausgabe"] } : o.first ? { n: 9 } : {})}
  <div class="room"><div class="col" style="flex:1;overflow:hidden">
    <div class="bar"><span class="h3">Ausgabeordner</span><span class="muted small" style="margin-left:6px">${ic("folder")} …/Stadtteilmärkte-Ausgabe/<b style="color:var(--ink)">2026-09-14_Wochenmarkt-zweiter-Besuch</b></span><span class="link small">Ausgabeordner ändern…</span></div>
    <div style="display:flex;gap:20px;padding:0 0 0 24px;min-height:0">
    <div class="sheet" style="flex:1;overflow:hidden;align-self:flex-start">
      ${run || done ? `<div class="frow" style="border-top:0">${mark(2)}<span class="muted">${ic("shield")}</span><div><span class="fn">Originale geprüft</span> <span class="why">21 Dateien unverändert, 2 fehlen und stehen so im Begleitprotokoll</span></div><span class="sz"></span></div>` : ""}
      <div class="fgrp" ${run || done ? 'style="border-radius:0"' : ""}>Immer dabei <span class="lockn" style="text-transform:none;letter-spacing:0;font-weight:400;margin-left:6px">${ic("lock")} lässt sich nicht abwählen</span></div>
      ${f(0, 1, "file", `Einsatztranskript ${fx(".docx")}`, "für MAXQDA, 412 Zeilen mit Zeitmarken", "1,8 MB", 2)}
      ${f(0, 1, "file", `Dokumentvariablen ${fx(".xlsx")}`, "für MAXQDA", "9 KB", 2)}
      ${f(0, 1, "file", `Begleitprotokoll ${fx(".csv")}`, "Herkunft, Prüfsumme und Zeitbeleg jeder Datei", "14 KB", 2)}
      <div class="fgrp">Montagevideo</div>
      ${f(o.novid ? 0 : 1, 0, "video", `Montagevideo ${fx(".mp4")}`, o.novid ? "nicht gewählt · spart etwa 2,1 GB und 19 Minuten" : run ? "Abschnitt 14 von 46 · rechnet gerade 10:41 Uhr" : done ? "3 Std. 45 Min., ungeschnitten · 720p, 25 Bilder je Sekunde" : "3 Std. 45 Min., ungeschnitten, so lang wie der Einsatz", done ? "2,1 GB" : "", 1, run || done || o.novid ? "" : o.first ? videoOpts() : `<div class="opts vq vsum"><span>720p · 25 Bilder je Sekunde · ausgewogen · Echtzeit · Ton aller Geräte gemischt</span><span class="link">Ändern</span><span class="muted">ergibt etwa <b style="color:var(--ink)">2,1 GB</b> · gilt für alle Einsätze des Projekts</span></div>`)}
      ${f(o.novid ? 0 : 1, 0, "eye", `Viewer ${fx(".html")}`, o.novid ? `<b style="color:var(--warn)">Der Viewer braucht das Montagevideo.</b> <span class="link">Beides ausgeben</span>` : "Montagevideo und Einsatztranskript zusammen im Browser · braucht das Montagevideo", "2,4 MB", 0)}
      <div class="fgrp">Nachweise</div>
      ${f(1, 0, "file", `LIESMICH ${fx(".html")}`, "erklärt den Ordner, mit Tabelle für den Methodenteil", "40 KB", 0)}
      ${f(1, 0, "hist", `Änderungsprotokoll ${fx(".csv")}`, "jede Änderung an diesem Einsatz", "88 KB", 0)}
      ${f(1, 0, "shield", `Prüfsummenliste ${fx("manifest-sha256.txt")}`, "Prüfsumme jeder Datei, prüfbar auch ohne Feldspur", "2 KB", 0)}
      ${f(0, 0, "box", `Metadaten für Archive ${fx("RO-Crate")}`, "für Archive und Repositorien, die Datensätze maschinell einlesen", "9 KB", 0)}
      ${f(0, 0, "folder", "Originale und Projektdatei", "Kopien aller Originaldateien, unverändert, also mit allen Gesichtern und Stimmen", "38,2 GB", 0)}
      ${f(0, 0, "file", `Schnittliste ${fx(".fcpxml")}`, "dieselbe Montage zum Weiterschneiden in DaVinci Resolve", "30 KB", 0)}
    </div>
    <div class="stat">
      ${o.err
        ? `<div class="sheet" style="padding:16px 18px;border-color:var(--bad)"><div class="h3">Die Ausgabe ist nicht fertig geworden.</div><div style="margin-top:6px">Im Ausgabeordner fehlen 1,2 GB Platz für das Montagevideo.</div><div class="muted small" style="margin-top:8px">3 von 8 Dateien liegen schon im Ordner und bleiben dort. Am Projekt hat sich nichts geändert.</div><div style="display:flex;flex-direction:column;gap:8px;margin-top:16px"><span class="btn pri" style="justify-content:center;height:38px">In anderen Ordner ausgeben…</span><span class="btn" style="justify-content:center" title="Wenn du im Ausgabeordner inzwischen Platz geschaffen hast">Platz geschaffen, erneut versuchen</span><span class="btn" style="justify-content:center"><span title="Die Vorgabe für die anderen Einsätze bleibt bei 720p.">Dieses Mal in 540p ausgeben</span></span></div></div>`
        : run
        ? `<div class="sheet" style="padding:16px 18px"><div class="h3">Ausgabe läuft</div><div class="muted small" style="margin-top:2px">noch etwa 12 Minuten · der Rechner bleibt wach</div><div class="prog" style="margin:14px 0 6px"><i style="width:38%"></i></div><div class="small muted">3 von 8 Dateien liegen im Ordner</div><div style="margin-top:14px;display:flex;gap:10px;align-items:center"><span class="btn">Abbrechen</span><span class="muted small">Fertige Dateien bleiben im Ordner.</span></div><div class="muted small" style="margin-top:14px">Du kannst weiterarbeiten. Ausgegeben wird der Stand vom Start der Ausgabe.</div></div>`
        : done
        ? `<div class="sheet fresh" style="padding:16px 18px">
        <div style="display:flex;gap:8px;align-items:center"><span class="h3">Der Ordner steht.</span><span class="chip g">aktuell</span></div>
        <div class="muted small" style="margin-top:2px">30.11.2026, 14:32 · 8 Dateien · 2,1 GB · Dauer 19 Min.</div>
        <div class="h4" style="margin-top:14px">Montage-ID</div>
        <div class="id">FS-53SQ-NM6H-MSXX <span class="btn ghost sm" title="Montage-ID kopieren">${ic("copy")}</span></div>
        <div class="h4">So zitierst du eine Stelle <span style="text-transform:none;letter-spacing:0;font-weight:400">· hier die zuletzt angesehene</span></div>
        <div class="cite">Beispiel, A. (2026): Wochenmarkt, zweiter Besuch. Einsatztranskript, FS-53SQ-NM6H-MSXX, 10:41:03.</div>
        <div style="display:flex;gap:8px;margin-top:8px"><span class="btn sm">${ic("copy")}Kopieren</span><span class="link small" style="align-self:center">Handbuch: Aus der Ausgabe zitieren</span></div>
        <div class="muted small" style="margin-top:12px;border-top:1px solid var(--line);padding-top:10px">Das Einsatztranskript importierst du in MAXQDA als Dokument, die Zeitmarken kommen mit. Das Montagevideo ordnest du dem Dokument dort zu. <span class="link">So geht der Import</span></div>
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:16px"><span class="btn pri" style="justify-content:center;height:38px">${ic("folder")}Ordner zeigen</span><span class="btn" style="justify-content:center">${ic("eye")}Im Viewer ansehen</span></div>
        <div class="muted small" style="margin-top:10px">Der Ordner erklärt sich selbst. Du kannst ihn so weitergeben.</div>
      </div>
      <div style="display:flex;gap:14px;flex-wrap:wrap;margin-top:12px;padding:0 19px" class="small"><span class="link">${ic("shield")} Prüfsummen der Ausgabe prüfen…</span><span class="link">In anderen Ordner ausgeben…</span></div>`
        : o.first
        ? `<div class="sheet" style="padding:16px 18px">
        <div class="h3">Noch nicht ausgegeben.</div>
        <div style="margin-top:6px;color:var(--ink-2)">Links steht, was in den Ordner kommt. Was ein Häkchen hat, wird geschrieben, alles andere lässt du weg.</div>
        <div class="h4" style="margin-top:14px">Montage-ID dieses Stands</div>
        <div class="id">FS-53SQ-NM6H-MSXX</div>
        <div class="muted small">Sie gehört zu genau diesem Stand von Zeitachse und Transkript. Mit ihr zitierst du später.</div>
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:16px"><span class="btn pri" style="justify-content:center;height:38px">Ausgeben</span></div>
        <div class="muted small" style="margin-top:10px">Dauert etwa 20 Minuten, vor allem wegen des Montagevideos. Du kannst währenddessen weiterarbeiten.</div>
      </div>`
        : `<div class="sheet" style="padding:16px 18px">
        <div style="display:flex;gap:8px;align-items:center"><span class="h3">Letzte Ausgabe</span><span class="chip w">veraltet</span></div>
        <div class="muted small" style="margin-top:2px">16.09.2026, 18:20</div>
        <div class="h4" style="margin-top:14px">Seitdem geändert</div>
        <div class="small">Transkript von V-02 (12 Zeilen neu)<br>Uhr von Kamera Stativ (2:47 vor statt 2:45)</div>
        <div class="h4">Montage-ID dieses Stands</div>
        <div class="id">FS-53SQ-<span style="color:var(--accent)">NM6H-MSXX</span></div>
        <div class="muted small">Bisher FS-53SQ-KK2P-9RTA. Eine Uhr wurde korrigiert, Aufnahmen liegen jetzt anders. Deshalb werden alle 8 Dateien neu geschrieben, auch das Montagevideo. Hätte sich nur Text geändert, bliebe das Montagevideo liegen.</div>
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:16px"><span class="btn pri" style="justify-content:center;height:38px">Erneut ausgeben</span><span class="btn" style="justify-content:center">In anderen Ordner ausgeben…</span></div>
        <div class="muted small" style="margin-top:10px">7 Punkte auf der Zeitachse sind noch offen. Das Einsatztranskript zeigt sie so, wie sie gerade liegen. <span class="link">Offene Punkte zeigen</span></div>
      </div>
      <div style="display:flex;gap:14px;flex-wrap:wrap;margin-top:12px;padding:0 19px" class="small"><span class="link">${ic("eye")} Im Viewer ansehen</span><span class="link">${ic("folder")} Ordner zeigen</span><span class="link">${ic("shield")} Prüfsummen prüfen…</span></div>`}
    </div></div>
  </div></div>`, run ? ["Ausgabe läuft", "14.09. Wochenmarkt · Montagevideo", 38] : null);
}

// ---------- Übersicht ----------
function uebersicht() {
  const cp = (h, m) => (((h - 9) * 60 + m) / 660) * 100; // 09:00–20:00
  const r = (i, st, bars, dots) => `<div class="r">${cb(1)}<div><b>${sessions[i][1]}</b><br><span class="muted small">${sessions[i][0]}2026 · ${["Marktplatz", "Vereinsheim", "Marktplatz", "Alter Hafen"][i]}</span></div>
    <div class="lane" style="overflow:hidden">${bars.map((b) => `<b style="left:${cp(...b[1])}%;width:${cp(...b[2]) - cp(...b[1])}%;top:${b[0] === "audio" ? 10 : 19}px;background:var(--k-${b[0]})"></b>`).join("")}${dots.map((d) => `<i style="position:absolute;top:28px;width:6px;height:6px;transform:rotate(45deg);background:var(--k-photo);left:${cp(...d)}%"></i>`).join("")}</div>
    <div class="small">${st}</div></div>`;
  return shell("uebersicht", `<header class="head" style="padding-bottom:12px"><div class="t"><h1>Stadtteilmärkte</h1><span class="date">4 Einsätze · 07.09.2026 bis 19.09.2026</span><div class="acts"><span class="btn sm">${ic("search")}In allen Einsätzen suchen <span class="kbd">Strg K</span></span><span class="btn ghost sm" title="Rückgängig: Einsatz „Sommerfest“ umbenannt (Strg Z)">${ic("undo")}</span><span class="btn ghost sm" style="opacity:.4" title="Wiederholen">${ic("redo")}</span><span class="btn pri">Alle Einsätze ausgeben…</span><span class="btn ghost sm" title="Hilfe: Handbuch, alle Tasten (F1)">${ic("help")}</span></div></div></header>
  <div class="room"><div class="col ucol" style="flex:1;padding:16px 24px;gap:14px;overflow-y:auto">
    <div class="sheet cal" style="padding:14px 18px 8px"><div style="display:flex;align-items:center;gap:10px;margin-bottom:8px"><span class="h3">Feldkalender</span><span class="muted small">Ein Klick in eine Spur öffnet den Einsatz an dieser Uhrzeit.</span><span class="day" style="height:auto;background:none;border:0"><span class="leg" style="margin:0;padding:0"><span><i style="background:var(--k-audio)"></i>Ton</span><span><i style="background:var(--k-video)"></i>Video</span><span><i style="background:var(--k-photo);width:5px;height:5px;transform:rotate(45deg)"></i>Foto</span></span></span><span style="margin-left:auto;display:flex;gap:10px;align-items:center">${sw(0, "Nach Ort gruppieren")}<span class="btn sm">Als Grafik speichern…</span></span></div>
      <div class="r" style="border:0;padding:0;font-size:12px;color:var(--muted)"><span></span><span></span><div style="position:relative;height:15px">${[10, 12, 14, 16, 18].map((h) => `<span style="position:absolute;left:${cp(h, 0)}%">${h}:00</span>`).join("")}</div><span></span></div>
      ${r(0, `8 Quellen · 96 Zeilen<br><span class="chip g">Ausgabe aktuell</span>`, [["audio", [10, 0], [10, 50]], ["audio", [11, 20], [12, 10]], ["video", [10, 20], [10, 30]]], [[10, 10], [10, 45], [11, 55]])}
      ${r(1, `3 Quellen · 41 Zeilen<br><span class="chip w">2 offen</span> <span class="chip">noch nicht ausgegeben</span>`, [["audio", [18, 0], [19, 10]]], [[18, 5], [19, 20]])}
      ${r(2, `23 Quellen · 412 Zeilen<br><span class="chip w">10 offen</span> <span class="chip w">Ausgabe veraltet</span>`, [["audio", [10, 2], [12, 31]], ["audio", [13, 5], [13, 40]], ["video", [10, 8], [10, 21]], ["video", [10, 33], [10, 52]], ["video", [11, 44], [12, 10]], ["video", [13, 12], [13, 30]]], [[9, 57], [10, 41], [11, 50], [13, 20]])}
      ${r(3, `noch kein Material<br><span class="link">Material einsammeln</span>`, [], [])}
      <div class="link small" style="padding:8px 0 4px 34px">${ic("plus")} Neuer Einsatz</div>
    </div>
    <div class="sheet" style="padding:14px 18px;flex:1;min-height:0;overflow:hidden"><div style="display:flex;align-items:center;gap:10px"><span class="h3">Kennwerte für den Methodenteil</span><span class="muted small">zu den 4 angehakten Einsätzen</span><span style="margin-left:auto;display:flex;gap:8px"><span class="btn sm">Als Markdown kopieren</span><span class="btn sm">${ic("copy")}Als Tabelle für Word kopieren</span></span></div>
      <div style="display:grid;grid-template-columns:1fr;gap:14px;margin-top:8px;max-width:1000px">
        <table><tr><th>Eingang</th><th>Anzahl</th><th>Dauer</th><th>Zeitbeleg</th></tr><tr><td>Video</td><td>6</td><td>1:26:00</td><td>Metadaten; Uhr korrigiert</td></tr><tr><td>Ton</td><td>5</td><td>5:54:00</td><td>Metadaten</td></tr><tr><td>Fotos</td><td>19</td><td>–</td><td>Metadaten</td></tr><tr><td>Tagebuch</td><td>4 Dateien, 12 Einträge</td><td>–</td><td>notierte Uhrzeit</td></tr></table>
        <table><tr><th>Einsatz</th><th>Ausgabe</th><th>Datei</th><th>Umfang</th><th>Montage-ID</th></tr><tr><td>07.09. Wochenmarkt Südstadt</td><td>Einsatztranskript</td><td class="muted">…_Einsatztranskript.docx</td><td>96 Zeilen</td><td>FS-RBAV-DDHU-CP6G</td></tr><tr><td></td><td>Montagevideo</td><td class="muted">…_Montage.mp4</td><td>1:18:00, Echtzeit</td><td></td></tr><tr><td>14.09. Wochenmarkt, zweiter Besuch</td><td>Einsatztranskript</td><td class="muted">…_Einsatztranskript.docx</td><td>412 Zeilen</td><td>FS-53SQ-KK2P-9RTA <span class="chip w">veraltet</span></td></tr><tr><td></td><td>Montagevideo</td><td class="muted">…_Montage.mp4</td><td>3:45:00, Echtzeit</td><td></td></tr></table>
      </div>
      <div class="muted small" style="margin-top:10px">Feldspur zählt und misst den jetzigen Stand im Projekt, es bewertet nicht. <span class="link">Mustertext im Handbuch</span> · <span class="link">Feldspur zitieren</span></div>
    </div>
  </div></div>`);
}

// ---------- Projekt ----------
function start() {
  return `<div class="app" style="grid-template-columns:1fr"><div class="main" style="display:grid;place-items:center">
  <div style="width:720px"><div style="display:flex;gap:12px;align-items:center"><img src="../../../packaging/icon.svg" width="44" height="44" alt=""><span class="serif" style="font-size:30px;font-weight:600">Feldspur</span></div>
  <div style="font-size:16px;margin-top:10px;max-width:56ch;color:var(--ink-2)">Legt Video, Ton, Fotos und Feldtagebuch eines Einsatzes auf eine gemeinsame Zeitachse.</div>
  <div style="display:flex;gap:8px;margin-top:20px"><span class="btn pri" style="height:38px">Neues Projekt…</span><span class="btn" style="height:38px">Projekt öffnen… <span class="kbd">Strg O</span></span><span class="btn ghost" style="height:38px">Beispielprojekt öffnen</span></div>
  <div class="muted small" style="margin-top:8px">Das Beispiel ist ein erfundener Einsatz auf einem Wochenmarkt mit vier Geräten. Es öffnet sich als Kopie, du kannst darin alles ausprobieren.</div>
  <div class="sheet" style="margin-top:28px"><div class="fgrp">Zuletzt geöffnet</div>
  ${[["Stadtteilmärkte", "~/Forschung/Stadtteilmärkte", "heute, 14:02", "zuletzt: 14.09. Wochenmarkt, zweiter Besuch · Transkription von V-02"], ["Otter-Test", "~/Forschung/Test", "28.11.2026", "zuletzt: 02.11. Probelauf · Zeitachse, Uhren"], ["Seminar Feldmethoden", "/Volumes/Archiv/Lehre/WS26", "12.11.2026", "zuletzt: Übersicht"]].map((r) => `<div class="frow" style="grid-template-columns:24px 1fr 130px"><span class="muted">${ic("file")}</span><div><span class="fn">${r[0]}</span> <span class="why">${r[1]}</span><div class="muted small">${r[3]}</div></div><span class="sz">${r[2]}</span></div>`).join("")}</div>
  <div class="muted small" style="margin-top:14px">Lässt sich ein Projekt nicht öffnen? <span class="link">Sicherung als Kopie öffnen…</span> · <span class="link">Handbuch</span></div></div></div></div>`;
}
// ---------- Runde 2 (Zuris Feedback vom 30.11.2026) ----------
Object.assign(P, {
  grip: '<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/>',
  flag: '<path d="M6 21V4M6 5h11l-2 4 2 4H6"/>',
  rot: '<path d="M20 12a8 8 0 1 1-3-6.2L20 8"/><path d="M20 4v4h-4"/>',
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  vol: '<path d="M4 10v4h4l5 4V6l-5 4z"/><path d="M16 9a4 4 0 0 1 0 6"/>',
});
const seg = (items, on, cls = "sm") => `<span class="seg ${cls}">${items.map((t, i) => `<span class="${i === on ? "on" : ""}">${t}</span>`).join("")}</span>`;
// Ankermarke in einer Spur; link = Höhe der Verbindung nach oben zur Gegenstelle
const ank = (left, o = {}) => `<span class="ank ${o.cls || ""}" style="left:${left}%" title="${o.t || "Anker"}">${ic("anchor")}${o.link ? `<i class="l${o.link > 40 ? 2 : 1}"></i>` : ""}</span>`;
const achip = (t) => `<span class="chip ach">${ic("anchor")}${t}</span>`;

// ---------- Zeitachse: Uhren und Anker ----------
function uhren(o) {
  const r = (on, k, name, off, beleg, act) => `<tr ${on ? 'class="on"' : ""}><td><span class="cell">${ki(k)}<b>${name}</b></span></td><td><span class="cell">${off}</span></td><td class="muted"><span class="cell" style="white-space:normal">${beleg}</span></td><td><span class="cell" style="justify-content:flex-end">${act}</span></td></tr>`;
  const more = (t) => `<span class="btn ghost sm" title="${t}">${ic("more")}</span>`;
  const mDone = more("Mit A-01 anhören · Fein abgleichen · Anker ansehen oder löschen · Abweichung von Hand ändern · Als Referenzuhr nehmen");
  const mOpen = more("Abweichung von Hand eintragen · Vorschlag verwerfen · Als Referenzuhr nehmen");
  const off = (v, d) => `<span>geht <b class="num" style="color:var(--ink)">${v}</b> ${d}</span>`;
  const no = `<span class="muted">–</span>`;
  const fotosDone = o.fin || o.anchored;
  return `<table class="uhr ${o.insp ? "narrow" : ""}">
    <tr><th>Gerät</th><th>Abweichung</th><th>Abgleich</th><th></th></tr>
    <tr><td><span class="cell">${ki("a")}<b>Audiorekorder ZOOM</b></span></td><td>${no}</td><td class="muted"><span class="cell"><span class="chip g" title="Alle anderen Uhren werden an ihr gemessen. Ändern über das Menü eines anderen Geräts.">Referenzuhr</span>${o.insp ? "" : "<span>Alle anderen Uhren werden an ihr gemessen.</span>"}</span></td><td></td></tr>
    ${r(0, "v", "Kamera Stativ", off("2:47", "vor"), achip(o.insp ? "10:36:10" : "A-01 = V-02 bei 10:36:10"), mDone)}
    ${o.took || o.fin ? r(!o.fin, "v", "Handy Testperson A", off("0:12", "vor"), `${achip(o.insp ? "10:26:40" : "A-01 = V-03 bei 10:26:40")}${o.fin ? "" : "<span>eben übernommen</span>"}`, mDone) : o.none ? r(1, "v", "Handy Testperson A", no, `<span class="chip">kein Vorschlag</span><span><span style="color:var(--ink)">Kein gemeinsamer Ton mit A-01.</span> Die Aufnahme liegt vorerst nach der Uhr des Geräts.</span>`, `<span class="btn sm pri">${ic("anchor")}Anker setzen</span>${mOpen}`) : r(!o.insp && !o.anchored && !o.edit, "v", "Handy Testperson A", no, `<span class="chip w">Vorschlag: 0:12 vor</span>${o.insp ? "" : o.weak ? "<span>Tonspur passt nur schwach. Hör erst hinein.</span>" : "<span>Tonspur passt deutlich</span>"}`, `${o.weak ? `<span class="btn sm pri" title="Mit A-01 zusammen anhören">${ic("ear")}Anhören</span><span class="btn sm">Übernehmen</span>` : `<span class="btn sm pri">Übernehmen</span>${o.insp ? "" : `<span class="btn sm" title="Mit A-01 zusammen anhören">${ic("ear")}Anhören</span>`}`}${mOpen}`)}
    ${fotosDone ? r(o.anchored, "p", "Fotos Marktstand", off("1:03", "nach"), `${achip(o.insp ? "10:20:47" : "V-01 = F-009 bei 10:20:47")}<span>${o.anchored ? "eben gesetzt" : "von Hand"}</span>`, mDone) : o.edit ? r(1, "p", "Fotos Marktstand", `<span class="inp num" title="Minuten:Sekunden, auch 1:02:03 oder 1 T 0:00" style="width:70px;font-weight:600">1:03</span>${seg(["geht vor", "geht nach"], 1, "sm eq")}`, `<span>Die 9 Fotos rücken dann 1:03 Min. später. Ohne Anker gilt die Zahl als deine Angabe.</span>`, `<span class="btn sm pri">Festhalten <span class="kbd">Enter</span></span><span class="btn sm">Abbrechen</span>`) : r(0, "p", "Fotos Marktstand", no, `<span class="chip w">nicht abgeglichen</span>${o.insp ? "" : "<span>Kein Ton, also kein Vorschlag</span>"}`, `<span class="btn sm">${ic("anchor")}Anker setzen</span>${o.insp ? "" : `<span class="btn sm" title="Die Uhr dieses Geräts ging richtig. Seine 9 Fotos gelten dann als sicher.">Uhr stimmt</span>`}${mOpen}`)}
  </table>`;
}
function ankerFlow() {
  const pane = (n, t, body) => `<div class="apane"><div class="ah"><b class="num">${n}</b><b>${t}</b></div>${body}</div>`;
  const strip = `<div class="fstrip">${[0, 1, 0, 1, 0, 1].map((v, i) => `<span class="${i === 0 ? "on" : ""}">${scene(v)}</span>`).join("")}<span class="more2">+3</span></div>`;
  const scrub = `<div class="scrub"><span class="btn sm" title="Abspielen">${ic("play")}</span><span class="track"><i style="left:0;width:100%"></i><b style="left:71%"></b></span><span class="btn sm" title="Ein Bild zurück">‹</span><span class="btn sm" title="Ein Bild vor">›</span></div>`;
  return `<div class="aflow">
    ${pane(1, "Eine Stelle in Fotos Marktstand", `<div class="arow"><div><div class="frame">${scene(0)}<span class="tag">F-009 · IMG_0229.jpg</span></div>${strip}</div><div class="ameta"><span class="muted small">Das Foto sagt</span><b class="big">10:19:44</b><span class="muted small">Wähl ein Foto, dessen Moment du in einer Aufnahme wiederfindest.</span></div></div>`)}
    <div class="aeq" title="ist derselbe Moment wie">=</div>
    ${pane(2, "Derselbe Moment mit bekannter Uhrzeit", `<div class="ctl" style="margin-bottom:8px">${seg(["In einer Aufnahme", "Uhrzeit ist zu sehen oder zu hören"], 0)}<span class="btn sm" title="Nur Aufnahmen, deren Uhr schon abgeglichen ist">Aufnahme: V-01 ${ic("chev")}</span></div><div class="arow"><div><div class="frame">${scene(1)}<span class="tag">V-01 · Kamera Stativ</span></div>${scrub}</div><div class="ameta"><span class="muted small">Der Moment war um</span><b class="big">10:20:47</b><span class="muted small">Zieh den Regler oder spiel ab, bis das Bild passt.</span></div></div>`)}
    <div class="ares"><div class="serif">Fotos Marktstand geht 1:03 nach.</div>
      <div class="muted small">9 Fotos rücken 1:03 Min. später.</div>
      <div class="fld" style="flex-wrap:wrap;gap:4px 10px"><label style="width:100%">Wie genau triffst du den Moment?</label>${seg(["auf 1 s", "auf 5 s", "auf 30 s"], 0)}</div>
      <div class="fld"><label>Notiz</label><div class="inp" style="flex:1">Kiste auf dem Tisch</div></div>
      <div class="acts2"><span class="btn pri">${ic("anchor")}Anker setzen</span><span class="btn">Abbrechen</span></div>
    </div>
  </div>`;
}
function feinFlow() {
  const w = (k, sp, sh) => `<svg viewBox="0 0 600 60" preserveAspectRatio="none" style="color:var(--k-${k})"><path fill="currentColor" opacity=".7" d="M0 30${Array.from({ length: 150 }, (_, i) => { const x = i * 4, d = Math.abs(x - sp - sh); const a = d < 6 ? 26 : d < 22 ? 12 - d / 3 : 2 + ((i * 37) % 7); return `L${x} ${30 - a}`; }).join("")}L600 30${Array.from({ length: 150 }, (_, i) => { const x = 600 - i * 4, d = Math.abs(x - sp - sh); const a = d < 6 ? 26 : d < 22 ? 12 - d / 3 : 2 + (((150 - i) * 37) % 7); return `L${x} ${30 + a}`; }).join("")}Z"/></svg>`;
  return `<div class="fein"><div class="fwaves">
      <div class="fw"><span class="cell"><b class="code ca">A-01</b><span class="muted small">Audiorekorder ZOOM · bleibt stehen</span></span>${w("audio", 300, 0)}</div>
      <div class="fw drag"><span class="cell"><b class="code cv">V-02</b><span class="muted small">Kamera Stativ · ziehen</span>${ic("grip", "color:var(--muted)")}</span>${w("video", 300, 0)}<i class="was" title="Lage vor dem Feinabgleich"></i></div>
      <i class="fline"></i>
      <div class="ctl" style="margin-top:8px"><span class="muted small">Ausschnitt</span>${seg(["1 s", "5 s", "30 s"], 0)}<span class="btn sm" title="Schiebt die untere Welle auf den nächsten passenden Ausschlag">Automatisch ausrichten</span><span class="btn sm">${ic("ear")}Anhören: A-01 linkes Ohr, V-02 rechtes</span><span class="sp" style="flex:1"></span><span class="muted small">Liegen sie richtig, verschmelzen beide zu einem Klang.</span></div>
    </div>
    <div class="ares"><div class="serif">Die Wellen decken sich.</div>
      <div class="muted small">Der Anker bei 10:36:10 sitzt jetzt auf zwei Hundertstelsekunden genau. Vorher lagen die Wellen 0,3 s auseinander.</div>
      <div class="fld"><label>Abweichung</label><b>geht 2:47,3 vor</b><span class="muted small">bisher 2:47,0</span></div>
      <div class="acts2"><span class="btn pri">Übernehmen</span><span class="btn">Abbrechen</span></div>
    </div></div>`;
}
function zeitachse(o = {}) {
  const tab = o.tab || "uhren";
  if (tab === "tagebuch") return tagebuch1(o);
  const wt = tab === "datei" ? "uhren" : tab;
  const fin = o.fin, took = o.took, anc = o.anchored, setting = tab === "anker", fein = tab === "fein";
  const cnt = fin ? [0, 0, 0] : took || anc ? [1, 3, 2] : [2, 3, 2];
  const ph = tab === "lauf" ? 28 : 36;
  const row = (k, name, clock, lane, on) => `<div class="row ${on ? "on" : ""}"><div class="hd">${ki(k)}<div style="min-width:0"><div class="nm">${name}</div><div class="ck">${clock}</div></div></div><div class="ln">${lane}</div></div>`;
  const wtab = (id, label, n) => `<span class="${wt === id ? "on" : ""}" title="${{ uhren: "Zuerst: 2 Uhren noch nicht abgeglichen (Taste 1)", tagebuch: "Dann: 3 Scanseiten noch nicht eingeordnet (Taste 2)", pruefen: "Zuletzt: 2 Punkte, die nur du entscheiden kannst (Taste 3)" }[id] || ""}">${label}${n ? ` <b class="cnt">${n}</b>` : ""}</span>`;
  const fotosDone = fin || anc;
  return shell(2, `${head("zeitachse", fin ? { n: 3, next: 1 } : took || anc ? { n: 9 } : o)}${day({ win: 1, ph: [10, ph] })}
  <div class="room"><div class="col" style="flex:1">
    <div class="bar">
      <span class="btn sm">${ic(tab === "lauf" ? "pause" : "play")}${tab === "lauf" ? "Anhalten" : "Abspielen"} <span class="kbd">Leertaste</span></span><b class="now tfld" title="Uhrzeit tippen, zum Beispiel 1432, dann Enter">10:${ph}:04</b>
      <span title="Episoden sind die Abschnitte, in denen etwas läuft. Die Zwischenzeiten kann das Montagevideo überspringen.">${sw(1, "Episoden zeigen")}</span>
      <span class="sp"></span>
      <span class="btn ghost sm">${ic("help")}Zeichenerklärung</span>
      <span class="rng muted small">${ic("zoom")}<i></i></span>
    </div>
    <div class="tl sheet ${fein ? "mini" : ""}">
      <div class="row ruler" style="min-height:24px"><div class="hd" style="padding:3px 12px;font-size:12px;color:var(--muted)">Gerät und Uhr</div><div class="ln">${[0, 10, 20, 30, 40, 50].map((m) => `<span style="left:${tp(m)}%">10:${String(m).padStart(2, "0")}</span>`).join("")}</div></div>
      <div class="row" style="min-height:36px"><div class="hd" style="align-items:center"><span class="ki o" style="margin:0"><b>E</b></span><div class="nm" title="Episode: ein Abschnitt, in dem aufgenommen wurde. Feldspur bildet sie aus den Tonspuren. Die Zwischenzeiten kann das Montagevideo überspringen.">Episoden</div><span class="btn ghost sm" style="margin-left:auto" title="Weitere Aktionen: Mini-Episode, zurücksetzen. Grenzen ziehst du an den Griffen.">${ic("more")}</span></div><div class="ln"><span class="sil" style="left:${tp(0)}%;width:${tp(2)}%;top:7px;height:22px" title="Zwischenzeit, hier lief keine Aufnahme"></span><span class="epi" style="left:${tp(2)}%;width:${tp(56)}%;top:7px">E1 · 10:02 – 10:58<b class="egrip l" title="Ziehen verschiebt die Grenze"></b><b class="egrip r" title="Ziehen verschiebt die Grenze"></b></span><span class="sil" style="left:${tp(58)}%;width:${tp(2)}%;top:7px;height:22px"></span><i class="loud" style="left:${tp(23)}%;top:7px" title="laute Stelle"></i><i class="loud" style="left:${tp(48.5)}%;top:7px"></i><i class="ph2" style="left:${tp(ph)}%;top:-25px"></i></div></div>
      ${row("a", "Audiorekorder ZOOM", `<span class="chip g">Referenzuhr</span>`, `<span class="clip a" style="left:${tp(2)}%;width:${tp(58)}%">A-01 ${wf}</span>`)}
      ${row("v", "Kamera Stativ", `geht 2:47 vor <span class="cell" style="gap:3px">${ic("anchor", "width:12px;height:12px")}1 Anker</span>`, `<span class="clip v" style="left:${tp(8)}%;width:${tp(13)}%">V-01 ${wf}</span><span class="clip v ${tab === "datei" ? "sel" : ""}" style="left:${tp(33)}%;width:${tp(19)}%">V-02 ${wf}</span>${ank(tp(35.9), { link: 36, t: "Anker: derselbe Moment in A-01 und V-02, um 10:36:10" })}${ank(tp(35.9), { cls: "up" })}${fotosDone ? ank(tp(20.78), { cls: "up2" }) : ""}${setting ? ank(tp(20.78), { cls: "new", t: "Stelle 2" }) : ""}`)}
      ${row("v", "Handy Testperson A", took || fin ? `geht 0:12 vor <span class="cell" style="gap:3px">${ic("anchor", "width:12px;height:12px")}1 Anker</span>` : `<span class="chip w">Vorschlag: 0:12 vor</span>`, `${took ? `<span class="clip ghost" style="left:${tp(24.2)}%;width:${tp(7.47)}%"></span>` : ""}<span class="clip v ${fin ? "" : "chk"} ${tab === "pruefen" ? "sel" : ""}" style="left:${tp(24)}%;width:${tp(7.47)}%">V-03 ${wf}</span>${fin ? "" : `<span class="neq" style="left:calc(${tp(24)}% - 6px)">≠</span>`}<span class="dia" style="left:${tp(14)}%"></span><span class="dia" style="left:${tp(41)}%"></span>${took || fin ? ank(tp(26.7), { link: 90, t: "Anker: derselbe Moment in A-01 und V-03, um 10:26:40" }) + ank(tp(26.7), { cls: "up3" }) : ""}`, tab === "uhren" && !fin && !anc)}
      ${row("p", "Fotos Marktstand", fotosDone ? `geht 1:03 nach <span class="cell" style="gap:3px">${ic("anchor", "width:12px;height:12px")}1 Anker</span>` : `<span class="chip w">Uhr nicht abgeglichen</span>`, `${fotosDone ? "" : `<span class="dia chk" style="left:${tp(19.73)}%"></span>`}<span class="dia ${fotosDone ? "" : "chk"}" style="left:${tp(fotosDone ? 48 : 47)}%"></span>${fotosDone ? ank(tp(20.78), { link: 90, t: "Anker: derselbe Moment in V-01 und F-009, um 10:20:47" }) : ""}${setting ? `${ank(tp(19.73), { cls: "new", t: "Stelle 1" })}<span class="dia ghostd" style="left:${tp(20.78)}%"></span><span class="dia ghostd" style="left:${tp(48)}%"></span><span class="shift" style="left:calc(${tp(20.78)}% + 12px)">rückt 1:03 Min. später</span>` : ""}`, setting || anc)}
      ${row("d", "Tagebuch", fin ? `6 Scanseiten · 9 Einträge` : `4 Einträge <span class="chip w" title="3 Scanseiten sind noch nicht eingeordnet">3 Scanseiten offen</span>`, `<span class="clip d" style="left:${tp(3)}%;width:${tp(11)}%">T-01 · 1</span><span class="clip d" style="left:${tp(15)}%;width:${tp(8)}%">T-02 · 1</span><span class="clip d" style="left:${tp(41)}%;width:${tp(15)}%">T-02 · 2</span>`)}
      ${o.future ? `<div class="row" style="min-height:34px"><div class="hd" style="align-items:center"><span class="fut">Ortsspur · später</span></div><div class="ln" style="background-image:none"><svg viewBox="0 0 600 30" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%"><path d="M10 20 C80 4 140 26 220 14 S380 24 460 9 590 18 590 18" fill="none" stroke="var(--line-2)" stroke-width="2" stroke-dasharray="5 5"/></svg></div></div>` : ""}
    </div>
    <div class="work sheet">
      <div class="wh">${fein ? `<span class="btn ghost sm">${ic("back")}Uhren</span><b class="serif" style="font-size:16px">Feinabgleich: Kamera Stativ an Audiorekorder ZOOM</b><span class="muted small">Zieh die untere Welle, bis beide Wellen übereinanderliegen.</span><span class="sp" style="flex:1"></span>` : setting ? `<span class="btn ghost sm">${ic("back")}Uhren</span><b class="serif" style="font-size:16px;white-space:nowrap">Anker für Fotos Marktstand</b><span class="muted small" title="Die Stellen kannst du auch oben in den Spuren anklicken.">Zeig denselben Moment in zwei Quellen. Daraus berechnet Feldspur, wie weit die Uhr abweicht.</span><span class="sp" style="flex:1"></span>` : `<span class="seg">${wtab("uhren", "Uhren", cnt[0])}${wtab("tagebuch", "Tagebuch", cnt[1])}${wtab("pruefen", "Zu entscheiden", cnt[2])}</span>
        ${fin ? `<span style="white-space:nowrap"><b class="serif" style="font-size:16px">Die Zeitachse steht.</b> <span class="muted small">3 Uhren abgeglichen, 6 Scanseiten eingeordnet, 5 Punkte entschieden.</span></span>` : wt === "uhren" ? `<span class="sp" style="flex:1"></span><span class="btn sm" title="Feldspur vergleicht die Tonspuren und schlägt vor, wie weit jede Uhr abweicht">${ic("ear")}<span class="lng">Vorschläge aus den Tonspuren suchen</span><span class="sht">Vorschläge suchen</span></span>` : wt === "pruefen" ? `<span class="sp" style="flex:1"></span><span class="btn sm">Nächster Punkt <span class="kbd">N</span></span>` : `<b>Zur Kontrolle anhören</b><span class="muted small">2 Aufnahmen an der roten Linie</span>`}`}
        <span class="link small how">Wie funktioniert das?</span>${setting || fein ? "" : `<span class="btn ghost sm" title="Arbeitsbereich einklappen">${ic("chev")}</span>`}</div>
      ${fin || wt === "lauf" || setting || fein ? "" : `<div class="lead2">${wt === "uhren" ? "<b>Zuerst die Uhren.</b> Jedes Gerät braucht einen Anker oder „Uhr stimmt“. Wo es Ton gibt, schlägt Feldspur den Anker vor." : "<b>Zuletzt, was nur du entscheiden kannst.</b> Widersprüche zwischen Zeitbelegen und Dateien ohne Uhrzeit."}</div>`}
      <div class="wb">${fein ? feinFlow() : setting ? ankerFlow() : fin ? uhren({ fin: 1 }) : wt === "uhren" ? uhren(tab === "datei" ? { ...o, insp: 1 } : o) : wt === "pruefen" ? pruefen() : lauf()}</div>
    </div>
  </div>
  ${tab === "pruefen" ? inspWiderspruch() : tab === "datei" ? inspDatei() : ""}</div>
  ${o.open ? offen() : ""}${took ? `<div class="toast">${ic("check")}<span><b>Handy Testperson A geht 0:12 vor.</b> 1 Video und 5 Fotos liegen jetzt 0:12 Min. früher.</span><a>Rückgängig</a></div>` : ""}${anc ? `<div class="toast">${ic("anchor")}<span><b>Fotos Marktstand geht 1:03 nach.</b> 9 Fotos liegen jetzt 1:03 Min. später.</span><a>Rückgängig</a></div>` : ""}`);
}

// ---------- Tagebuch: Papier ----------
const hand = (x, y, w) => `<path d="M${x} ${y} q6 -7 12 0 ${Array.from({ length: Math.floor(w / 12) }, () => "t12 0").join(" ")}" fill="none" stroke="#3b3a55" stroke-width="1.3" stroke-linecap="round" opacity=".8"/>`;
// Doppelseite 700 × 486: links S. 2 (Eintrag 1, Lageplan), rechts S. 3 (Eintrag 2, läuft weiter)
const paperInner = `<defs><linearGradient id="gut" x1="0" x2="1"><stop offset="0" stop-color="#5a4a3c" stop-opacity="0"/><stop offset=".5" stop-color="#5a4a3c" stop-opacity=".22"/><stop offset="1" stop-color="#5a4a3c" stop-opacity="0"/></linearGradient></defs>
  <rect width="700" height="486" fill="#f7f0df"/>${Array.from({ length: 19 }, (_, i) => `<path d="M0 ${40 + i * 23}H700" stroke="#c9d3df" stroke-width=".7"/>`).join("")}
  <rect x="332" width="36" height="486" fill="url(#gut)"/>
  <text x="20" y="34" font-family="Source Serif 4" font-style="italic" font-size="13" fill="#3b3a55">14.9. Markt</text>
  <text x="12" y="80" font-family="Source Serif 4" font-style="italic" font-size="12" fill="#8e5524">10:23</text>${[80, 103, 126, 149].map((y, i) => hand(52, y, [230, 250, 240, 150][i])).join("")}
  <g transform="translate(60 196)" fill="none" stroke="#3b3a55" stroke-width="1.3"><rect width="230" height="100" rx="2"/><rect x="14" y="12" width="46" height="22"/><rect x="72" y="12" width="46" height="22"/><rect x="130" y="12" width="46" height="22"/><rect x="14" y="64" width="70" height="22"/><rect x="100" y="64" width="46" height="22"/><path d="M190 50h30M205 40v20"/></g>
  <text x="300" y="476" font-family="Source Serif 4" font-style="italic" font-size="11" fill="#3b3a55">2</text><text x="664" y="476" font-family="Source Serif 4" font-style="italic" font-size="11" fill="#3b3a55">3</text>
  <text x="372" y="80" font-family="Source Serif 4" font-style="italic" font-size="12" fill="#8e5524">10:56</text>${Array.from({ length: 17 }, (_, i) => hand(412, 80 + i * 23, [240, 250, 230, 250, 240, 250, 200, 250, 240, 230, 250, 250, 180, 250, 240, 250, 230][i])).join("")}`;
const pc = (x, y, w, h) => `left:${(x / 7).toFixed(2)}%;top:${(y / 4.86).toFixed(2)}%;width:${(w / 7).toFixed(2)}%;height:${(h / 4.86).toFixed(2)}%`;
function pageDouble(o = {}) {
  return `<div class="page dbl" ${o.style ? `style="${o.style}"` : ""}><svg viewBox="0 0 700 486">${paperInner}</svg>
    <span class="fr ${o.sel === 1 ? "sel" : ""}" style="${pc(46, 60, 280, 104)}"><i>1</i></span>
    <span class="fr k" style="${pc(50, 186, 250, 120)}"><i>K 2</i></span>
    ${o.lens ? `<span class="lens"><svg viewBox="366 62 150 150">${paperInner}</svg></span><span class="lcur"></span>` : ""}<span class="fr ${o.sel === 1 ? "" : "sel"} cont" style="${pc(404, 58, 284, 428)}"><i>2</i><em>${o.handles ? "↪ S. 4?" : "↪ weiter auf S. 4"}</em>${o.handles ? '<b class="hdl" style="left:-5px;top:-5px"></b><b class="hdl" style="right:-5px;top:-5px"></b><b class="hdl" style="left:-5px;top:50%"></b><b class="hdl" style="right:-5px;top:50%"></b>' : ""}</span>
  </div>`;
}
// Ausschnitt eines Eintrags aus dem Scan
const crop = (x, y, w, h, style = "") => `<svg class="crop" viewBox="${x} ${y} ${w} ${h}" style="${style}">${paperInner}</svg>`;

// ---------- Tagebuch, erster Durchgang: Rahmen und Uhrzeiten (auf der Zeitachse) ----------
function tagebuch1(o = {}) {
  const th = (dbl, p, st, on) => `<a class="scan ${on ? "on" : ""} ${st === 0 ? "todo" : ""}"><span class="mini ${dbl ? "d" : ""}"></span><span><b>S. ${p}</b><br><span class="muted">${st === 0 ? "noch offen" : st === "f" ? "Forts., 1 Eintrag" : st + (st === 1 ? " Eintrag" : " Einträge")}</span></span>${st === 0 ? '<i class="o"></i>' : ""}</a>`;
  const ent = (code, meta, cls = "") => `<div class="ent ${cls}"><b class="code cd">${code}</b><span class="muted small">${meta}</span></div>`;
  return shell(2, `${head("zeitachse")}${day({ win: 1, ph: [10, 56] })}
  <div class="room"><div class="col" style="flex:1">
    <div class="tl sheet" style="margin-top:12px">
      <div class="row ruler" style="min-height:24px"><div class="hd" style="padding:3px 12px;font-size:12px;color:var(--muted)">10:00 – 11:00</div><div class="ln">${[0, 10, 20, 30, 40, 50].map((m) => `<span style="left:${tp(m)}%">10:${String(m).padStart(2, "0")}</span>`).join("")}</div></div>
      <div class="row" style="min-height:30px"><div class="hd" style="align-items:center;padding:4px 12px;font-size:12.5px;color:var(--muted)">Aufnahmen, zum Vergleich</div><div class="ln"><b class="thin" style="left:${tp(2)}%;width:${tp(58)}%;top:9px;background:var(--k-audio)"></b><b class="thin" style="left:${tp(8)}%;width:${tp(13)}%;top:17px;background:var(--k-video)"></b><b class="thin" style="left:${tp(24)}%;width:${tp(7.5)}%;top:17px;background:var(--k-video)"></b><b class="thin" style="left:${tp(33)}%;width:${tp(19)}%;top:17px;background:var(--k-video)"></b></div></div>
      <div class="row on"><div class="hd">${ki("d")}<div style="min-width:0"><div class="nm">Tagebuch</div><div class="ck">4 Einträge <span class="chip w" title="3 Scanseiten sind noch nicht eingeordnet">3 Scanseiten offen</span></div></div></div><div class="ln"><span class="clip d" style="left:${tp(3)}%;width:${tp(11)}%">T-01 · 1</span><span class="clip d" style="left:${tp(15)}%;width:${tp(8)}%">T-02 · 1</span><span class="clip d sel" style="left:${tp(41)}%;width:${tp(15)}%">T-02 · 2</span><i class="ph2" style="left:${tp(56)}%;top:-55px;bottom:0;height:auto"></i></div></div>
    </div>
    <div class="work sheet">
      <div class="wh"><span class="seg"><span>Uhren <b class="cnt">2</b></span><span class="on">Tagebuch <b class="cnt">3</b></span><span>Zu entscheiden <b class="cnt">2</b></span></span>
        ${o.back ? `<span class="lead3"><b>Du kommst vom Abtippen.</b> Rück den Rahmen von T-02 · 2 zurecht, dein Text bleibt.</span><span class="btn sm pri">${ic("arrow","transform:rotate(180deg)")}Zurück zum Abtippen</span>` : `<span class="lead3"><b>Dann das Tagebuch.</b> Rahmen und Uhrzeit je Eintrag. Abgetippt wird später.</span>`}<span class="sp" style="flex:1"></span><span class="btn sm">${ic("plus")}Eintrag ohne Scan</span><span class="link small">Wie funktioniert das?</span></div>
      <div class="tb1">
        <div class="scans">
          <div class="h4" style="margin-top:0"><b class="code cd">T-01</b> Tagebuch_S1.jpg</div>
          ${th(0, "1", 1)}
          <div class="h4"><b class="code cd">T-02</b> Heft_Markt.pdf</div>
          ${th(1, "2–3", 2, 1)}${th(1, "4–5", "f")}${th(1, "6–7", 0)}${th(0, "8", 0)}${th(0, "A1", 0)}
        </div>
        <div class="pv">
          <div class="pbar"><span class="btn sm" title="Vorige Scanseite">‹</span><b>Scanseite 1 von 5 · S. 2–3</b><span class="btn sm" title="Nächste Scanseite">›</span><span class="link small">Seitenzählung…</span><span class="sp" style="flex:1"></span>${seg(["Beide Seiten", "Links", "Rechts"], o.side ? 2 : 0)}<span class="btn sm ${o.lens ? "act" : ""}" title="Lupe: zeigt die Stelle unter dem Zeiger doppelt so groß (Taste L)">${ic("zoom")}Lupe</span><span class="btn sm" title="Scan um 90° drehen">${ic("rot")}</span></div>
          <div class="pwrap">${o.side ? `<div class="pone"><svg viewBox="350 30 350 236" preserveAspectRatio="xMidYMin slice">${paperInner}<rect x="404" y="58" width="284" height="440" fill="none" stroke="#a4441f" stroke-width="1.6" rx="2"/><rect x="403" y="57" width="16" height="12" fill="#a4441f"/><text x="408" y="66.5" font-size="8.5" font-weight="600" fill="#fff" font-family="Source Sans 3">2</text></svg><i class="sbar"><b></b></i><span class="pnote">Rechte Seite in voller Breite. Nach unten rollen für den Rest.</span></div>` : pageDouble({ handles: 1, lens: o.lens })}</div>
        </div>
        <div class="ents">
          <div class="h4" style="margin-top:0">Auf dieser Scanseite</div>
          ${ent("T-02 · 1", "notiert 10:23 · bezieht sich auf 10:15 – 10:23")}
          ${ent("K 2", "Kontext, ohne Uhrzeit · Lageplan")}
          <div class="ent sel"><div style="display:flex;gap:8px;align-items:center"><b class="code cd">T-02 · 2</b><span class="saved">${ic("check")}Gespeichert</span><span class="btn ghost sm" style="margin-left:auto" title="Eintrag und Rahmen löschen">${ic("x")}</span></div>
            <div class="fld"><label>Notiert um</label><div class="inp focus num" style="width:70px">10:56</div></div>
            <div class="fld"><label>Bezieht sich auf</label><div class="inp num" style="width:44px">15</div><span class="muted" style="white-space:nowrap">Min. davor, ab 10:41</span></div>
            <div class="fld" style="flex-wrap:wrap;gap:4px 10px"><label style="width:100%">Art des Eintrags</label><span style="display:contents" title="Mit Uhrzeit: steht zur Notierzeit auf der Zeitachse. Kontext: steht für sich, ohne Uhrzeit. Randnotiz: hängt am Eintrag daneben und steht im Einsatztranskript als Zusatz darunter.">${seg(["Mit Uhrzeit", "Kontext", "Randnotiz"], 0, "sm fill")}</span><span class="muted small" style="width:100%">Steht zur Notierzeit auf der Zeitachse.</span></div>
            <div class="cont"><span>Der Rahmen reicht bis zum Rand. Geht der Eintrag auf S. 4 weiter?</span>
              <span class="btn pri" style="justify-content:center">Ja, Rahmen auf S. 4 fortsetzen ${ic("arrow")}</span><span class="btn" style="justify-content:center">Nein, der Eintrag endet hier</span></div>
          </div>
          <div class="hintb">${ic("plus")}Zieh auf dem Scan einen Rahmen um den nächsten Eintrag.</div>
          <div class="link small" style="margin-top:6px" title="Die Scanseite gilt dann als eingeordnet und zählt nicht mehr als offen">Auf dieser Scanseite steht kein Eintrag</div>
        </div>
      </div>
      ${o.count ? `<div class="sheet pop szl" style="left:196px;right:auto!important;top:96px;width:470px"><div class="h3">Seitenzählung von Heft_Markt.pdf</div><div class="muted small" style="margin-top:2px">So heißen die Seiten in Zitaten und im Einsatztranskript. Feldspur zählt weiter, bis du etwas anderes einträgst.</div>
        <table class="cnt"><tr><th>Scanseite</th><th>Seite im Tagebuch</th><th></th></tr>
        ${[["1", "2–3", "Doppelseite, Start"], ["2", "4–5", "Doppelseite"], ["3", "6–7", "Doppelseite"], ["4", "8", ""], ["5", "A1", "Anhang"]].map(([p, t, n]) => `<tr><td>${p}</td><td><span class="inp num" style="width:64px;font-weight:600">${t}</span></td><td class="muted small">${n}</td></tr>`).join("")}</table>
        <div style="display:flex;gap:8px;margin-top:12px;align-items:center"><span class="btn sm">Fortlaufend ab S. 2 zählen</span><span class="sp" style="flex:1"></span><span class="btn sm">Abbrechen</span><span class="btn sm pri">Übernehmen</span></div></div>` : ""}
    </div>
  </div></div>`);
}

// ---------- Transkription ----------
function textMit(o = {}) {
  const kc = (s) => ({ A: "ca", V: "cv", F: "cp", T: "cd" }[s[0]] || "");
  const l = (t, s, x, c = "") => `<div class="tline ${c}"><span class="tm">${t}</span><span class="sp ${/-/.test(s) ? "code " + kc(s) : "who"}">${s}</span><span>${x}</span>${c === "edit" ? `<span class="ledit"><span class="btn sm" title="Setzt die Zeitmarke dieser Zeile auf die Stelle, die du gerade hörst (Strg T)">Zeit hierher</span><span class="btn sm" title="Teilt die Zeile an der Schreibmarke (Umschalt Enter)">Hier teilen</span></span>` : ""}</div>`;
  const wave = `<svg viewBox="0 0 400 74" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%;color:var(--k-video)"><path fill="currentColor" opacity=".55" d="M0 37${Array.from({ length: 134 }, (_, i) => `L${i * 3} ${37 - (2 + ((i * 53) % 23) * (i > 30 && i < 52 ? 0.25 : 1))}`).join("")}L400 37${Array.from({ length: 134 }, (_, i) => `L${400 - i * 3} ${37 + (2 + (((134 - i) * 53) % 23) * (134 - i > 30 && 134 - i < 52 ? 0.25 : 1))}`).join("")}Z"/></svg>`;
  const code = o.empty ? "V-03" : "V-02";
  return shell(2, `${head("text")}${o.save ? `<div class="saveband"><span><b>Feldspur kann gerade nicht speichern:</b> Das Laufwerk mit der Projektdatei ist nicht erreichbar. Deine letzten 4 Änderungen stehen nur in diesem Fenster. Lass es offen und arbeite weiter. Feldspur speichert, sobald das Laufwerk wieder da ist.</span><span style="flex:1"></span><span class="btn sm">Erneut versuchen</span><span class="btn sm">Kopie speichern unter…</span></div>` : ""}${day({ ph: [10, 41] })}
  <div class="room">${textList(o.empty ? "v3" : "v2")}
    <div class="media col" style="width:380px">
      <div class="mh"><b class="code cv">${code}</b><span class="h3">${o.empty ? "PXL_20260914_102412.mp4" : "C0002.MP4"}</span><span class="muted small">${o.empty ? "Handy Testperson A" : "Kamera Stativ"}</span></div>
      <div class="frame" style="margin-top:10px">${scene(1)}<span class="tag">${o.empty ? "10:24:12 · Stelle 0:00" : "10:41:34 · Stelle 8:22"}</span></div>
      <div class="ctl small" style="margin-top:12px"><span class="muted">Ausschnitt</span>${seg(["10 s", "30 s", "2 min"], 1)}<span class="sp" style="flex:1"></span>${sw(1, "Leises anheben")}</div>
      <div class="wave" style="margin-top:6px">${wave}<i style="position:absolute;top:0;bottom:0;left:46%;border-left:2px solid var(--accent)"></i>
        ${[12, 21, 33, 46, 61, 78].map((x) => `<i title="Zeile" style="position:absolute;bottom:0;left:${x}%;width:2px;height:9px;background:var(--ink-2)"></i>`).join("")}</div>
      <div class="ctl" style="margin-top:10px"><span class="btn pri">${ic("play")}Abspielen</span><span class="btn">− 5 s</span><span class="btn">+ 5 s</span><span class="btn">Tempo 1,0× ${ic("chev")}</span></div>
      <div class="ctl small" style="margin-top:10px"><span class="muted">Ton hören von</span><span class="btn sm" title="Wenn ein anderes Gerät besser zu verstehen ist, hörst du dessen Ton zu diesem Bild">dieser Aufnahme ${ic("chev")}</span></div>
      <div class="h4">Notizen zur Datei</div>
      ${o.empty ? "" : `<div class="li">${cb(0)}<span><b style="font-weight:600">10:47 – 10:52</b> noch mitschreiben, Händlerin erzählt vom Umzug</span></div>
      <div class="li">${cb(1)}<span class="muted" style="text-decoration:line-through">Namen der Marktaufsicht prüfen</span></div>`}
      <div class="link small" style="margin-top:6px">${ic("plus")}Notiz, auf Wunsch mit Zeitspanne</div><div class="muted small" style="margin-top:4px">Notizen sind dein Arbeitsstand. Sie kommen nicht ins Einsatztranskript.</div>
      <div class="h4">Fertiges Transkript?</div>
      <div class="ctl"><span class="btn sm">Transkript importieren…</span></div>
    </div>
    <div class="tr">
      <div class="bar trbar"><b class="code cv">${code}</b><span class="muted small" style="white-space:nowrap">${o.empty ? "Noch keine Zeile" : "38 Zeilen"}</span><span class="sp"></span><span title="Zeigt, was zur selben Zeit in anderen Aufnahmen und im Tagebuch steht. Gerade laufen A-01 und A-02 mit.">${sw(1, "Andere Spuren zeigen")}</span></div>
      <div class="chat">${o.empty ? `<div class="hello"><div class="serif" style="font-size:20px;font-weight:600">Zu dieser Aufnahme steht noch nichts.</div><div style="margin-top:6px;color:var(--ink-2)">Spiel sie ab und schreib unten mit. Enter legt die Zeile an und setzt ihre Zeitmarke an die Stelle, die du gerade hörst. Esc hält die Wiedergabe an und startet sie wieder. Wer spricht, tippst du vorweg: B1: und dann den Satz.</div><div style="margin-top:12px;color:var(--ink-2)">Hast du schon ein Transkript, etwa aus Whisper (SRT, VTT)? <span class="link">Transkript importieren…</span> Feldspur selbst transkribiert nicht.</div></div>` : `
      ${l("10:37:58", "B1", "Kommen Sie ruhig näher, das Gerät stört mich nicht.")}
      ${l("10:38:20", "I", "Und wie lange stehen Sie schon an diesem Platz?")}
      ${l("10:38:31", "B1", "Seit vierzehn Jahren. Erst mit meinem Vater, dann allein.")}
      ${l("10:38:55", "B1", "Der Platz hier vorn war immer unserer. Bis zum Frühjahr.")}
      ${l("10:39:20", "I", "Was ist im Frühjahr passiert?")}
      ${l("10:39:48", "B1", "Und dann hat sie gesagt, der Stand muss drei Meter weiter nach links.")}
      ${l("10:40:02", "B2", "Drei Meter. Wegen der Feuerwehrzufahrt, ja.")}
      ${l("10:40:11", "A-01", "Im Rekorder schon mitgeschrieben: Drei Meter. Wegen der Feuerwehrzufahrt, ja.", "oth")}
      ${l("10:40:25", "B1", o.edit ? `<span class="inp focus" style="display:block">Das war letztes Jahr noch kein Thema.<span class="caret"></span> Da standen wir immer bis an die Ecke.</span>` : "Das war letztes Jahr noch kein Thema. Da standen wir immer bis an die Ecke.", o.edit ? "edit" : "")}
      ${l("10:40:51", "I", "Wer entscheidet das denn?")}
      ${l("10:41:00", "F-010", "Foto IMG_0230.jpg", "oth")}
      ${l("10:41:03", "B1", "Die Marktaufsicht. Also offiziell das Ordnungsamt, aber hier kommt immer dieselbe Frau.")}
      ${l("10:41:30", "B2", "Die ist eigentlich ganz in Ordnung.")}`}
      </div>
      <div class="say"><span class="tm" title="Zeitmarke der neuen Zeile: die Stelle, die du gerade hörst">${o.empty ? "10:24:12" : "10:41:34"}</span><div class="inp" style="width:58px" title="Sprecherkürzel">${o.empty ? `<span class="muted">Wer</span>` : "B1"}</div><div class="inp focus" style="flex:1">${o.empty ? "" : "Die kennt hier jeden beim Vor"}<span class="caret"></span></div><span class="btn">Zeile anlegen <span class="kbd">Enter</span></span></div>
      <div class="keys">${o.edit ? `<span><b>Zeile 10:40:25 in Arbeit</b></span><span><span class="kbd">Strg T</span> Zeit hierher</span><span><span class="kbd">Umschalt Enter</span> hier teilen</span><span><span class="kbd">Esc</span> fertig</span>` : `<span><span class="kbd">Esc</span> Abspielen, Anhalten</span><span><span class="kbd">F8</span> <span class="kbd">F9</span> 5 s zurück, vor</span><span><span class="kbd">B1:</span> vorweg tippen setzt, wer spricht</span>`}<span style="margin-left:auto" class="link">Alle Tasten <span class="kbd">F1</span></span></div>
    </div>
  </div>`);
}
// Tagebuch, zweiter Durchgang: eine Stelle, ein Textfeld
function textTag(o = {}) {
  return shell(2, `${head("text")}${day({ ph: [10, 56] })}
  <div class="room">${textList("t2")}
    <div class="tr" style="background:var(--bg)">
      <div class="bar trbar" style="border:0;background:none"><b class="code cd">T-02</b><span class="h3">Eintrag 2 von 3</span><span class="muted small" style="white-space:nowrap">notiert 10:56, bezieht sich auf 10:41 – 10:56</span><span class="sp"></span>${sw(o.page, "Ganze Scanseite zeigen")}</div>
      <div class="focus2 ${o.page ? "wide" : ""}">
        <div class="sheet f2">
          <div class="f2scan">${o.page ? pageDouble({}) : crop(364, 50, 332, 436)}
            <div class="f2cap"><span class="muted small">${o.page ? "Scanseite 1 von 5 · der Eintrag ist umrahmt" : "S. 3 · so hast du die Stelle umrahmt"}</span><span class="chip">↪ geht auf S. 4 weiter</span><span class="link small">Fortsetzung zeigen</span></div>
          </div>
          <div class="f2text">
            <div class="ctl"><span class="muted small">Wie viel tippst du ab?</span>${seg(["Nur Scan", "Kurzform", "Volltext"], 2)}<span class="muted small">Der ganze Text steht im Einsatztranskript.</span></div>
            <div class="inp focus area">Gespräch mit Testperson B über den neuen Standplan. Sie zeigt auf die Ecke am Brunnen, dort stand früher der Blumenstand. „Seit die Zufahrt frei bleiben muss, ist alles enger.“<span class="caret"></span></div>
            <div class="ctl small"><span class="muted">Verweist auf</span><span class="chip">K 2 Lageplan der Stände ${ic("x", "width:11px;height:11px")}</span><span class="link">${ic("plus")}Verweis auf Kontext</span><span class="sp" style="flex:1"></span><span class="saved">${ic("check")}Gespeichert</span></div>
            <div class="f2nav"><span class="btn">${ic("back")}Voriger Eintrag</span><span class="sp" style="flex:1"></span><span class="btn pri">Nächster Eintrag ${ic("arrow")} <span class="kbd" style="background:none;color:inherit;border-color:currentColor;opacity:.75">Strg Enter</span></span></div>
          </div>
        </div>
        <div class="f2next"><span class="muted">Danach:</span><span><b class="code cd">T-02 · 3</b> auf S. 5, notiert 11:52</span><span><b class="code" style="color:var(--k-other)">K 2</b> Lageplan, ohne Uhrzeit</span><span class="sp" style="flex:1"></span><span class="muted">Stimmt eine Uhrzeit oder ein Rahmen nicht?</span><span class="link">Auf der Zeitachse ändern</span></div>
      </div>
    </div>
  </div>`);
}

// ---------- Material ----------
function material(o = {}) {
  const S_ = o.sel;
  const tr = (k, code, f, len, t, bel, st, sel) => `<tr ${sel ? 'class="on"' : ""}><td>${cb(sel)}</td><td><b class="code c${k}">${code}</b></td><td>${f}</td><td class="muted">${len}</td><td>${t}</td><td class="muted">${bel}</td><td>${st}</td><td class="mo" title="Weitere Aktionen: umbenennen, anderes Gerät, anderer Einsatz, als Tagebuchseite oder Kontext führen, aus dem Einsatz nehmen">${ic("more")}</td></tr>`;
  const ok = `<span class="muted cell">${ic("check", "color:var(--good)")}unverändert</span>`;
  const miss = `<span class="cell"><span class="chip r">fehlt</span><span class="link">Datei wählen…</span></span>`;
  const cols = `<colgroup><col style="width:44px"><col style="width:84px"><col><col style="width:90px"><col style="width:170px"><col style="width:190px"><col style="width:190px"><col style="width:44px"></colgroup>`;
  const dev = (k, name, sub, clock, rows, target, menu) => `<div class="dev sheet ${target ? "target" : ""} ${menu ? "hasmenu" : ""}"><div class="dh">${ki(k)}<b>${name}</b>${clock}${target ? `<span class="tgt">Loslassen legt die 3 Fotos zu diesem Gerät. Sie bekommen seine Uhr.</span>` : `<span class="muted small">${sub}</span>`}<span class="btn ghost sm ${menu ? "act" : ""}" style="margin-left:auto" title="Weitere Aktionen">${ic("more")}</span>${menu ? `<div class="sheet menu"><a>Umbenennen</a><a>Person zuordnen… <span class="muted">TB</span></a><a>Zeitzone der Geräteuhr… <span class="muted">MESZ</span></a><a>Datum der Geräteuhr war falsch…</a><i></i><a>Mit anderem Gerät zusammenlegen…</a><a>Zeitbelege neu lesen</a><i></i><a>Gerät aus dem Einsatz nehmen</a></div>` : ""}</div>${rows ? `<table>${cols}${rows}</table>` : ""}${target ? `<div class="dragghost"><span class="stack"></span><span class="stack"></span><div>${ic("grip")}<b>3 Fotos</b><span class="muted small">F-011, F-012, F-013</span></div><svg class="cur" viewBox="0 0 24 24"><path d="M5 3l14 8-6 1.5L10 19z" fill="var(--ink)" stroke="var(--panel)" stroke-width="1.5"/></svg></div>` : ""}</div>`;
  const moreRow = (t) => `<tr><td></td><td colspan="7" class="link">${t}</td></tr>`;
  const th = `<tr><th>${cb(0)}</th><th>Kurzzeichen</th><th>Datei</th><th>Länge</th><th>Lage</th><th title="Woher Feldspur die Uhrzeit dieser Datei kennt: Metadaten, Dateiname, ein Anker oder eine Angabe von dir.">Zeitbeleg</th><th>Original</th><th></th></tr>`;
  const foto = (n, t, sel) => tr("p", `F-${String(n).padStart(3, "0")}`, `IMG_02${n + 20}.jpg`, "–", t, `<span title="Aufnahmezeit aus den EXIF-Daten des Fotos">Uhr der Kamera</span>`, ok, sel);
  return shell(2, `${head("material")}
  <div class="room"><div class="col" style="flex:1;overflow:hidden">
    ${S_ ? `<div class="bar selbar"><b>3 Dateien gewählt</b><span class="btn sm">Anderes Gerät ${ic("chev")}</span><span class="btn sm" title="Legt die Auswahl in einen anderen oder neuen Einsatz">Anderer Einsatz ${ic("chev")}</span><span class="btn sm">Als Tagebuchscan führen</span><span class="btn sm" title="Nimmt die Dateien aus diesem Einsatz. Die Originale bleiben unverändert an ihrem Ort. Rückgängig holt alles zurück.">Aus dem Einsatz nehmen</span><span class="link small">Auswahl aufheben</span><span class="sp"></span><span class="muted small"><span class="kbd">Umschalt</span> + Klick wählt einen Bereich, <span class="kbd">Strg</span> + Klick einzelne. Zieh die Auswahl auf ein anderes Gerät.</span></div>` : `<div class="bar"><span class="chip f sel">Alle 23</span><span class="chip f">Video 5</span><span class="chip f">Ton 2</span><span class="chip f">Fotos 14</span><span class="chip f">Tagebuch 2</span><span class="chip f w">ohne Uhrzeit 1</span><span class="chip f r">Original fehlt 2</span><span class="sp"></span><span class="btn sm" title="Prüft, ob alle Originale noch unverändert an ihrem Ort liegen">Originale prüfen</span><span class="btn sm">${ic("plus")}Dateien wählen…</span></div>`}
    ${S_ ? `<div class="drop newdev">${ic("plus")}<span><b>Neues Gerät:</b> Zieh die Auswahl hierher, wenn sie von einem Gerät stammt, das noch nicht in der Liste steht.</span></div>`
      : o.imp === "err"
      ? `<div class="note" style="display:block"><div style="display:flex;gap:10px;align-items:baseline"><b>2 von 7 Dateien konnte Feldspur nicht lesen.</b><span>5 sind eingesammelt.</span></div><div class="small" style="margin-top:6px;display:grid;grid-template-columns:auto 1fr;gap:2px 14px"><b>IMG_0418.HEIC</b><span>Dieses Format liest Feldspur nicht. Speichere das Foto als JPEG und leg es neu hinein. <span class="link">So geht es</span></span><b>DSC_0090.MOV</b><span>Die Datei ist beschädigt oder unvollständig kopiert. Kopiere sie noch einmal von der Karte. <span class="link">Erneut versuchen</span></span></div><div style="display:flex;gap:8px;margin-top:10px;align-items:center"><span class="link small">Welche Formate gehen?</span></div></div>`
      : o.days
      ? `<div class="note" style="background:var(--panel);border-color:var(--line)"><b>12 der neuen Dateien stammen vom 15.09.</b><span>Dieser Einsatz ist vom 14.09. Gehören sie in einen eigenen Einsatz?</span><span class="btn sm" style="margin-left:auto">In neuen Einsatz legen</span><span class="btn sm">Hier lassen</span></div>`
      : o.imp === "run"
      ? `<div class="note" style="background:var(--panel);border-color:var(--line)"><div style="flex:1"><b>Feldspur sammelt 5 neue Dateien ein.</b> <span class="muted">3 von 5 · gerade PXL_20260914_102412.mp4 · Art, Länge, Uhrzeit, Prüfsumme</span><div class="prog" style="margin-top:7px"><i style="width:60%"></i></div></div><span class="btn sm">Abbrechen</span></div>`
      : `<div class="note bad"><b>Feldspur findet 2 Originaldateien nicht.</b><span>Im Projekt ist nichts verloren. Oft ist nur die Festplatte nicht angeschlossen.</span><span class="btn sm" style="margin-left:auto">${ic("folder")}Originale suchen…</span></div>`}
    ${dev("a", "Audiorekorder ZOOM", "2 Dateien · 3 Std. 4 Min. · geführt von TB", `<span class="chip g">Referenzuhr</span>`, th + tr("a", "A-01", "ZOOM0001.WAV", "2:29:00", "10:02:00 – 12:31:00", `<span title="Zeitstempel in der Datei (BWF)">Uhr des Rekorders</span>`, ok) + tr("a", "A-02", "ZOOM0002.WAV", "35:00", "13:05:00 – 13:40:00", `<span title="Zeitstempel in der Datei (BWF)">Uhr des Rekorders</span>`, ok))}
    ${S_ ? dev("v", "Kamera Stativ", "4 Dateien · 1 Std. 16 Min.", `<span class="muted small">geht 2:47 vor · 1 Anker</span>`, moreRow("4 Videos zeigen")) : dev("v", "Kamera Stativ", "4 Dateien · 1 Std. 16 Min. · geführt von TB", `<span class="muted small">geht 2:47 vor · 1 Anker</span>`, tr("v", "V-01", "C0001.MP4", "13:02", "10:08:10 – 10:21:12", "Metadaten, Uhr korrigiert", ok) + tr("v", "V-02", "C0002.MP4", "19:04", "10:33:12 – 10:52:16", "Metadaten, Uhr korrigiert", ok) + tr("v", "V-04", "C0003.MP4", "26:10", "11:44:00 – 12:10:10", "Metadaten, Uhr korrigiert", miss) + tr("v", "V-05", "C0004.MP4", "18:00", "13:12:00 – 13:30:00", "setzt V-04 fort", miss), 0, o.menu)}
    ${dev("v", "Handy Testperson A", "1 Video · 5 Fotos · geführt von TA", `<span class="chip w">Vorschlag: 0:12 vor</span>`, tr("v", "V-03", "PXL_20260914_102412.mp4", "7:28", "10:24:12 – 10:31:40", `<span class="chip r">≠ Widerspruch</span>`, ok) + moreRow("5 Fotos zeigen"), S_)}
    ${dev("p", "Fotos Marktstand", "9 Dateien · geführt von TB", `<span class="chip w">Uhr nicht abgeglichen</span>`, S_ ? foto(9, "10:19:44") + foto(10, "10:41:00") + foto(11, "10:47:12", 1) + foto(12, "10:47:30", 1) + foto(13, "11:02:05", 1) + tr("p", "F-014", "IMG_0234.jpg", "–", `<span class="chip w">ohne Uhrzeit</span>`, `<span class="link small">Uhrzeit eintragen</span> · <span class="link small" title="Führt das Foto ohne Uhrzeit neben dem Einsatztranskript, zum Beispiel einen Lageplan">Als Kontext führen</span>`, ok) + moreRow("3 weitere zeigen") : tr("p", "F-009", "IMG_0229.jpg", "–", "10:19:44", "Metadaten (EXIF)", ok) + tr("p", "F-014", "IMG_0234.jpg", "–", `<span class="chip w">ohne Uhrzeit</span>`, `<span class="link small">Uhrzeit eintragen</span> · <span class="link small" title="Führt das Foto ohne Uhrzeit neben dem Einsatztranskript, zum Beispiel einen Lageplan">Als Kontext führen</span>`, ok) + moreRow("7 weitere zeigen"))}
    ${dev("d", "Tagebuch", "2 Dateien · 6 Scanseiten · 4 Einträge, 2 Kontextstücke · geführt von TA", `<span class="muted small">notierte Uhrzeit</span>`, "")}
  </div></div>
  ${o.imp === "done" ? `<div class="toast">${ic("check")}<span><b>5 Dateien eingesammelt</b>, von 10:19:02 bis 10:31:40 Uhr. Für die Uhr von Handy Testperson A gibt es einen Vorschlag.</span><a>Vorschlag auf der Zeitachse prüfen</a><a>Rückgängig</a></div>` : ""}`, o.imp === "run" ? ["Einsammeln läuft", "14.09. Wochenmarkt · 3 von 5 Dateien", 60] : null);
}

// ---------- Ausgabe: Videoqualität ----------
function videoOpts() {
  const g = (label, items, on, hint) => `<span class="qg" ${hint ? `title="${hint}"` : ""}><span class="muted">${label}</span>${seg(items, on)}</span>`;
  return `<div class="opts vq">${g("Auflösung", ["360p", "540p", "720p", "1080p"], 2)}${g("Bilder je Sekunde", ["10", "15", "25", "30"], 2)}${g("Qualität", ["Klein", "Ausgewogen", "Hoch"], 1, "Klein: zum Weitergeben. Hoch: wenn Details im Bild zählen.")}${g("Schnitt", ["Echtzeit", "Nach Episoden"], 0, "Echtzeit: ungeschnitten, so lang wie der Einsatz. Nach Episoden: überspringt die Zwischenzeiten.")}<span class="qest">ergibt etwa <b>2,1 GB</b></span>
    <span class="vqs"><span>Ton aller Geräte gemischt, dazu eine Tonspur je Gerät</span><span class="link">Ton ändern</span></span>
    <span class="vqs muted">Was du hier einstellst, gilt ab jetzt für alle Einsätze des Projekts.</span></div>`;
}

// ---------- Vorschau: der Viewer, wie er heute ist ----------
function vorschau(o = {}) {
  const z = (t, k, x, cur) => `<div class="tline ${cur ? "cur" : ""}" style="grid-template-columns:70px 1fr 28px"><span class="tm">${t}</span><span>${k}${x}</span><span class="muted" title="Diese Zeile in der Transkription bearbeiten (Taste E)">${cur ? ic("pen") : ""}</span></div>`;
  const pg = (w, h) => crop(396, 50, 300, 240, `width:${w}px;height:${h}px;flex:none;border:1px solid #d9cdb2;border-radius:2px`);
  const lane = (bars, k, dots) => `<span class="l">${(bars || []).map((b) => `<b style="left:${dp(...b[0])}%;width:${dp(...b[1]) - dp(...b[0])}%;background:var(--k-${k})"></b>`).join("")}${(dots || []).map((d) => `<i class="dt" style="left:${dp(...d[0])}%;background:var(--k-${d[1]})"></i>`).join("")}<i class="vph" style="left:${dp(10, 41)}%"></i></span>`;
  const tr = (name, k, bars) => `<div class="vt"><span class="cell">${ki(k)}${name}</span><span class="cell"><span class="kbd sm1" title="Solo: nur diese Spur hören (Taste S)">S</span><span class="kbd sm1" title="Stumm: diese Spur nicht hören (Taste M)">M</span></span>${lane(bars, { a: "audio", v: "video" }[k])}</div>`;
  const ctx = o.ctx;
  return shell(2, `${head("vorschau")}
  <div class="room"><div class="col" style="flex:1">
    <div class="bar"><span class="serif" style="font-size:16px;font-weight:600;white-space:nowrap">Hier kommt alles zusammen.</span><span class="muted small" style="white-space:nowrap">Dieselbe Ansicht bekommen andere später als Viewer.</span><span class="chip w">9 Fotos liegen noch unsicher</span><span class="link small" title="Die Fotos liegen unsicher, weil die Uhr von Fotos Marktstand nicht abgeglichen ist">Uhr abgleichen</span><span class="sp"></span><span title="Überspringt hier die Zwischenzeiten. Fürs Montagevideo stellst du den Schnitt in der Ausgabe ein.">${sw(0, "Zwischenzeiten überspringen")}</span></div>
    <div class="vgrid ${ctx ? "ctx" : ""}">
      <div class="col vleft">
        <div class="frame vid">${scene(1)}<span class="tag">V-02 · Kamera Stativ</span><span class="tag tl0 clock">10:41:07</span><span class="tag tr0" title="Die ersten beiden Blöcke der Montage-ID stehen in jedem Bild des Videos. Der dritte Block gehört zum Text des Einsatztranskripts.">FS-53SQ-NM6H</span></div>
        <div class="ctl" style="margin-top:10px"><span class="btn pri" title="Abspielen (Leertaste)">${ic("play")}</span><span class="btn ghost sm" title="Zur vorigen Zeile (Pfeil nach oben)">«</span><span class="btn ghost sm" title="Zur nächsten Zeile (Pfeil nach unten)">»</span><b class="now tfld" title="Uhrzeit tippen, etwa 1305, dann Enter">10:41:07</b><span class="small muted vpos">0:44:07 von 3:45:00</span><span class="sp" style="flex:1"></span><span class="btn sm">Tempo 1,0×</span><span class="vol" title="Lautstärke">${ic("vol")}<i></i></span><span class="btn sm" style="flex:none">Alle Tasten <span class="kbd">F1</span></span></div>
        <div class="sheet vtl">
          <div class="vt hd"><span class="cell"><span class="btn sm" title="Zeitachse verkleinern">−</span><span class="btn sm" title="Zeitachse vergrößern">+</span><span>09:57 – 13:42</span></span><span></span><span class="l ax">${[10, 11, 12, 13].map((h) => `<i style="left:${dp(h, 0)}%">${h}:00</i>`).join("")}</span></div>
          <div class="vt"><span class="cell"><span class="ki o"><b>E</b></span>Episoden</span><span></span><span class="l">${[[[10, 2], [10, 58], "E1"], [[11, 40], [12, 31], "E2"], [[13, 5], [13, 40], "E3"]].map((e) => `<b class="ep" style="left:${dp(...e[0])}%;width:${dp(...e[1]) - dp(...e[0])}%">${e[2]}</b>`).join("")}<b class="zzl" style="left:${dp(10, 58)}%;width:${dp(11, 40) - dp(10, 58)}%"></b><b class="zzl" style="left:${dp(12, 31)}%;width:${dp(13, 5) - dp(12, 31)}%"></b><i class="vph" style="left:${dp(10, 41)}%"></i></span></div>
          ${tr(`Audiorekorder ZOOM <span class="chip g refc">Referenzuhr</span>`, "a", [[[10, 2], [12, 31]], [[13, 5], [13, 40]]])}
          ${tr("Kamera Stativ", "v", [[[10, 8], [10, 21]], [[10, 33], [10, 52]], [[11, 44], [12, 10]], [[13, 12], [13, 30]]])}
          ${tr("Handy Testperson A", "v", [[[10, 24], [10, 31]]])}
          <div class="vt"><span class="cell muted" style="padding-left:26px">Fotos und Tagebuch</span><span></span>${lane([[[10, 15], [10, 23]], [[10, 41], [10, 56]], [[11, 40], [11, 52]]], "diary", [[[9, 57], "photo"], [[10, 14], "photo"], [[10, 19], "photo"], [[10, 23], "diary"], [[10, 41], "photo"], [[10, 47], "photo"], [[10, 56], "diary"], [[11, 2], "photo"], [[11, 50], "photo"], [[11, 52], "diary"], [[12, 20], "photo"], [[13, 20], "photo"], [[13, 42], "photo"]])}</div>
          <div class="vleg"><span><i class="dt" style="background:var(--k-photo)"></i>Foto</span><span><i class="dt" style="background:var(--k-diary)"></i>Tagebuch</span><span><i class="zz"></i>Zwischenzeit</span><span><i class="tailk"></i>Zeit, auf die sich ein Tagebucheintrag bezieht</span><span class="hear">Zu hören: alle Geräte</span></div>
          ${ctx ? "" : `<div class="vmeta"><span>Referenzuhr</span><b>Audiorekorder ZOOM</b><span>Montage</span><b>FS-53SQ-NM6H-MSXX · ungeschnitten · im Bild stehen die ersten beiden Blöcke</b><span>Quellen</span><b>A-01, A-02, V-01 bis V-05, 14 Fotos, T-01, T-02</b></div>`}
        </div>
      </div>
      <div class="sheet col" style="overflow:hidden"><div class="eth"><span class="h3">Einsatztranskript</span><span class="sp" style="flex:1"></span><span class="btn ghost sm" title="Im Einsatztranskript suchen">${ic("search")}</span><span title="Das Einsatztranskript läuft beim Abspielen mit">${sw(1, "läuft mit")}</span><span class="btn sm ${ctx ? "act" : ""}" title="Kontextstücke daneben ein- oder ausblenden">Kontext <b class="cnt2">2</b></span></div>
        <div class="tline eph" style="grid-template-columns:1fr"><span>Episode 1 · 10:02 – 10:58</span></div>
        ${z("10:40:25", `<b class="code cv">V-02</b> `, "B1: Das war letztes Jahr noch kein Thema. Da standen wir immer bis an die Ecke.")}
        ${z("10:40:51", `<b class="code cv">V-02</b> `, "I: Wer entscheidet das denn?")}
        ${z("10:41:00", `<b class="code cp">F-010</b> `, `Foto IMG_0230.jpg <span class="chip w">Lage unsicher</span> <span class="link small">Uhr abgleichen</span><span class="frame" style="display:block;width:${ctx ? 132 : 170}px;margin-top:5px">${scene(0)}</span>`)}
        ${z("10:41:03", `<b class="code cv">V-02</b> `, "B1: Die Marktaufsicht. Also offiziell das Ordnungsamt, aber hier kommt immer dieselbe Frau.", 1)}
        ${z("10:41:30", `<b class="code cv">V-02</b> `, "B2: Die ist eigentlich ganz in Ordnung.")}
        ${z("10:56:00", `<b class="code cd">T-02 · 2</b> <span class="muted small" style="display:inline-block">notiert 10:56, bezieht sich auf 10:41 – 10:56</span>`, `<span style="display:flex;gap:10px;margin-top:3px">${pg(70, 56)}<span>Gespräch mit Testperson B über den neuen Standplan. Sie zeigt auf die Ecke am Brunnen … <span class="link">${ic("arrow", "width:12px;height:12px")} K 2 Lageplan der Stände</span></span></span>`)}
        ${z("10:58:00", "", `<span class="muted">Ende Episode 1 · Zwischenzeit bis 11:40</span>`)}
      </div>
      ${ctx ? `<div class="sheet col kx"><div class="eth"><span class="h3">Kontext</span><span class="muted small">ohne Uhrzeit</span><span class="btn ghost sm" style="margin-left:auto" title="Kontext ausblenden">${ic("x")}</span></div>
        <div class="kxi"><div class="kxh"><b class="code" style="color:var(--k-other)">K 1</b><b>Zwischenstand</b></div><div class="small" style="color:var(--ink-2)">Notiz vom Vorabend: Was beim ersten Besuch offen blieb, und worauf ich diesmal achten will.</div></div>
        <div class="kxi on"><div class="kxh"><b class="code" style="color:var(--k-other)">K 2</b><b>Lageplan der Stände</b></div>${crop(50, 186, 250, 120, "width:100%;border:1px solid #d9cdb2;border-radius:3px;display:block;margin:6px 0")}<div class="small muted">T-02, S. 2 · erwähnt in <span class="link">T-02 · 2 um 10:56</span></div></div>
        <div class="small muted" style="padding:10px 14px">Ein Verweis im Einsatztranskript springt hierher.</div>
      </div>` : ""}
    </div>
  </div></div>`);
}

// ---------- Projekt und Datensatz ----------
function projekt(o = {}) {
  const tab = o.tab || "angaben";
  const row = (l, v) => `<label>${l}</label><div class="inp">${v}</div>`;
  const nav = [["angaben", "box", "Angaben zum Datensatz"], ["forschende", "users", "Forschende"], ["vorgaben", "video", "Vorgaben für die Ausgabe"], ["sicherungen", "save", "Sicherungen"], ["protokoll", "hist", "Änderungsprotokoll"], ["originale", "folder", "Originaldateien"]];
  const page = (title, sub, acts, body, side) => `<div class="pgrid ${/ptab/.test(body) ? "tbl" : ""}" style="position:relative"><div class="sheet pmain"><div class="ph"><div><span class="h3">${title}</span><div class="muted small">${sub}</div></div><span class="pacts">${acts}</span></div>${body}</div><div class="pside">${side}</div></div>`;
  const card = (t, body) => `<div class="sheet" style="padding:16px 18px"><div class="h4" style="margin-top:0">${t}</div>${body}</div>`;
  const saved = `<span class="saved">${ic("check")}Gespeichert</span>`;
  const P_ = {
    angaben: () => page("Angaben zum Datensatz", "Einmal fürs Projekt, alles freiwillig. Jede Ausgabe nennt sie im Kopf, in der LIESMICH und in den Metadaten.", saved, `
      <div class="h4" style="margin-top:0">Inhalt</div>
      <div class="form">${row("Titel", "Stadtteilmärkte: Aushandlungen am Stand")}${row("Beschreibung", "Teilnehmende Beobachtung auf vier Wochenmärkten, September 2026")}<label>Schlagworte</label><div class="inp" style="gap:6px"><span class="chip">Markt ${ic("x", "width:10px;height:10px")}</span><span class="chip">Stadtteil ${ic("x", "width:10px;height:10px")}</span><span class="chip">Ethnografie ${ic("x", "width:10px;height:10px")}</span></div></div>
      <div class="h4">Personen</div>
      <div class="form"><label>Urheber*innen</label><div style="display:flex;gap:8px"><div class="inp" style="flex:1">Testperson A</div><div class="inp" style="width:190px">0000-0002-1825-0097</div></div><label></label><span class="link small">${ic("plus")}Person aus „Forschende“ hinzufügen</span>${row("Mitwirkende", '<span class="muted">niemand eingetragen</span>')}</div>
      <div class="h4">Nutzung</div>
      <div class="form"><label>Lizenz</label><div><div class="inp">CC BY-NC-ND 4.0</div><div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap"><span class="chip f">CC BY 4.0</span><span class="chip f sel">CC BY-NC-ND 4.0</span><span class="chip f">Alle Rechte vorbehalten</span></div></div>${row("Zugang", '<span class="muted">nichts vorgewählt, du entscheidest</span>')}${row("Gehört zu", "Dissertationsprojekt, https://doi.org/10.1234/beispiel")}</div>`,
      card("So steht es im Kopf der Ausgabe", `<div class="serif" style="font-size:16px;font-weight:600;margin-top:6px">Stadtteilmärkte: Aushandlungen am Stand</div>
      <div class="small" style="margin-top:6px;line-height:1.6">Testperson A (ORCID 0000-0002-1825-0097)<br>Lizenz: CC BY-NC-ND 4.0<br>Gehört zu: Dissertationsprojekt<br>Schlagworte: Markt, Stadtteil, Ethnografie</div>`) + `<div class="muted small pnote">Soll ein Einsatz etwas anderes sagen, trägst du es in seinen Einsatzdaten ein.</div>`),
    forschende: () => page("Forschende", "Wer im Feld war und welches Gerät geführt hat.", `<span class="btn sm pri">${ic("plus")}Person hinzufügen</span>`, `
      <table class="ptab"><colgroup><col style="width:70px"><col><col style="width:200px"><col><col style="width:44px"></colgroup>
      <tr><th>Kürzel</th><th>Name</th><th>ORCID</th><th>Geräte in diesem Projekt</th><th></th></tr>
      <tr><td><span class="inp num" style="width:48px;font-weight:600">TA</span></td><td><b>Testperson A</b><br><span class="muted small">Urheber*in des Datensatzes</span></td><td>0000-0002-1825-0097</td><td><span class="chips"><span class="chip">${ic("video", "width:12px;height:12px")}Handy Testperson A</span><span class="chip">${ic("book", "width:12px;height:12px")}Tagebuch</span></span></td><td class="mo">${ic("more")}</td></tr>
      <tr><td><span class="inp num" style="width:48px;font-weight:600">TB</span></td><td><b>Testperson B</b></td><td class="muted">nicht eingetragen</td><td><span class="chips"><span class="chip">${ic("mic", "width:12px;height:12px")}Audiorekorder ZOOM</span><span class="chip">${ic("video", "width:12px;height:12px")}Kamera Stativ</span><span class="chip">${ic("cam", "width:12px;height:12px")}Fotos Marktstand</span></span></td><td class="mo">${ic("more")}</td></tr>
      <tr><td><span class="inp num" style="width:48px;font-weight:600">TC</span></td><td><b>Testperson C</b><br><span class="muted small">nur am 10.09. dabei</span></td><td class="muted">nicht eingetragen</td><td class="muted">kein Gerät zugeordnet <span class="link">Gerät zuordnen</span></td><td class="mo">${ic("more")}</td></tr>
      </table>
      <div class="muted small" style="margin-top:14px">Ein Gerät ordnest du auch im Raum Material zu, über die drei Punkte am Gerät.</div>`,
      card("Wo die Namen auftauchen", `<div class="small" style="line-height:1.6;margin-top:6px">Im Begleitprotokoll steht zu jeder Datei, wer das Gerät geführt hat.<br>In den Angaben zum Datensatz wählst du aus dieser Liste die Urheber*innen und Mitwirkenden.<br>Das Kürzel steht im Einsatztranskript vor Tagebucheinträgen.</div>`) + `<div class="muted small pnote">Personen, die in den Aufnahmen sprechen, gehören nicht hierher. Ihre Kürzel vergibst du beim Mitschreiben.</div>`),
    vorgaben: () => page("Vorgaben für die Ausgabe", "Gelten für jeden Einsatz dieses Projekts. Im Raum Ausgabe siehst du dieselben Einstellungen und kannst sie dort ändern.", saved, `
      <div class="h4" style="margin-top:0">Ausgabeordner</div>
      <div class="form"><label>Ordner</label><div style="display:flex;gap:8px"><div class="inp" style="flex:1">${ic("folder")}&ensp;~/Forschung/Stadtteilmärkte-Ausgabe</div><span class="btn">Ändern…</span></div><label></label><span class="muted small">Jeder Einsatz bekommt darin einen Unterordner mit Datum und Namen.</span></div>
      <div class="h4">Montagevideo</div>
      <div class="form"><label>Auflösung</label><div>${seg(["360p", "540p", "720p", "1080p"], 2, "")}</div><label>Bilder je Sekunde</label><div>${seg(["10", "15", "25", "30"], 2, "")}</div><label>Qualität</label><div class="ctl">${seg(["Klein", "Ausgewogen", "Hoch"], 1, "")}<span class="muted small">etwa 0,6 GB je Stunde</span></div><label>Ton</label><div class="ctl">${sw(1, "Zusätzlich eine Tonspur je Gerät")}</div><label>Schnitt</label><div class="ctl">${sw(0, "Nach Episoden schneiden, Zwischenzeiten weglassen")}</div></div>
      <div class="h4">Was in den Ordner kommt</div>
      <div class="pchecks">${[[1, 1, "Einsatztranskript und Begleitprotokoll"], [1, 1, "Montagevideo"], [1, 0, "Viewer"], [1, 0, "LIESMICH"], [1, 0, "Änderungsprotokoll"], [1, 0, "Prüfsummenliste"], [0, 0, "Metadaten für Archive (RO-Crate)"], [0, 0, "Originale und Projektdatei"], [0, 0, "Schnittliste für DaVinci Resolve"]].map((c) => `<span class="cell">${cb(c[0], c[1])}${c[2]}</span>`).join("")}</div>`,
      card("Alle Einsätze auf einmal", `<div class="small" style="margin-top:6px;line-height:1.6">Mit diesen Vorgaben gibst du in der Übersicht alle Einsätze in einem Zug aus.</div><div style="margin-top:12px"><span class="btn">Zur Übersicht ${ic("arrow")}</span></div>`) + `<div class="muted small pnote">Auflösung und Bildrate ändern die Montage-ID nicht. Sie stehen in der LIESMICH neben dem Video.</div>`),
    sicherungen: () => page("Sicherungen", "Feldspur sichert die Projektdatei von selbst. Die Originale gehören nicht dazu.", `<span class="btn sm">${ic("folder")}Ordner zeigen</span><span class="btn sm pri">Jetzt sichern</span>`, `
      <table class="ptab"><colgroup><col style="width:190px"><col style="width:150px"><col><col style="width:90px"><col style="width:150px"></colgroup>
      <tr><th>Stand vom</th><th>Anlass</th><th>Letzte Änderungen in diesem Stand</th><th>Größe</th><th></th></tr>
      ${[["30.11.2026, 14:02", "automatisch", "12 Änderungen am 14.09.", "4,2 MB"], ["30.11.2026, 13:31", "automatisch", "Uhr von Kamera Stativ, 38 Zeilen", "4,2 MB"], ["29.11.2026, 18:40", "von Hand", "Notiz: vor dem Umsortieren der Fotos", "4,1 MB", 1], ["29.11.2026, 09:12", "neue Fassung", "vor der Umstellung von Feldspur 0.5.0 auf 0.6.0", "3,9 MB"], ["28.11.2026, 17:55", "automatisch", "beim Schließen", "3,9 MB"], ["28.11.2026, 17:24", "automatisch", "Einsatz vom 19.09. angelegt", "3,8 MB"]].map((r) => `<tr ${o.copy && r[4] ? 'class="on"' : ""}><td><b>${r[0]}</b></td><td><span class="chip ${r[1] === "von Hand" ? "g" : ""}">${r[1]}</span></td><td class="muted">${r[2]}</td><td class="muted">${r[3]}</td><td style="text-align:right"><span class="link">Als Kopie öffnen</span></td></tr>`).join("")}
      </table>
      <div class="link small" style="margin-top:14px">4 ältere Sicherungen zeigen</div>${o.copy ? `<div class="sheet pop kopie"><div class="h3">Sicherung vom 29.11.2026, 18:40 öffnen</div><div style="margin-top:6px;color:var(--ink-2)">Feldspur legt eine Kopie an und öffnet sie in einem eigenen Fenster. Dein Projekt bleibt offen und unverändert. Willst du bei diesem Stand weitermachen, arbeite in der Kopie weiter.</div><div class="muted small" style="margin-top:12px">Kopie speichern als</div><div class="inp" style="font-size:13px;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">~/Forschung/Stadtteilmärkte/Stadtteilmärkte_Stand-2026-11-29.feldspur</div><div class="muted small" style="margin-top:8px">Die Originaldateien werden nicht kopiert. Die Kopie findet sie am selben Ort.</div><div style="display:flex;gap:8px;margin-top:14px;align-items:center"><span class="btn sm">Speicherort ändern…</span><span class="sp" style="flex:1"></span><span class="btn sm">Abbrechen</span><span class="btn sm pri">Kopie öffnen</span></div></div>` : ""}`,
      card("So sichert Feldspur", `<div class="small" style="margin-top:6px;line-height:1.6">Beim Öffnen, beim Schließen und alle 30 Minuten, wenn sich etwas geändert hat. Außerdem vor jeder Umstellung auf eine neue Feldspur-Fassung.<br>Die letzten 10 automatischen Sicherungen bleiben, von Hand angelegte immer.</div><div class="small muted" style="margin-top:10px">${ic("folder", "width:13px;height:13px")} ~/Forschung/Stadtteilmärkte/Stadtteilmärkte-Sicherungen</div>`) + `<div class="muted small pnote">Eine Sicherung öffnet sich immer als Kopie. Dein Projekt wird dabei nie überschrieben.</div>`),
    protokoll: () => page("Änderungsprotokoll", "Jede Änderung am Projekt, mit Zeitpunkt. Es geht mit jeder Ausgabe mit.", `<span class="btn sm">Als CSV speichern…</span>`, `
      <div class="ctl" style="margin-bottom:10px"><span class="chip f sel">Alle Einsätze</span><span class="chip f">14.09. Wochenmarkt</span><span class="chip f">10.09. Vorstandssitzung</span><span class="sp" style="flex:1"></span><div class="inp" style="width:240px;color:var(--muted);font-size:13px">${ic("search")}&ensp;Im Protokoll suchen</div></div>
      <table class="ptab"><colgroup><col style="width:150px"><col style="width:150px"><col style="width:190px"><col></colgroup>
      <tr><th>Wann</th><th>Einsatz</th><th>Was</th><th>Änderung</th></tr>
      ${[["30.11., 14:21", "14.09. Wochenmarkt", "Uhr · Handy Testperson A", "Vorschlag übernommen: geht 0:12 vor"], ["30.11., 14:18", "14.09. Wochenmarkt", "Transkript · V-02", "Zeile 10:41:03 geändert"], ["30.11., 14:02", "14.09. Wochenmarkt", "Zeitbeleg · V-03", "Dateiname gilt statt Metadaten. Begründung: Pixel schreibt das Aufnahmeende."], ["30.11., 13:40", "14.09. Wochenmarkt", "Tagebuch · T-02", "Eintrag 2 angelegt, notiert 10:56"], ["30.11., 13:31", "14.09. Wochenmarkt", "Anker · Kamera Stativ", "A-01 = V-02 bei 10:36:10, Uhr geht 2:47 vor statt 2:45"], ["29.11., 18:44", "14.09. Wochenmarkt", "Material", "3 Fotos von Fotos Marktstand zu Handy Testperson A gelegt"], ["16.09., 18:20", "14.09. Wochenmarkt", "Ausgabe", "Ordner geschrieben, FS-53SQ-KK2P-9RTA"], ["16.09., 11:05", "Projekt", "Angaben zum Datensatz", "Lizenz: CC BY-NC-ND 4.0"]].map((r) => `<tr><td class="muted">${r[0]}</td><td>${r[1]}</td><td><b>${r[2]}</b></td><td style="white-space:normal">${r[3]}</td></tr>`).join("")}
      </table>
      <div class="link small" style="margin-top:14px">214 frühere Einträge zeigen</div>`,
      card("Wozu das Protokoll", `<div class="small" style="margin-top:6px;line-height:1.6">Es macht nachvollziehbar, wie aus dem Rohmaterial das Einsatztranskript wurde: welche Uhr wann korrigiert, welcher Widerspruch wie entschieden wurde.</div>`) + `<div class="muted small pnote">Hier wird nichts zurückgenommen. Dafür gibt es Rückgängig und die Sicherungen.</div>`),
    originale: () => page("Originaldateien", "Feldspur merkt sich, wo die Originale liegen, und rührt sie nie an.", `<span class="btn sm">${ic("shield")}Alle Prüfsummen prüfen</span><span class="btn sm pri">${ic("folder")}Originale suchen…</span>`, `
      <div class="note" style="margin:0 0 10px;flex-wrap:wrap"><b>1 Originaldatei hat sich seit dem Einsammeln verändert.</b><span>V-02 · C0002.MP4, Prüfsumme weicht ab. Zeiten und Mitschrift bleiben, wie sie sind.</span><span style="margin-left:auto;display:flex;gap:8px"><span class="btn sm" title="Feldspur merkt sich die neue Prüfsumme und vermerkt den Wechsel im Änderungsprotokoll">Neue Fassung übernehmen</span><span class="btn sm">Ursprüngliche Datei suchen…</span></span></div>
      <div class="note bad" style="margin:0 0 14px"><b>2 von 34 Originaldateien findet Feldspur nicht.</b><span>Beide gehören zum Einsatz vom 14.09.</span><span class="link" style="margin-left:auto">Im Material zeigen</span></div>
      <table class="ptab"><colgroup><col><col style="width:200px"><col style="width:110px"><col style="width:190px"></colgroup>
      <tr><th>Ordner</th><th>Einsatz</th><th>Dateien</th><th>Zustand</th></tr>
      ${[["/Volumes/Feld-SSD/2026-09-07_Markt", "07.09. Wochenmarkt Südstadt", "7", 1], ["/Volumes/Feld-SSD/2026-09-10_Verein", "10.09. Vorstandssitzung", "2", 1], ["/Volumes/Feld-SSD/2026-09-14_Markt", "14.09. Wochenmarkt", "19 von 21", 0], ["~/Forschung/Stadtteilmärkte/Tagebuch", "alle Einsätze", "4", 1]].map((r) => `<tr><td><span class="cell">${ic("folder", "color:var(--muted)")}<b>${r[0]}</b></span></td><td>${r[1]}</td><td>${r[2]}</td><td>${r[3] ? `<span class="muted cell">${ic("check", "color:var(--good)")}unverändert</span>` : `<span class="cell"><span class="chip r">2 fehlen</span><span class="link">Ordner suchen…</span></span>`}</td></tr>`).join("")}
      </table>
      <div class="muted small" style="margin-top:14px">Zuletzt vollständig geprüft: 30.11.2026, 14:02.</div>`,
      card("Umgezogen oder neue Festplatte?", `<div class="small" style="margin-top:6px;line-height:1.6">„Originale suchen…“ durchsucht einen Ordner und erkennt jede Datei an ihrer Prüfsumme wieder, auch wenn sie anders heißt.</div>`) + card("Originale mitgeben", `<div class="small" style="margin-top:6px;line-height:1.6">Fürs Archiv kopiert die Ausgabe die Originale und die Projektdatei mit in den Ordner.</div><div style="margin-top:12px"><span class="link small">In den Vorgaben für die Ausgabe einschalten</span></div>`)),
  };
  return shell("projekt", `<header class="head" style="padding-bottom:12px"><div class="t"><h1>Projekt und Datensatz</h1><span class="date">Stadtteilmärkte.feldspur · ~/Forschung/Stadtteilmärkte</span><div class="acts"><span class="btn ghost sm" title="Rückgängig: Lizenz geändert (Strg Z)">${ic("undo")}</span><span class="btn ghost sm" style="opacity:.4" title="Wiederholen">${ic("redo")}</span><span class="btn ghost sm" title="Hilfe: Handbuch, alle Tasten (F1)">${ic("help")}</span></div></div></header>
  <div class="room"><div class="sub">
    ${nav.map((n) => `<a class="${n[0] === tab ? "on" : ""}">${ic(n[1])}${n[2]}</a>`).join("")}
    <div class="h4" style="margin:18px 12px 6px" title="Vorgemerkt für spätere Fassungen">Später</div>
    <a style="color:var(--muted)">${ic("shield")}Schutz und Pseudonyme</a><a style="color:var(--muted)">${ic("plug")}Eigene Werkzeuge anschließen</a>
  </div>
  <div class="col" style="flex:1;padding:18px 24px;overflow:hidden">${P_[tab]()}</div></div>`);
}

const S = {
  zeitachse, "zeitachse-pruefen": () => zeitachse({ tab: "pruefen" }), "zeitachse-tagebuch": () => zeitachse({ tab: "tagebuch" }), "zeitachse-wiedergabe": () => zeitachse({ tab: "lauf" }), "zeitachse-datei": () => zeitachse({ tab: "datei" }),
  "zeitachse-anker": () => zeitachse({ tab: "anker" }), "zeitachse-fein": () => zeitachse({ tab: "fein" }), "zeitachse-tagebuch-rechts": () => zeitachse({ tab: "tagebuch", side: 1 }), "zeitachse-tagebuch-lupe": () => zeitachse({ tab: "tagebuch", lens: 1 }), "projekt-sicherung-kopie": () => projekt({ tab: "sicherungen", copy: 1 }), "zeitachse-anker-gesetzt": () => zeitachse({ anchored: 1 }),
  "zeitachse-offen": () => zeitachse({ open: 1 }), "zeitachse-uebernommen": () => zeitachse({ took: 1 }), "zeitachse-fertig": () => zeitachse({ fin: 1 }), "zeitachse-zukunft": () => zeitachse({ future: 1 }),
  "text-mitschreiben": () => textMit(), "text-zeile": () => textMit({ edit: 1 }), "text-leer": () => textMit({ empty: 1 }), "seitenzaehlung": () => zeitachse({ tab: "tagebuch", count: 1 }), "speichern-fehler": () => textMit({ save: 1 }), "material-unlesbar": () => material({ imp: "err" }), "zeitachse-kein-treffer": () => zeitachse({ none: 1 }), "ordner-erste": () => ordner({ first: 1 }), "text-tagebuch": () => textTag(), "text-tagebuch-seite": () => textTag({ page: 1 }),
  material, "material-menue": () => material({ menu: 1 }), "material-tage": () => material({ days: 1 }), "material-import": () => material({ imp: "run" }), "material-fertig": () => material({ imp: "done" }), "material-auswahl": () => material({ sel: 1 }), leer, neu: () => leer({ neu: 1 }),
  ordner, "ordner-laeuft": () => ordner({ run: 1 }), "ordner-fertig": () => ordner({ done: 1 }), "ordner-fehler": () => ordner({ err: 1 }), vorschau: () => vorschau(), "vorschau-kontext": () => vorschau({ ctx: 1 }), uebersicht,
  projekt: () => projekt(), "projekt-forschende": () => projekt({ tab: "forschende" }), "projekt-vorgaben": () => projekt({ tab: "vorgaben" }), "projekt-sicherungen": () => projekt({ tab: "sicherungen" }), "projekt-protokoll": () => projekt({ tab: "protokoll" }), "projekt-originale": () => projekt({ tab: "originale" }), start,
};


// ---------- Runde 4: Dialoge und Zustände, die in den Szenarien fehlten ----------
const dlg = (w, title, body, foot, cls = "") => `<div class="scrim"></div><div class="sheet dlg ${cls}" style="width:${w}px"><div class="dh"><span class="h3">${title}</span><span class="btn ghost sm" title="Schließen (Esc)">${ic("x")}</span></div><div class="db">${body}</div>${foot ? `<div class="df">${foot}</div>` : ""}</div>`;
const fr = (l, v, hint = "") => `<label>${l}</label><div>${v}${hint ? `<div class="muted small" style="margin-top:3px">${hint}</div>` : ""}</div>`;
const fpop = (style, html, cls = "") => `<div class="sheet pop fpop ${cls}" style="${style}">${html}</div>`;

function einsatzdaten() {
  return dlg(560, "Einsatzdaten", `
    <div class="form dform">
      ${fr("Name", `<div class="inp">Wochenmarkt, zweiter Besuch</div>`)}
      ${fr("Datum", `<div class="inp" style="width:140px">14.09.2026</div>`, "Aus dem Material gelesen: erste Datei um 09:57.")}
      ${fr("Ort", `<div class="inp">Marktplatz</div>`, "Freiwillig. Steht im Kopf des Einsatztranskripts und im Feldkalender.")}
      ${fr("Zeitzone", `<div class="inp" style="justify-content:space-between">Europe/Berlin · MESZ, 2 Std. vor UTC ${ic("chev")}</div>`, "Gilt für alle Uhrzeiten dieses Einsatzes. Lief die Uhr eines Geräts in einer anderen Zeitzone, stellst du das am Gerät im Material ein.")}
      ${fr("Dabei waren", `<div class="cell" style="gap:6px;flex-wrap:wrap"><span class="chip">TA · Testperson A</span><span class="chip">TB · Testperson B</span><span class="link small">${ic("plus")}Person hinzufügen</span></div>`)}
    </div>
    <div class="dsec"><div class="h4" style="margin:0 0 4px">Angaben zum Datensatz</div>
      <div class="cell" style="justify-content:space-between;gap:12px"><span>Wie im Projekt: CC BY-NC-ND 4.0, Schlagworte Markt, Stadtteil, Ethnografie.</span><span class="btn sm">Für diesen Einsatz ändern</span></div>
      <div class="muted small" style="margin-top:4px">Nur nötig, wenn dieser Einsatz etwas anderes sagen soll als das Projekt.</div></div>`,
    `<span class="link" style="color:var(--bad)" title="Nimmt den Einsatz aus dem Projekt. Die Originaldateien bleiben unverändert an ihrem Ort.">Einsatz löschen…</span><span class="sp" style="flex:1"></span><span class="saved">${ic("check")}Gespeichert</span><span class="link" title="Stellt den Stand wieder her, mit dem du den Dialog geöffnet hast">Änderungen verwerfen</span><span class="btn pri">Fertig</span>`);
}
const railMenu = () => `<div class="sheet menu rmenu"><a>Einsatzdaten… <span class="muted">Datum, Ort, Zeitzone</span></a><a>Umbenennen <span class="kbd">F2</span></a><i></i><a style="color:var(--bad)">Einsatz löschen…</a><div class="muted small" style="padding:4px 10px 4px;max-width:270px;white-space:normal">Löschen nimmt den Einsatz aus dem Projekt. Die Originaldateien bleiben, wo sie sind.</div></div>`;
const ohneSommerfest = (h) => h.replace(/<a class="s[^"]*"><span class="nm2"><span class="d">19\.09\.[\s\S]*?<\/a>/, "");

function suche(leer) {
  const hit = (code, cls, t, txt) => `<a class="hit"><b class="code ${cls}">${code}</b><span class="num muted">${t}</span><span>${txt}</span></a>`;
  return `<div class="scrim"></div><div class="sheet dlg such" style="width:680px"><div class="sbar">${ic("search")}<span class="q">${leer ? "Fütterung" : "Feuerwehr"}<i></i></span>${seg(["Dieser Einsatz", "Alle Einsätze"], 1)}<span class="kbd">Esc</span></div>
    ${leer ? `<div class="snone"><div class="serif" style="font-size:19px;font-weight:600">Nichts gefunden für „Fütterung“.</div><div class="muted" style="margin-top:6px;max-width:56ch">Gesucht in Transkription, Notizen, Tagebuch, Quellen und Episoden aller 4 Einsätze. Eine Uhrzeit wie 10:15 zeigt alle Einträge aus dieser Minute.</div></div>` : `
    <div class="sgrp"><b>14.09. Wochenmarkt, zweiter Besuch</b><span class="muted">3 Treffer</span></div>
    ${hit("V-02", "cv", "10:40:02", "Drei Meter. Wegen der <mark>Feuerwehr</mark>zufahrt, ja.")}
    ${hit("A-01", "ca", "10:40:11", "Im Rekorder schon mitgeschrieben: Drei Meter. Wegen der <mark>Feuerwehr</mark>zufahrt, ja.").replace('class="hit"', 'class="hit on"')}
    ${hit("T-02 · 2", "cd", "10:56", "… „Seit die Zufahrt frei bleiben muss, ist alles enger.“ (<mark>Feuerwehr</mark>)")}
    <div class="sgrp"><b>07.09. Wochenmarkt Südstadt</b><span class="muted">1 Treffer</span></div>
    ${hit("A-01", "ca", "11:22:40", "Die <mark>Feuerwehr</mark> war letzte Woche da und hat gemessen.")}
    <div class="sfoot"><span><span class="kbd">↑</span> <span class="kbd">↓</span> wählen</span><span><span class="kbd">Enter</span> springt an die Stelle in der Transkription</span><span><span class="kbd">Alt Enter</span> zeigt sie in der Vorschau</span><span class="sp" style="flex:1"></span><span class="muted">Eine Uhrzeit wie 10:15 zeigt alles aus dieser Minute.</span></div>`}
  </div>`;
}

function zeichen() {
  const z = (sym, t, s) => `<div class="zl"><span class="zs">${sym}</span><div><b>${t}</b>${s ? `<br><span class="muted small">${s}</span>` : ""}</div></div>`;
  const bar = (c, extra = "") => `<i style="display:block;width:44px;height:14px;border-radius:3px;background:color-mix(in srgb,var(--k-${c}) 22%,var(--panel));border:1px solid var(--k-${c});${extra}"></i>`;
  const dia = (fill) => `<i style="display:block;width:10px;height:10px;transform:rotate(45deg);border:1.5px solid var(--k-photo,#7b3f79);background:${fill ? "var(--k-photo,#7b3f79)" : "var(--panel)"}"></i>`;
  return fpop("right:24px;top:204px;width:380px", `<div class="dh" style="padding:0 0 8px"><span class="h3">Zeichenerklärung</span><span class="btn ghost sm" title="Schließen (Esc)">${ic("x")}</span></div>
    ${z(bar("audio") + bar("video", "margin-top:3px"), "Aufnahme", "Grün ist Ton, Blau ist Video. Die Länge ist die Dauer.")}
    ${z(bar("video", "border-style:dashed"), "Vorschlag", "Gestrichelt liegt etwas dort, wo Feldspur es vermutet. Fest wird es mit „Übernehmen“.")}
    ${z(dia(1) + `<span style="width:8px"></span>` + dia(0), "Foto", "Gefüllt: Lage sicher. Hohl: Die Uhr des Geräts ist noch nicht abgeglichen.")}
    ${z(`<span class="ank" style="position:static;transform:none">${ic("anchor")}</span>`, "Anker", "Derselbe Moment in zwei Quellen. Die Linie verbindet beide.")}
    ${z(`<span class="neq" style="position:static">≠</span>`, "Widerspruch", "Zwei Zeitbelege nennen verschiedene Uhrzeiten. Steht unter „Zu entscheiden“.")}
    ${z(`<i style="display:block;width:44px;height:14px;background:linear-gradient(to right,transparent,color-mix(in srgb,var(--k-diary,#a4441f) 35%,transparent));border-right:2px solid var(--k-diary,#a4441f)"></i>`, "Tagebucheintrag", "Der Strich ist die notierte Uhrzeit. Der Verlauf davor zeigt, worauf sich der Eintrag bezieht.")}
    ${z(`<i style="display:block;width:44px;height:14px;border-radius:3px;background:var(--accent-soft);border:1px solid var(--accent);border-left-width:4px;border-right-width:4px"></i>`, "Episode", "Ein Abschnitt, in dem etwas läuft. Die Enden lassen sich ziehen. Die Zwischenzeiten kann das Montagevideo überspringen.")}
    ${z(`<i style="display:block;width:2px;height:18px;background:var(--accent)"></i>`, "Abspielstelle", "Ein Klick in die Zeitachse setzt sie.")}
    <div class="muted small" style="margin-top:8px;border-top:1px solid var(--line);padding-top:8px">Mehr dazu im <span class="link">Handbuch, Abschnitt Zeitachse</span>.</div>`, "zleg");
}

function uhrzeitDlg() {
  return dlg(520, "Uhrzeit für F-014 eintragen", `
    <div style="display:flex;gap:14px;align-items:flex-start"><div class="frame" style="width:150px;flex:none">${scene(0)}</div><div><b>IMG_0234.jpg</b><div class="muted small">Fotos Marktstand · keine lesbare Uhrzeit in der Datei</div><div class="muted small" style="margin-top:6px">Davor liegt F-013 um 11:02:05, danach nichts mehr von diesem Gerät.</div></div></div>
    <div class="form dform" style="margin-top:14px">
      ${fr("Uhrzeit", `<div class="cell" style="gap:8px"><div class="inp focus num" style="width:96px;font-weight:600">11:05<span style="width:1.5px;height:17px;background:var(--accent);display:inline-block;margin-left:1px"></span></div><span class="muted small">am 14.09.2026</span></div>`)}
      ${fr("Woher weißt du sie?", seg(["Geschätzt", "Abgelesen", "Aus dem Tagebuch"], 0, "sm"))}
      ${fr("Wie genau?", seg(["auf 1 Min.", "auf 5 Min.", "auf 15 Min."], 1, "sm"))}
    </div>
    <div class="note" style="margin:14px 0 0;display:block">Das Foto liegt dann bei <b>11:05</b> auf der Zeitachse, als „von Hand, ± 5 Min.“. So steht es auch im Begleitprotokoll.</div>`,
    `<span class="link" title="Führt das Foto ohne Uhrzeit neben dem Einsatztranskript">Lieber als Kontext führen</span><span class="sp" style="flex:1"></span><span class="btn">Abbrechen</span><span class="btn pri">Eintragen <span class="kbd">Enter</span></span>`);
}

function zitierenDlg() {
  return dlg(560, "Feldspur zitieren", `
    <div class="cite">Klaschka, Zuri Nimca (2026). <i>Feldspur</i> (Version 0.6.0) [Software]. Zenodo. https://doi.org/10.5281/zenodo.24289969</div>
    <div class="cell" style="gap:8px;margin-top:10px"><span class="btn sm pri">${ic("copy")}Zitat kopieren</span><span class="btn sm">BibTeX kopieren</span><span class="btn sm">CITATION.cff zeigen</span></div>
    <div class="dsec"><div class="cell" style="justify-content:space-between;gap:12px"><span>Diese DOI gilt für alle Versionen. Die DOI genau der Version 0.6.0 holt Feldspur auf Wunsch von Zenodo.</span><span class="btn sm" title="Fragt einmal bei zenodo.org an. Sonst verbindet sich Feldspur mit nichts.">Versions-DOI abrufen</span></div></div>
    <div class="muted small" style="margin-top:12px">Eine Stelle aus deinem Einsatz zitierst du in der Ausgabe, mit der Montage-ID.</div>`, "");
}

function alleAusgeben() {
  const r = (on, lock, name, st, sz) => `<div class="frow" style="padding:8px 0;grid-template-columns:22px minmax(0,1fr) 90px">${cb(on, lock)}<div><span class="fn">${name}</span> <span class="why">${st}</span></div><span class="sz">${sz}</span></div>`;
  return dlg(600, "Alle Einsätze ausgeben", `
    <div class="muted small">Angehakt ist, was neu geschrieben werden muss. Jeder Einsatz bekommt einen eigenen Unterordner.</div>
    <div style="margin-top:8px">
      ${r(0, 0, "07.09. Wochenmarkt Südstadt", "Ausgabe aktuell, bleibt liegen", "–")}
      ${r(1, 0, "10.09. Vorstandssitzung im Vereinsheim", "noch nicht ausgegeben · 2 Punkte offen", "0,9 GB")}
      ${r(1, 0, "14.09. Wochenmarkt, zweiter Besuch", "Ausgabe veraltet · 10 Punkte offen", "2,5 GB")}
      ${r(0, 1, "19.09. Sommerfest am Alten Hafen", "noch kein Material", "–")}
    </div>
    <div class="dsec"><div class="muted small">Ausgabeordner</div><div class="cell" style="gap:8px;margin-top:3px"><div class="inp" style="flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">~/Forschung/Stadtteilmärkte-Ausgabe</div><span class="btn sm">Ändern…</span></div>
      <div class="muted small" style="margin-top:8px">Es gelten die Vorgaben des Projekts. Offene Punkte halten nichts auf, sie stehen im Begleitprotokoll.</div></div>`,
    `<span class="muted small">2 Einsätze, etwa 3,4 GB, etwa 25 Min.</span><span class="sp" style="flex:1"></span><span class="btn">Abbrechen</span><span class="btn pri">2 Einsätze ausgeben</span>`);
}

function ankerDetail() {
  return fpop("left:770px;bottom:150px;width:360px", `<div class="dh" style="padding:0 0 6px"><span class="h3 cell" style="gap:6px">${ic("anchor")}Anker: A-01 = V-02</span><span class="btn ghost sm" title="Schließen (Esc)">${ic("x")}</span></div>
    <div>Derselbe Moment um <b>10:36:10</b>, über die Tonspur gefunden, auf 0,1 s genau.</div>
    <div class="muted small" style="margin-top:4px">Daraus folgt: Kamera Stativ geht 2:47 vor.</div>
    <div class="cell" style="gap:8px;margin-top:12px;flex-wrap:wrap"><span class="btn sm">${ic("ear")}Anhören</span><span class="btn sm">Fein abgleichen</span><span class="sp" style="flex:1"></span><span class="btn sm" style="color:var(--bad)">Anker löschen <span class="kbd">Entf</span></span></div>
    <div class="muted small" style="margin-top:8px">Ohne Anker gilt die Uhr wieder als nicht abgeglichen. Löschen lässt sich rückgängig machen.</div>`);
}

function importDlg() {
  return dlg(540, "Transkript importieren", `
    <div class="cell" style="gap:10px"><span class="muted">${ic("file")}</span><div><b>C0002_whisper.srt</b><div class="muted small">SubRip, 212 Zeilen, 0:00:04 bis 0:18:51</div></div><span class="sp" style="flex:1"></span><span class="btn sm">Andere Datei…</span></div>
    <div class="form dform" style="margin-top:14px">
      ${fr("Für", `<div class="cell" style="gap:6px"><b class="code cv">V-02</b> C0002.MP4 <span class="muted small">19:04 Min.</span></div>`)}
      ${fr("V-02 hat schon 38 Zeilen", seg(["Dazwischen einordnen", "Meine 38 Zeilen ersetzen…"], 0, "sm"), "Eingeordnet wird nach der Zeit in der Aufnahme. Deine Zeilen bleiben, wie sie sind. Ersetzen fragt vorher nach und lässt sich rückgängig machen.")}
      ${fr("Sprecherkürzel", `<div class="cell" style="gap:8px"><div class="inp" style="width:70px">?</div><span class="muted small">Die Datei nennt keine Sprecher. Du trägst sie beim Durchlesen nach.</span></div>`)}
    </div>
    <div class="note" style="margin:14px 0 0;display:block">Feldspur selbst transkribiert nicht. Importierte Zeilen sind am Rand markiert, bis du sie gelesen hast.</div>`,
    `<span class="link">Welche Formate gehen?</span><span class="sp" style="flex:1"></span><span class="btn">Abbrechen</span><span class="btn pri">212 Zeilen einordnen</span>`);
}

Object.assign(S, {
  einsatzdaten: () => zeitachse() + einsatzdaten(),
  "einsatz-menue": () => leer() + railMenu(),
  "einsatz-geloescht": () => ohneSommerfest(zeitachse()) + `<div class="toast" style="position:fixed">${ic("check")}<span><b>Einsatz „Sommerfest am Alten Hafen“ gelöscht.</b> Er hatte noch kein Material.</span><a>Rückgängig</a></div>`,
  suche: () => textMit() + suche(0),
  "suche-leer": () => uebersicht() + suche(1),
  zeichenerklaerung: () => zeitachse() + zeichen(),
  "uhrzeit-eintragen": () => zeitachse({ tab: "pruefen" }) + uhrzeitDlg(),
  zitieren: () => uebersicht() + zitierenDlg(),
  "alle-ausgeben": () => uebersicht() + alleAusgeben(),
  "anker-detail": () => zeitachse() + ankerDetail(),
  "zeitachse-unsicher": () => zeitachse({ weak: 1 }),
  "zeitachse-tagebuch-zurueck": () => zeitachse({ tab: "tagebuch", back: 1 }),
  "text-import": () => textMit() + importDlg(),
});

// ---------- Runde 4: Hilfe am Ort, Tasten, Leer- und Abschlusszustände ----------
const hilfeMenu = () => `<div class="sheet menu hmenu"><a>Handbuch: Zeitachse, Uhren <span class="muted">öffnet an dieser Stelle</span></a><a>Alle Tasten in diesem Raum <span class="kbd">F1</span></a><a>Zeichenerklärung</a><i></i><a>Wie funktioniert das? <span class="muted">Erklärung am Ort</span></a></div>`;

const wieUhren = () => fpop("right:24px;top:612px;width:460px", `<div class="dh" style="padding:0 0 6px"><span class="h3">So gleichst du die Uhren ab</span><span class="btn ghost sm" title="Einklappen (Esc)">${ic("x")}</span></div>
  <div style="line-height:1.55">Jedes Gerät hat seine eigene Uhr, und keine geht genau. Eine gilt als <b>Referenzuhr</b>, meist der Audiorekorder. Jedes andere Gerät braucht einen <b>Anker</b>: einen Moment, der in zwei Quellen vorkommt, etwa ein Klatschen oder ein Satz.</div>
  <div style="line-height:1.55;margin-top:8px">Haben beide Geräte Ton, schlägt Feldspur den Anker vor und du hörst nach. Ohne Ton zeigst du den Moment selbst. Fertig ist die Aufgabe, wenn bei jedem Gerät eine Abweichung steht oder „Uhr stimmt“.</div>
  <div class="cell" style="gap:12px;margin-top:10px;border-top:1px solid var(--line);padding-top:8px"><span class="link">Im Handbuch weiterlesen</span><span class="link">Am Beispielprojekt üben</span></div>`, "wie");

function tasten() {
  const k = (keys, t) => `<div class="kl"><span>${keys.split("|").map((x) => `<span class="kbd">${x}</span>`).join(" ")}</span><span>${t}</span></div>`;
  return dlg(760, `Alle Tasten: Zeitachse`, `
    <div class="kcols"><div>
      <div class="h4">In diesem Raum</div>
      ${k("Leertaste", "Abspielen, Anhalten")}
      ${k("←|→", "1 s zurück, vor. Mit Umschalt 10 s")}
      ${k("G", "Zu einer Uhrzeit springen, etwa 1432, dann Enter")}
      ${k("+|−", "Zeitachse vergrößern, verkleinern")}
      ${k("1|2|3", "Aufgabe: Uhren, Tagebuch, Zu entscheiden")}
      <div class="h4" style="margin-top:12px">Uhren</div>
      ${k("Enter", "Vorschlag übernehmen")}
      ${k("H", "Vorschlag anhören")}
      ${k("A", "Anker setzen")}
      <div class="h4" style="margin-top:12px">Tagebuch</div>
      ${k("L", "Lupe")}
      ${k("Bild ↑|Bild ↓", "Vorige, nächste Scanseite")}
      <div class="h4" style="margin-top:12px">Zu entscheiden</div>
      ${k("N|Umschalt N", "Nächster, voriger Punkt")}
      ${k("Strg Enter", "Festhalten und weiter")}
    </div><div>
      <div class="h4">Überall</div>
      ${k("Strg 1|…|Strg 5", "Material, Zeitachse, Transkription, Vorschau, Ausgabe")}
      ${k("Strg 0", "Übersicht")}
      ${k("Strg K", "Suchen")}
      ${k("F6", "Liste „Offen“")}
      ${k("Strg Z|Strg Umschalt Z", "Rückgängig, Wiederholen")}
      ${k("Strg Umschalt N", "Neuer Einsatz")}
      ${k("F1", "Diese Übersicht")}
      ${k("Esc", "Schließt, was gerade offen ist. Beim Schreiben: Abspielen, Anhalten")}
      <div class="note" style="margin:14px 0 0;display:block;font-size:13px">Buchstabentasten gelten, solange du nicht in einem Feld schreibst. <b>Strg Enter</b> heißt überall „festhalten und weiter“.</div>
    </div></div>`,
    `<span class="link">Tastenkürzel-Spickblatt drucken</span><span class="sp" style="flex:1"></span><span class="muted small">Tab und Umschalt Tab gehen durch alle Bedienelemente.</span>`);
}

const beispiel = (h) => h.replace("</small>Stadtteilmärkte</div>", "</small>Beispiel (Kopie)</div>").replace("</header>", `</header><div class="saveband bsp"><span><b>Das ist das Beispielprojekt.</b> So sieht ein Einsatz aus, wenn alles auf einer Zeitachse liegt. In der Zeitachse sind mit Absicht einige Punkte offen, dort kannst du üben.</span><span style="flex:1"></span><span class="btn sm">Eigenes Projekt anlegen…</span><span class="btn ghost sm" title="Hinweis schließen">${ic("x")}</span></div>`);

const offenLeer = () => `<div class="open sheet">
    <div class="serif" style="font-size:20px;font-weight:600">Nichts offen.</div>
    <div style="margin-top:6px;color:var(--ink-2)">Alle Originale liegen an ihrem Ort, jede Uhr ist abgeglichen, jede Scanseite eingeordnet, jeder Punkt entschieden.</div>
    <div class="cell" style="gap:8px;margin-top:12px"><span class="btn sm pri">Zur Ausgabe ${ic("arrow")}</span><span class="muted small">Mitschreiben und Abtippen zählt diese Liste nicht.</span></div>
    <div class="grp">Deine Notizen · zählen nicht mit</div>
    <div class="li">${cb(0)}<span>A-01 ab 12:30 noch mitschreiben, Gespräch am Brunnen</span><span class="link go">Öffnen</span></div>
    <div class="li">${cb(0)}<span>T-02 S. 3: Name unleserlich, nachfragen</span><span class="link go">Öffnen</span></div>
  </div>`;

function startLeer() {
  const h = start();
  const i = h.indexOf('<div class="sheet" style="margin-top:28px">'), j = h.indexOf('<div class="muted small" style="margin-top:14px">Lässt sich');
  return h.slice(0, i) + `<div class="sheet" style="margin-top:28px;padding:18px 20px"><div class="serif" style="font-size:18px;font-weight:600">Noch kein Projekt geöffnet.</div><div style="margin-top:6px;color:var(--ink-2);max-width:60ch">Ein Projekt ist eine Datei, die alle Einsätze einer Forschung zusammenhält. Ein Einsatz ist ein Aufenthalt im Feld mit allem, was dabei entstanden ist. Deine Aufnahmen bleiben, wo sie liegen.</div></div>` + h.slice(j);
}

Object.assign(S, {
  "hilfe-menue": () => zeitachse() + hilfeMenu(),
  "zeitachse-hilfe": () => zeitachse() + wieUhren(),
  tasten: () => zeitachse() + tasten(),
  "vorschau-beispiel": () => beispiel(vorschau()),
  "offen-leer": () => zeitachse({ open: 1, fin: 1 }).replace(offen(), offenLeer()).replace(/<span class="btn sm[^"]*"[^>]*><svg[^>]*>(?:(?!<\/svg>).)*<\/svg>\d+ offen<\/span>/, `<span class="btn sm" style="color:var(--good)">${ic("check")}Nichts offen</span>`),
  "speichern-wieder": () => textMit({ save: 1 }).replace(/<div class="saveband">[\s\S]*?<\/div>/, `<div class="saveband gut">${ic("check")}<span><b>Wieder gespeichert.</b> Das Laufwerk ist wieder erreichbar. Deine 4 Änderungen stehen seit 14:31 in der Projektdatei.</span><span style="flex:1"></span><span class="btn sm">Jetzt sichern</span><span class="btn ghost sm" title="Hinweis schließen">${ic("x")}</span></div>`),
  "text-abgetippt": () => textTag().replace(/<div class="f2next">[\s\S]*?<\/div>/, `<div class="f2next" style="align-items:baseline"><b class="serif" style="font-size:16px">Das Tagebuch ist abgetippt.</b><span class="muted">9 Einträge stehen im Einsatztranskript, 7 mit Text, 2 als Scan.</span></div>`).replace(/Nächster Eintrag/, "Fertig").replace('class="btn sm nxt "', 'class="btn sm nxt pri"'),
  "start-leer": startLeer,
});

// ---------- Runde 5: Uhrentabelle, Ausgabe ----------
const uhrMenu = () => `<div class="sheet menu umenu"><a>Mit A-01 anhören</a><a>Fein abgleichen…</a><a>Anker ansehen oder löschen…</a><a>Abweichung von Hand ändern</a><i></i><a>Als Referenzuhr nehmen <span class="muted">rechnet alle neu</span></a></div>`;
Object.assign(S, {
  "zeitachse-uhr-menue": () => zeitachse() + uhrMenu(),
  "zeitachse-abweichung": () => zeitachse({ edit: 1 }),
  "ordner-nur-text": () => ordner({ textonly: 1 }).replace("<br>Uhr von Kamera Stativ (2:47 vor statt 2:45)", "").replace('FS-53SQ-<span style="color:var(--accent)">NM6H-MSXX</span>', 'FS-53SQ-KK2P-<span style="color:var(--accent)">MSXX</span>').replace(/Bisher FS-53SQ-KK2P-9RTA\. [^<]*/, "Bisher FS-53SQ-KK2P-9RTA. Nur Text hat sich geändert, also nur der dritte Block. 5 von 8 Dateien werden neu geschrieben, das Montagevideo bleibt liegen. Dauert etwa 1 Minute.").replace('In anderen Ordner ausgeben…</span></div>', 'In anderen Ordner ausgeben…</span><span class="link small" style="align-self:center" title="Schreibt auch das Montagevideo neu, etwa 19 Minuten">Trotzdem alles neu schreiben</span></div>'),
  "ordner-ohne-video": () => ordner({ first: 1, novid: 1 }).replace("Dauert etwa 20 Minuten, vor allem wegen des Montagevideos. Du kannst währenddessen weiterarbeiten.", "Ohne Montagevideo dauert es etwa 1 Minute. Den Viewer gibt es dann nicht: Wer mitlesen soll, braucht MAXQDA oder Word.").replace('<span class="sz">2,4 MB</span>', '<span class="sz"></span>'),
});
document.body.innerHTML = S[screen]();
