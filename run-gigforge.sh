#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
URL="http://127.0.0.1:4321"

if command -v open >/dev/null 2>&1; then
  (sleep 1 && open "$URL") &
elif command -v xdg-open >/dev/null 2>&1; then
  (sleep 1 && xdg-open "$URL") &
fi

if command -v node >/dev/null 2>&1; then
  exec node ./desktop-tool/server.mjs
elif command -v python3 >/dev/null 2>&1; then
  exec python3 ./desktop-tool/server.py
else
  echo "Please install Node.js or Python 3, or open desktop-tool/index.html directly in your browser."
  exit 1
fi
