#!/usr/bin/env bash
# Builds dist/tasker-<version>.zip: the app files with the version stamped in,
# plus the README, setup guide and license. Run: npm run release
set -euo pipefail
cd "$(dirname "$0")/.."
VERSION="${1:-$(node -p "require('./package.json').version")}"
VERSION="${VERSION#v}"
OUT="dist/tasker-${VERSION}"
rm -rf "$OUT" "$OUT.zip"
mkdir -p "$OUT/app" "$OUT/docs"
sed "s/<meta name=\"tasker-version\" content=\"dev\">/<meta name=\"tasker-version\" content=\"${VERSION}\">/" app/index.html > "$OUT/app/index.html"
grep -q "content=\"${VERSION}\"" "$OUT/app/index.html" || { echo "version stamp failed" >&2; exit 1; }
cp app/engine.js "$OUT/app/"
cp README.md LICENSE "$OUT/"
cp docs/SETUP.md "$OUT/docs/"
echo "$VERSION" > "$OUT/VERSION"
(cd dist && zip -qr "tasker-${VERSION}.zip" "tasker-${VERSION}")
echo "dist/tasker-${VERSION}.zip"
