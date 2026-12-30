/**
 * Builds the desktop app's installer with electron-builder.
 *
 * Prerequisites (for the target platform):
 *   vp run @feldspur/desktop#build            app built into apps/desktop/out
 *   vp run @feldspur/desktop#native           provide better-sqlite3
 *   node scripts/fetch-ffmpeg.mjs             ffmpeg/ffprobe (LGPL)
 *
 *   node scripts/package-desktop.mjs [--dir]  --dir: unpacked only, without installer
 *
 * FELDSPUR_VERSION overrides the version from package.json (trial run of the release workflow).
 *
 * The package contains no node_modules: main and preload process are fully bundled
 * (incl. better-sqlite3), the native library and FFmpeg lie under resources/.
 *
 * Runs in the package workflow (.github/workflows/package.yml), which the release workflow also calls. Result:
 * apps/desktop/release/dist.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { getMacDocumentTypeEntries, PROJECT_ICON_FILE } from "./mac-document-type.mjs";
import { MAC_APP_LANGUAGES, getMacLanguageEntries } from "./mac-language.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const desktop = join(root, "apps", "desktop");
const require = createRequire(join(desktop, "package.json"));
const { build, Platform } = require("electron-builder");

const platform = process.env.npm_config_platform ?? process.platform;
const arch = process.env.npm_config_arch ?? process.arch;
const key = `${platform}-${arch}`;
const exe = platform === "win32" ? ".exe" : "";
const isUnpackedOnly = process.argv.includes("--dir");

const rootPkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const version = process.env.FELDSPUR_VERSION || rootPkg.version;
const electronVersion = require("electron/package.json").version;

/** How hard electron-builder compresses the packages: "store" (not at all) for test builds, otherwise its default. */
const PACKAGE_COMPRESSION = process.env.FELDSPUR_PACKAGE_COMPRESSION === "store" ? "store" : "normal";

const association = { ext: "feldspur", name: "Feldspur-Projekt", description: "Feldspur-Projekt", role: "Editor" };

requirePrerequisite(join(desktop, "out", "main", "main.cjs"), "vp run @feldspur/desktop#build");
const binding = requirePrerequisite(
  join(desktop, "native", key, "better_sqlite3.node"),
  "vp run @feldspur/desktop#native",
);
const ffmpegFolder = join(desktop, "vendor", "ffmpeg", key);
for (const tool of ["ffmpeg", "ffprobe"])
  requirePrerequisite(join(ffmpegFolder, `${tool}${exe}`), "node scripts/fetch-ffmpeg.mjs");

const release = join(desktop, "release");
const stage = join(release, "stage");
const res = join(release, "resources");
rmSync(release, { recursive: true, force: true });

// App: only the built code and a slim package.json.
cpSync(join(desktop, "out"), join(stage, "out"), { recursive: true });
writeFileSync(
  join(stage, "package.json"),
  JSON.stringify(
    {
      name: "feldspur",
      productName: "Feldspur",
      version,
      description: rootPkg.description,
      main: "out/main/main.cjs",
      license: rootPkg.license,
      author: "Zuri Nimca Klaschka",
    },
    null,
    2,
  ),
);

// Resources next to the app: native library, FFmpeg, licenses, app icon.
mkdirSync(join(res, "native"), { recursive: true });
cpSync(binding, join(res, "native", "better_sqlite3.node"));
mkdirSync(join(res, "bin"), { recursive: true });
for (const tool of ["ffmpeg", "ffprobe"])
  cpSync(join(ffmpegFolder, `${tool}${exe}`), join(res, "bin", `${tool}${exe}`));
mkdirSync(join(res, "licenses"), { recursive: true });
for (const [from, to] of [
  ["LICENSE.txt", "FFmpeg-LICENSE.txt"],
  ["BUILD.txt", "FFmpeg-BUILD.txt"],
]) {
  if (existsSync(join(ffmpegFolder, from))) cpSync(join(ffmpegFolder, from), join(res, "licenses", to));
}
cpSync(join(root, "packaging", "THIRD-PARTY.md"), join(res, "licenses", "THIRD-PARTY.md"));
// Feldspur itself: EUPL-1.2, English and German language versions (both equally binding).
cpSync(join(root, "LICENSE"), join(res, "licenses", "Feldspur-LICENSE.txt"));
cpSync(join(root, "LIZENZ"), join(res, "licenses", "Feldspur-LIZENZ.txt"));
const icon = join(root, "packaging", "icon.png");
cpSync(icon, join(res, "icon.png"));
if (platform === "darwin") cpSync(join(root, "packaging", PROJECT_ICON_FILE), join(res, PROJECT_ICON_FILE));

const targets = {
  darwin: Platform.MAC.createTarget(isUnpackedOnly ? "dir" : ["dmg", "zip"]),
  win32: Platform.WINDOWS.createTarget(isUnpackedOnly ? "dir" : ["nsis"]),
  linux: Platform.LINUX.createTarget(isUnpackedOnly ? "dir" : ["AppImage", "tar.gz"]),
}[platform];
if (!targets) throw new Error(`Unbekannte Plattform ${platform}`);

const files = await build({
  targets,
  publish: "never",
  projectDir: stage,
  config: {
    appId: "app.feldspur.desktop",
    productName: "Feldspur",
    copyright: "© 2026 Zuri Nimca Klaschka, lizenziert unter der EUPL-1.2",
    electronVersion,
    directories: { output: join(release, "dist") },
    files: ["out/**/*", "package.json"],
    asar: true,
    // Test builds in pull requests pack without compressing (FELDSPUR_PACKAGE_COMPRESSION=store): compressing the
    // tar.gz alone took four and a half of the five minutes on Linux. Releases keep electron-builder's default.
    compression: PACKAGE_COMPRESSION,
    npmRebuild: false,
    nodeGypRebuild: false,
    extraResources: [{ from: res, to: ".", filter: ["**/*"] }],
    // Double-clicking a project file opens Feldspur, with its own file icon (packaging/file-icon.svg).
    // The icon needs its own format per system, so the associations are under mac, win and linux.
    artifactName: "Feldspur-${version}-${os}-${arch}.${ext}",
    // From the 1024 PNG electron-builder creates .icns (macOS) and .ico (Windows).
    icon,
    mac: {
      category: "public.app-category.education",
      // No signature yet: macOS asks on first launch (“Open Anyway”).
      identity: null,
      // Document type with its own type (UTI) instead of fileAssociations, otherwise Finder shows no icon
      // (issue #165, see scripts/mac-document-type.mjs). The icon comes along via extraResources.
      // The package names the app's own languages, whatever language macOS runs in (see scripts/mac-language.mjs).
      extendInfo: { ...getMacDocumentTypeEntries(), ...getMacLanguageEntries() },
      electronLanguages: MAC_APP_LANGUAGES,
    },
    win: { fileAssociations: [{ ...association, icon: join(root, "packaging", "file-icon.ico") }] },
    nsis: { oneClick: false, perMachine: false, allowToChangeInstallationDirectory: true },
    linux: {
      category: "Science",
      maintainer: "Zuri Nimca Klaschka",
      icon,
      fileAssociations: [{ ...association, mimeType: "application/x-feldspur" }],
    },
  },
});
console.log(files.map((file) => `→ ${file}`).join("\n"));

// If a prerequisite is missing, the script aborts with the command that provides it.
function requirePrerequisite(path, hint) {
  if (!existsSync(path)) throw new Error(`Missing: ${path}\n→ ${hint}`);
  return path;
}
