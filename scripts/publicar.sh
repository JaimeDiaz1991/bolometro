#!/bin/zsh
# Alias por compatibilidad con el despachador de agentes-lab, que todavía llama a scripts/publicar.sh.
exec "$(dirname "$0")/publish.sh" "$@"
