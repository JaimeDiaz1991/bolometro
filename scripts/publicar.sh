#!/bin/zsh
# Compatibility alias: the agentes-lab dispatcher still calls scripts/publicar.sh.
exec "$(dirname "$0")/publish.sh" "$@"
