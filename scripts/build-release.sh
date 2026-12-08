#!/usr/bin/env bash
# Builds dist/tasker-<version>.zip: the app files with the version stamped in,
# plus the README, setup guide and license.
#   npm run release                  local build, version "dev"
#   bash scripts/build-release.sh 2026.12.04.1   what the Release workflow runs
# Versions are calendar versions (YYYY.MM.DD.N), computed by the Release
# workflow from the existing release tags, not stored in the sources.
set -euo pipefail
cd "$(dirname "$0")/.."
VERSION="${1:-dev}"
VERSION="${VERSION#v}"
OUT="dist/tasker-${VERSION}"
rm -rf "$OUT" "$OUT.zip"
mkdir -p "$OUT/app" "$OUT/docs"
sed "s/<meta name=\"tasker-version\" content=\"dev\">/<meta name=\"tasker-version\" content=\"${VERSION}\">/" app/index.html > "$OUT/app/index.html"
grep -q "content=\"${VERSION}\"" "$OUT/app/index.html" || { echo "version stamp failed" >&2; exit 1; }
cp app/engine.js app/google.js app/agent.js "$OUT/app/"
cp README.md LICENSE "$OUT/"
cp docs/SETUP.md docs/GUIDE.md docs/ARCHITECTURE.md docs/DEVELOPMENT.md docs/AGENT-ACCESS.md docs/AGENT-TOOLS.md docs/llms.txt "$OUT/docs/"
cp -R docs/images "$OUT/docs/"
echo "$VERSION" > "$OUT/VERSION"
(cd dist && zip -qr "tasker-${VERSION}.zip" "tasker-${VERSION}")
echo "dist/tasker-${VERSION}.zip"
