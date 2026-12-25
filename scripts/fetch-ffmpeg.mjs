/**
 * Fetches the LGPL version of ffmpeg/ffprobe for the installer to
 * apps/desktop/vendor/ffmpeg/<platform>-<arch>/.
 *
 * Windows and Linux: finished LGPL builds by BtbN (github.com/BtbN/FFmpeg-Builds),
 * checksum against their checksums.sha256. macOS: there are no LGPL builds for it,
 * so scripts/build-ffmpeg-macos.sh builds from source (in CI on macOS).
 *
 *   node scripts/fetch-ffmpeg.mjs            for your own platform
 *   FFMPEG_LINE=8.1 …                        release line (default 8.1)
 *
 * From there `scripts/package-desktop.mjs` packs the programs into the package (resources/bin). In which order the
 * app looks for its ffmpeg (environment variable, bundled, in the path) is in `apps/desktop/src/main/tools.ts`.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkFFmpeg } from "./check-ffmpeg.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const line = process.env.FFMPEG_LINE ?? "8.1";
const platform = process.env.npm_config_platform ?? process.platform;
const arch = process.env.npm_config_arch ?? process.arch;
const out = join(root, "apps", "desktop", "vendor", "ffmpeg", `${platform}-${arch}`);

/** Aborts if the build lacks something the app needs (see check-ffmpeg.mjs). */
function verify() {
  const problems = checkFFmpeg(join(out, platform === "win32" ? "ffmpeg.exe" : "ffmpeg"));
  if (problems.length) throw new Error(`ffmpeg in ${out} is not sufficient:\n- ${problems.join("\n- ")}`);
}

/**
 * SHA-256 of the source archives from ffmpeg.org from which the macOS build is made. A release archive never changes;
 * if the checksum does not match, something is wrong with the download. New line: enter the checksum here (it is in the
 * BUILD.txt of a build and on ffmpeg.org next to the archive).
 */
const MACOS_SOURCE_SHA256 = {
  8.1: "b072aed6871998cce9b36e7774033105ca29e33632be5b6347f3206898e0756a",
};

if (platform === "darwin") {
  const expected = MACOS_SOURCE_SHA256[line];
  if (!expected) throw new Error(`No checksum of the source archive is stored for ffmpeg ${line}`);
  execFileSync("bash", [join(root, "scripts", "build-ffmpeg-macos.sh"), line, out], { stdio: "inherit" });
  const actual = /^SHA-256: ([0-9a-f]{64})$/m.exec(readFileSync(join(out, "BUILD.txt"), "utf8"))?.[1];
  if (actual !== expected) {
    rmSync(out, { recursive: true, force: true });
    throw new Error(`Source archive of ffmpeg ${line}: checksum ${actual ?? "missing"} instead of ${expected}`);
  }
  verify();
  process.exit(0);
}

const targets = {
  "linux-x64": "linux64",
  "linux-arm64": "linuxarm64",
  "win32-x64": "win64",
  "win32-arm64": "winarm64",
};
const target = targets[`${platform}-${arch}`];
if (!target) throw new Error(`No LGPL builds for ${platform}-${arch}`);
const ext = platform === "win32" ? "zip" : "tar.xz";
const asset = `ffmpeg-n${line}-latest-${target}-lgpl-${line}.${ext}`;
const base = "https://github.com/BtbN/FFmpeg-Builds/releases/download/latest";

const get = async (url) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
};

const sums = (await get(`${base}/checksums.sha256`)).toString("utf8");
const expected = sums
  .split("\n")
  .map((line) => line.trim().split(/\s+/))
  .find(([, name]) => name === asset)?.[0];
if (!expected) throw new Error(`${asset} is not in checksums.sha256`);

console.log(`Downloading ${asset} …`);
const data = await get(`${base}/${asset}`);
const actual = createHash("sha256").update(data).digest("hex");
if (actual !== expected) throw new Error(`Checksum does not match: ${actual} instead of ${expected}`);

const work = mkdtempSync(join(tmpdir(), "feldspur-ffmpeg-"));
try {
  const archive = join(work, asset);
  writeFileSync(archive, data);
  // On Windows use the bundled bsdtar: it unpacks zip too. The GNU tar from Git Bash
  // cannot do zip and takes “C:” for a remote computer.
  const tar = platform === "win32" ? join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe") : "tar";
  execFileSync(tar, ["-xf", archive, "-C", work], { stdio: "inherit" });
  const folder = readdirSync(work)
    .map((name) => join(work, name))
    .find((path) => statSync(path).isDirectory());
  if (!folder) throw new Error("Archive without folder");
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const exe = platform === "win32" ? ".exe" : "";
  for (const tool of ["ffmpeg", "ffprobe"]) cpSync(join(folder, "bin", `${tool}${exe}`), join(out, `${tool}${exe}`));
  const license = ["LICENSE.txt", "LICENSE"].map((name) => join(folder, name)).find((path) => existsSync(path));
  if (license) cpSync(license, join(out, "LICENSE.txt"));
  const version = execFileSync(join(out, `ffmpeg${exe}`), ["-hide_banner", "-version"]).toString("utf8");
  if (/--enable-gpl|--enable-nonfree/.test(version)) throw new Error("This build is not LGPL");
  writeFileSync(join(out, "BUILD.txt"), `Source: ${base}/${asset}\nSHA-256: ${actual}\n\n${version}`);
  console.log(`ffmpeg/ffprobe (LGPL) → ${out}`);
  console.log(version.split("\n")[0]);
  verify();
} finally {
  rmSync(work, { recursive: true, force: true });
}
