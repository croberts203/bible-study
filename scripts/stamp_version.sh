#!/usr/bin/env bash
# Stamp every deploy with the commit id so browsers always load the new files:
# the service-worker cache name, the ?v= on the page's script and style tags,
# every module import, and the data-file cache-buster in app.js.
set -euo pipefail
V="${1:-${GITHUB_SHA:-local}}"; V="${V:0:8}"
cd "$(dirname "$0")/../site/app"
sed -i -E "s/^const VERSION = \"[^\"]*\";/const VERSION = \"b$V\";/" sw.js
sed -i -E "s/\?v=[0-9A-Za-z]+\"/?v=$V\"/g" index.html
sed -i -E "s/^const BUILD = \"dev\";/const BUILD = \"$V\";/" app.js
for f in *.js; do sed -i -E "s#(from \"\./[A-Za-z0-9_-]+\.js)\"#\1?v=$V\"#g" "$f"; done
grep -q "VERSION = \"b$V\"" sw.js && grep -q "BUILD = \"$V\"" app.js && grep -q "app.js?v=$V" index.html
echo "Stamped version $V"
