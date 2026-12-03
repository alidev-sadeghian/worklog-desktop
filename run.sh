#!/bin/bash
cd "$(dirname "$0")"
env -u ELECTRON_RUN_AS_NODE ./dist/linux-unpacked/worklog-desktop --no-sandbox "$@"
