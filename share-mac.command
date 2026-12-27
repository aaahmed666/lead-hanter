#!/bin/bash
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if [ -s "$HOME/.nvm/nvm.sh" ]; then . "$HOME/.nvm/nvm.sh" && nvm use 22 >/dev/null; fi
command -v node >/dev/null || { echo "Install Node.js 22 from https://nodejs.org then open this file again."; exit 1; }
cd dashboard && exec node scripts/share.mjs
