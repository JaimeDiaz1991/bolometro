#!/bin/zsh
# Publica el Bolómetro en Cloudflare Workers (https://bolometro.agentes-lab.workers.dev):
# el Worker (worker/, con la API /api/conciertos) y el front construido con Vite (dist/).
# Uso: ./scripts/publicar.sh   (requiere haber hecho antes: npx wrangler login)
#
# DEPRECADO: la publicación normal la hace el job «deploy» de .github/workflows/ci.yml en cada
# push a main. Este script queda solo como respaldo manual (p. ej. si Actions o sus secretos
# fallan) y se eliminará cuando el despliegue desde Actions lleve un tiempo funcionando.
set -euo pipefail

echo "AVISO: scripts/publicar.sh está DEPRECADO; el despliegue lo hace GitHub Actions al fusionar en main." >&2

cd "$(dirname "$0")/.."

# 1. Los tests deben pasar antes de publicar (validación de data/ en Python y Worker/front en JS)
python3 -m pytest -q
npm ci
npm test

# 2. Construir el front en dist/
npm run build

# 3. Desplegar Worker + assets con el wrangler del package-lock (configuración en wrangler.jsonc)
npx wrangler deploy
