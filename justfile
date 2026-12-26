# List recipes
default:
    @just --list

# Serve the game and open it in the browser, on the first free port from `port` up
dev port="8000":
    #!/usr/bin/env bash
    set -euo pipefail
    port={{port}}
    while lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1; do port=$((port + 1)); done
    url="http://localhost:$port"
    echo "Halcyon: $url (Ctrl+C to stop)"
    (sleep 1; open "$url") &
    exec python3 -m http.server "$port" --bind 127.0.0.1
