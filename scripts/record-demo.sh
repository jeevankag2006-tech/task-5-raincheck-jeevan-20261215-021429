#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/Library/Android/sdk/platform-tools:$PATH"
command -v adb >/dev/null || { echo "Android platform-tools required"; exit 1; }
command -v scrcpy >/dev/null || brew install scrcpy
adb get-state
mkdir -p demo
if [ -e demo/Demo.mp4 ]; then mv demo/Demo.mp4 "${TMPDIR:-/tmp}/task-5-raincheck-jeevan-$(date +%s).mp4"; fi
printf '\nDemonstrate: %s\n' "Open the app online, switch cities, pull to refresh, disable internet, refresh again to demonstrate a saved forecast and timestamp. Re-enable internet afterwards."
read -r -p 'Open the correct app, then press Enter to begin a 60-second recording. ' _
scrcpy --no-audio --max-size=1080 --max-fps=30 --time-limit=60 --record=demo/Demo.mp4
[ -s demo/Demo.mp4 ]
open demo/Demo.mp4
printf '\nReview the video before publishing.\n'
