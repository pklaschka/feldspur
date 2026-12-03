/**
 * Main process for the state gallery check run (`gallery.a11y.ts`): opens a window with the built gallery and nothing
 * else. That way the check runs in the same Chromium version as the app, without its main process; the gallery does not
 * need it because it works with a stand-in.
 */
const { app, BrowserWindow } = require("electron");
const { join } = require("node:path");

app.whenReady().then(() => {
  const window = new BrowserWindow({ width: 1280, height: 800, show: false });
  void window.loadFile(join(__dirname, "../out/gallery/gallery.html"));
});
app.on("window-all-closed", () => app.quit());
