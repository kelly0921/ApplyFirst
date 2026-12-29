#!/bin/bash
set -eo pipefail
if [ -d ApplyFirst ]; then cd ApplyFirst; fi
if [ ! -f package-lock.json ]; then
  echo 'ApplyFirst package-lock.json is missing from the setup working directory.' >&2
  exit 1
fi
required_node=24.24.0
if [ -f .node-version ]; then required_node=$(tr -d '[:space:]' < .node-version); fi
# Prefer the image's Node 24; fall back to its nvm if the version differs.
node_bin=/opt/node24/bin
if [ "$("$node_bin/node" -p 'process.versions.node' 2>/dev/null)" != "$required_node" ]; then
  export NVM_DIR=/opt/nvm
  . "$NVM_DIR/nvm.sh" --no-use
  nvm install "$required_node"
  node_bin=$(dirname "$(nvm which "$required_node")")
fi
# ~/.local/bin precedes the default Node 22 on PATH in Claude sessions.
mkdir -p "$HOME/.local/bin"
for tool in node npm npx; do ln -sfn "$node_bin/$tool" "$HOME/.local/bin/$tool"; done
export PATH="$node_bin:$PATH"
node --version
npm --version
npm ci --ignore-scripts --no-audit --no-fund
