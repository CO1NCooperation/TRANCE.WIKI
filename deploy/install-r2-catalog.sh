#!/bin/bash
set -euo pipefail

release=$(cd -- "$(dirname -- "$0")/.." && pwd)
app=/opt/trance-wiki-r2
site=/var/www/html/trance-wiki
config=/etc/nginx/sites-available/default
include='include /etc/nginx/snippets/trance-wiki-r2.conf;'
test -f "$site/catalog.js"
test -f "$config"
test -s /etc/trance-wiki-r2.env
node_path=$(command -v node)
npm_path=$(command -v npm)

install -d -m 0755 "$app/bin"
if ! cmp -s "$node_path" "$app/bin/node"; then
  install -m 0755 "$node_path" "$app/bin/node"
fi
install -m 0644 "$release"/{public-catalog.mjs,storage.mjs,package.json} "$app/"
if [[ -f "$release/package-lock.json" ]]; then
  install -m 0644 "$release/package-lock.json" "$app/"
  "$npm_path" --prefix "$app" ci --omit=dev --no-audit --no-fund
else
  "$npm_path" --prefix "$app" install --omit=dev --no-audit --no-fund
fi
install -m 0644 "$release/deploy/trance-wiki-catalog.service" /etc/systemd/system/
systemctl daemon-reload
systemctl restart trance-wiki-catalog.service
curl --retry 4 --retry-all-errors --retry-delay 1 --max-time 10 -fsS \
  http://127.0.0.1:8792/trance-wiki/api/catalog |
  python3 -c 'import json,sys; rows=json.load(sys.stdin); assert any("blackHoleResearch" in x for x in rows); print("Verified R2 catalog:", len(rows))'

install -m 0644 "$release/deploy/trance-wiki-r2.nginx.conf" /etc/nginx/snippets/trance-wiki-r2.conf
if ! grep -Fq "$include" "$config"; then
  backup=$(mktemp /etc/nginx/default.before-trance-wiki.XXXXXX)
  cp -p "$config" "$backup"
  python3 - "$config" "$include" <<'PY'
import sys
from pathlib import Path
cfg = Path(sys.argv[1])
text = cfg.read_text()
marker = "\tserver_name _;"
if text.count(marker) != 1:
    raise SystemExit("Could not identify the default Nginx server")
cfg.write_text(text.replace(marker, marker + "\n\t" + sys.argv[2], 1))
PY
  if ! nginx -t || ! systemctl reload nginx; then
    cp -p "$backup" "$config"
    nginx -t && systemctl reload nginx
    exit 1
  fi
else
  nginx -t
  systemctl reload nginx
fi
if ! cmp -s "$release/dist/catalog.js" "$site/catalog.js"; then
  cp -p "$site/catalog.js" "$(mktemp "$app/catalog.js.before.XXXXXX")"
  install -m 0644 "$release/dist/catalog.js" "$site/catalog.js.next"
  mv -f "$site/catalog.js.next" "$site/catalog.js"
fi
systemctl enable trance-wiki-catalog.service
