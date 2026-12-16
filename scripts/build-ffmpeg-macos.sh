#!/usr/bin/env bash
# Builds ffmpeg/ffprobe as an LGPL build from the official sources (macOS).
# Only built-in codecs plus Apple's VideoToolbox/AudioToolbox and the zlib from the
# macOS SDK; no GPL parts, no libraries from Homebrew (--disable-autodetect).
#
#   scripts/build-ffmpeg-macos.sh <release line, e.g. 8.1> <target folder>
#
# Called by scripts/fetch-ffmpeg.mjs (locally and in the packaging workflow .github/workflows/package.yml), not by
# hand. Puts the licence (LICENSE.txt) and a record of the build (BUILD.txt: source, SHA-256 of the source archive,
# configuration) next to ffmpeg and ffprobe; fetch-ffmpeg.mjs compares this checksum with the one it keeps.
set -euo pipefail

line="$1"
out="$2"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

url="https://ffmpeg.org/releases/ffmpeg-${line}.tar.xz"
echo "Downloading $url …"
curl -fsSL "$url" -o "$work/src.tar.xz"
shasum -a 256 "$work/src.tar.xz" | tee "$work/sha256.txt"
tar -xf "$work/src.tar.xz" -C "$work"
cd "$work/ffmpeg-${line}"

# nasm only speeds up x86; not needed on Apple Silicon.
config=(
  --prefix="$work/install"
  --disable-gpl --disable-nonfree --disable-version3
  --disable-autodetect
  # Switch on zlib (zlib licence, part of macOS) explicitly: --disable-autodetect would switch
  # it off, and without zlib the PNG and TIFF decoders are missing. The overlays in the
  # montage video are PNG images; the export failed on them.
  --enable-zlib
  --enable-videotoolbox --enable-audiotoolbox
  --disable-ffplay --disable-doc --disable-debug
  --disable-network
  --enable-static --disable-shared
  --extra-cflags="-mmacosx-version-min=12.0" --extra-ldflags="-mmacosx-version-min=12.0"
)
if [[ "$(uname -m)" == "x86_64" ]] && ! command -v nasm >/dev/null; then config+=(--disable-x86asm); fi

./configure "${config[@]}"
make -j"$(sysctl -n hw.ncpu)"

rm -rf "$out"
mkdir -p "$out"
cp ffmpeg ffprobe "$out/"
cp COPYING.LGPLv2.1 "$out/LICENSE.txt"
# Safeguard: the version line names the configuration. If it said GPL or nonfree, the build must not go into the package.
version="$("$out/ffmpeg" -hide_banner -version)"
if grep -qE -- "--enable-gpl|--enable-nonfree" <<<"$version"; then
  echo "Build is not LGPL" >&2
  exit 1
fi
{
  echo "Source: $url"
  echo "SHA-256: $(cut -d' ' -f1 "$work/sha256.txt")"
  echo
  echo "$version"
} > "$out/BUILD.txt"
echo "ffmpeg/ffprobe (LGPL) → $out"
