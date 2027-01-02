#!/usr/bin/env bash
# Open each page of the built app on demo data and take a screenshot.
# Usage: scripts/capture-pages.sh <output folder>
set -euo pipefail
cd "$(dirname "$0")/.."
out="$1"
mkdir -p "$out"
TRACKER_DATA_DIR="$(mktemp -d)"
export TRACKER_DATA_DIR

show() { # show <section> <image name>
  "dist/Expenses Tracker.app/Contents/MacOS/ExpensesTracker" -section "$1" &
  local pid=$!
  sleep 5
  screencapture -x "$out/$2.png"
  kill -0 "$pid"
  kill "$pid"
  wait "$pid" || true
}

show home empty
sqlite3 "$TRACKER_DATA_DIR/expenses.db" < scripts/demo.sql
for section in home transactions budgets recurring stats recap netWorth accounts transfers investments gazette categories bankImport data; do show "$section" "$section"; done
