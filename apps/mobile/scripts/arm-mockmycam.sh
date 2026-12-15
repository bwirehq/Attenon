#!/usr/bin/env bash
# Arm MockMyCam's VirtualCamera.dylib into the booted iOS Simulator, then
# relaunch Attenon so DYLD_INSERT_LIBRARIES applies at process start.
set -euo pipefail

UDID="${SIM_UDID:-E25E119D-2059-445D-824C-E354CF82E576}"
BUNDLE_ID="${APP_BUNDLE_ID:-com.attenon.mobile}"
SRC="/Applications/MockMyCam.app/Contents/Resources/VirtualCamera.dylib"

if [[ ! -f "$SRC" ]]; then
  echo "MockMyCam not found at /Applications/MockMyCam.app" >&2
  echo "Install from https://mockmycam.kaarlmoroti.com/ then re-run." >&2
  exit 1
fi

xattr -dr com.apple.quarantine /Applications/MockMyCam.app 2>/dev/null || true
open -a MockMyCam 2>/dev/null || true

SHA="$(shasum -a 256 "$SRC" | awk '{print substr($1,1,12)}')"
DEST_DIR="${HOME}/Library/Application Support/MockMyCam/builds/${SHA}"
DEST="${DEST_DIR}/VirtualCamera.dylib"
mkdir -p "$DEST_DIR"
cp -f "$SRC" "$DEST"
chmod 755 "$DEST"

xcrun simctl boot "$UDID" 2>/dev/null || true
xcrun simctl spawn "$UDID" launchctl setenv DYLD_INSERT_LIBRARIES "$DEST"
echo "Armed: $(xcrun simctl spawn "$UDID" launchctl getenv DYLD_INSERT_LIBRARIES 2>/dev/null | tail -1)"

xcrun simctl terminate "$UDID" "$BUNDLE_ID" 2>/dev/null || true
sleep 0.3
xcrun simctl launch "$UDID" "$BUNDLE_ID"
echo "Relaunched $BUNDLE_ID"
echo "In MockMyCam menu bar: pick this Simulator → Webcam → Start (then Arm if needed)."
