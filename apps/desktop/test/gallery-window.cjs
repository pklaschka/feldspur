/**
 * Hauptprozess für den Prüflauf der Zustandsgalerie (`gallery.a11y.ts`): öffnet ein Fenster mit der gebauten
 * Galerie und sonst nichts. So läuft die Prüfung in derselben Chromium-Fassung wie die App, ohne deren
 * Hauptprozess; die Galerie braucht ihn nicht, weil sie mit einer Attrappe arbeitet.
 */
const { app, BrowserWindow } = require("electron");
const { join } = require("node:path");

app.whenReady().then(() => {
  const window = new BrowserWindow({ width: 1280, height: 800, show: false });
  void window.loadFile(join(__dirname, "../out/gallery/gallery.html"));
});
app.on("window-all-closed", () => app.quit());
