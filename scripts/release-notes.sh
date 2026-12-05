#!/usr/bin/env bash
# Release notes from the commit messages since the previous release:
#   scripts/release-notes.sh <previous tag or ""> <new tag>
# The commits from the previous tag to the new tag, or to HEAD while the new tag doesn't exist yet
# (as in the release workflow, which makes the tag with the release).
# Commits that change the app (app/) come first, then documentation and development. Each is its
# subject line, with the message body below it; the Co-Authored-By and Claude-Session lines are left
# out, and so are merge commits.
set -euo pipefail
PREV=${1:-}
NEW=${2:-}
END=HEAD
if [ -n "$NEW" ] && git rev-parse -q --verify "refs/tags/$NEW" >/dev/null; then END=$NEW; fi
RANGE=${PREV:+$PREV..}$END

section() {   # $1 = title, $2 = "app" or "other"
  local out=""
  while read -r sha; do
    [ -n "$sha" ] || continue
    if git diff-tree --no-commit-id --name-only -r "$sha" | grep -q '^app/'; then kind=app; else kind=other; fi
    [ "$kind" = "$2" ] || continue
    subject=$(git log -1 --format=%s "$sha")
    body=$(git log -1 --format=%b "$sha" | grep -vE '^(Co-Authored-By|Claude-Session|Signed-off-by):' | sed -e :a -e '/^\n*$/{$d;N;ba' -e '}')
    out+="- **${subject}**"$'\n'
    if [ -n "$body" ]; then
      # Indented under the bullet; blank lines kept as paragraph breaks.
      out+=$(printf '%s\n' "$body" | sed -e 's/^/  /' -e 's/^  $//')$'\n'
    fi
  done < <(git log --no-merges --reverse --format=%H "$RANGE")
  [ -n "$out" ] && printf '## %s\n\n%s\n' "$1" "$out"
  return 0
}

section "Changes to the app" app
section "Documentation and development" other
if [ -n "$PREV" ] && [ -n "$NEW" ]; then
  echo "All commits: https://github.com/${GITHUB_REPOSITORY:-klaushofrichter/tasker}/compare/${PREV}...${NEW}"
fi
