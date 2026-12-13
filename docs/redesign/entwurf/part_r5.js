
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
