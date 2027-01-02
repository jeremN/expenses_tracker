#!/usr/bin/env bash
# Build "Expenses Tracker.app" into dist/. Needs Xcode or its command line tools.
# Usage: scripts/build-app.sh [--install]   (--install copies it to /Applications)
set -euo pipefail
cd "$(dirname "$0")/.."

swift build -c release --product ExpensesTracker
app="dist/Expenses Tracker.app"
rm -rf "$app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
cp "$(swift build -c release --show-bin-path)/ExpensesTracker" "$app/Contents/MacOS/"
cp Info.plist "$app/Contents/Info.plist"

icons="$(mktemp -d)/AppIcon.iconset"
mkdir "$icons"
swift scripts/icon.swift "$icons"
iconutil -c icns "$icons" -o "$app/Contents/Resources/AppIcon.icns"

# Ad hoc signature: enough to run on the Mac that built it.
codesign --force --sign - "$app"
echo "Built $app"

if [ "${1:-}" = "--install" ]; then
  rm -rf "/Applications/Expenses Tracker.app"
  cp -R "$app" /Applications/
  echo "Installed in /Applications"
fi
