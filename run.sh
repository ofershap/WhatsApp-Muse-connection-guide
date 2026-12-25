#!/usr/bin/env bash
# מפעיל את השרת אם הוא לא רץ. בטוח להריץ שוב ושוב, למשל מכלב שמירה.
cd "$(dirname "$0")"
mkdir -p data
if [ -f data/server.pid ] && kill -0 "$(cat data/server.pid)" 2>/dev/null; then exit 0; fi
nohup node server.mjs >> data/server.log 2>&1 &
echo $! > data/server.pid

