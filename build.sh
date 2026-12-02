#!/bin/bash
# Builds the macOS app and installs it into /Applications.
# ./build.sh --dist builds build/CPS-mac.dmg for GitHub Releases instead (Apple Silicon + Intel).
# Needs Xcode or the Command Line Tools (xcode-select --install).
set -e
cd "$(dirname "$0")"

APP_NAME="CPS"
BUNDLE_ID="local.cps.app"
EXECUTABLE="CPS"

if ! command -v swiftc >/dev/null 2>&1; then
  echo "swiftc not found. Install Xcode or run: xcode-select --install"
  exit 1
fi

APP="build/$APP_NAME.app"
rm -rf build
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp macos/Info.plist "$APP/Contents/"
cp macos/AppIcon.icns "$APP/Contents/Resources/"
rsync -a --exclude .data --exclude __pycache__ app/ "$APP/Contents/Resources/app/"

echo "Compiling..."
BIN="$APP/Contents/MacOS/$EXECUTABLE"
if [ "$1" = "--dist" ]; then
  for arch in arm64 x86_64; do
    swiftc -O -target "$arch-apple-macos11" macos/main.swift -o "build/$arch" -framework Cocoa -framework WebKit
  done
  lipo -create build/arm64 build/x86_64 -output "$BIN"
  rm build/arm64 build/x86_64
else
  swiftc -O macos/main.swift -o "$BIN" -framework Cocoa -framework WebKit
fi
codesign --force --deep --sign - "$APP" >/dev/null 2>&1 || true

if [ "$1" = "--dist" ]; then
  # A disk image with the app and a shortcut to Applications, so installing is one drag.
  STAGE="build/dmg"
  mkdir -p "$STAGE"
  cp -R "$APP" "$STAGE/"
  ln -s /Applications "$STAGE/Applications"
  hdiutil create -volname "$APP_NAME" -srcfolder "$STAGE" -ov -format UDZO "build/$APP_NAME-mac.dmg" >/dev/null
  rm -rf "$STAGE"
  echo "Done: build/$APP_NAME-mac.dmg"
  exit 0
fi

echo "Installing to /Applications..."
if pgrep -xq "$EXECUTABLE"; then
  osascript -e "tell application id \"$BUNDLE_ID\" to quit" >/dev/null 2>&1 || true
  sleep 1
fi
lsof -ti tcp:7777 2>/dev/null | xargs kill 2>/dev/null || true  # a server left from an old build
rm -rf "/Applications/$APP_NAME.app"
cp -R "$APP" /Applications/
xattr -dr com.apple.quarantine "/Applications/$APP_NAME.app" 2>/dev/null || true
touch "/Applications/$APP_NAME.app"
killall Dock 2>/dev/null || true  # refresh the icon cache

echo "Done."
open "/Applications/$APP_NAME.app"
