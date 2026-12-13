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

