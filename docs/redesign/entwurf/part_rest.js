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
