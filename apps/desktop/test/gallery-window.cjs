/**
 * Main process for the state gallery check run (`gallery.a11y.ts`): opens windows with the built gallery and nothing
 * else. That way the check runs in the same Chromium version as the app, without its main process; the gallery does not
 * need it because it works with a stand-in. `FELDSPUR_GALLERY_WINDOWS` says how many windows check side by side
 * (default 1).
 */
const { app, BrowserWindow } = require("electron");
const { join } = require("node:path");

app.whenReady().then(() => {
  const count = Math.max(1, Number(process.env.FELDSPUR_GALLERY_WINDOWS) || 1);
  for (let i = 0; i < count; i++) {
    const window = new BrowserWindow({ width: 1280, height: 800, show: false });
    void window.loadFile(join(__dirname, "../out/gallery/gallery.html"));
  }
});
app.on("window-all-closed", () => app.quit());
