#!/usr/bin/env bash
# Rebuild kit.glb and its preview from kit.sp.
set -euo pipefail
cd "$(dirname "$0")"
"${SCULTA:-sculta}" eval --strict --scene --out kit.glb --render kit.png < kit.sp
