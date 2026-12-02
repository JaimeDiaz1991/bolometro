#!/bin/zsh
# Publica la web del Bolómetro en Cloudflare Workers (https://bolometro.agentes-lab.workers.dev).
# Uso: ./scripts/publicar.sh   (requiere haber hecho antes: npx wrangler login)
set -euo pipefail

cd "$(dirname "$0")/.."

# 1. Los tests deben pasar antes de publicar
python3 -m pytest -q

# 2. Montar dist/: la web estática y, si existe, el generador que la completa con los datos
rm -rf dist && mkdir dist
cp -R web/. dist/
if [[ -f scripts/construir.py ]]; then
  python3 scripts/construir.py dist
fi

# 3. Desplegar en Cloudflare Workers (la configuración está en wrangler.jsonc)
npx --yes wrangler@4 deploy
