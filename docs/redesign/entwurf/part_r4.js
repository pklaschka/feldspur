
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
