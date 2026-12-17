#!/bin/sh
# Local preview at http://localhost:8090 (open it through this address, never by double-clicking a file:
# opened as a file the browser blocks the stylesheet and scripts, so the page looks unstyled).
cd "$(dirname "$0")/.." && exec python3 -m http.server 8090
