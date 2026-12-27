#!/bin/bash
# Starts lead-hunter with the Mac, and keeps it and its link running. "autostart-mac.command off" turns it off.
cd "$(dirname "$0")" || exit 1
ROOT="$(pwd)"
NAME="com.lead-hunter.keep-alive"
PLIST="$HOME/Library/LaunchAgents/$NAME.plist"
launchctl bootout "gui/$(id -u)/$NAME" 2>/dev/null
# The old one needs a few seconds to close what it runs; until then the new one is refused.
for _ in $(seq 60); do launchctl print "gui/$(id -u)/$NAME" >/dev/null 2>&1 || break; sleep 0.5; done
if [ "$1" = "off" ]; then rm -f "$PLIST"; echo "Off."; exit 0; fi
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if [ -s "$HOME/.nvm/nvm.sh" ]; then . "$HOME/.nvm/nvm.sh" && nvm use 22 >/dev/null; fi
NODE="$(command -v node)" || { echo "Install Node.js 22 from https://nodejs.org then open this file again."; exit 1; }
mkdir -p "$HOME/Library/LaunchAgents" logs
cat > "$PLIST" <<XML
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$NAME</string>
  <key>ProgramArguments</key><array><string>$NODE</string><string>$ROOT/run/keep-alive.mjs</string></array>
  <key>EnvironmentVariables</key><dict><key>PATH</key><string>$(dirname "$NODE"):/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string></dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ProcessType</key><string>Interactive</string>
  <key>StandardOutPath</key><string>$ROOT/logs/keep-alive.log</string>
  <key>StandardErrorPath</key><string>$ROOT/logs/keep-alive.log</string>
</dict></plist>
XML
launchctl bootstrap "gui/$(id -u)" "$PLIST" || { echo "It did not start. Open this file again."; exit 1; }
echo "On: lead-hunter starts with this Mac and stays on. To turn it off: autostart-mac.command off"
