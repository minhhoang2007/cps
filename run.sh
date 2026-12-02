#!/bin/bash
# Runs CPS in your browser without building the Mac app.
cd "$(dirname "$0")"
exec python3 app/server.py "$@"
