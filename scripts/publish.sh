#!/bin/zsh
# Publica el Bolómetro en Cloudflare Workers (https://bolometro.agentes-lab.workers.dev):
# el Worker (worker/, con la API /api/conciertos) y el front construido con Vite (dist/).
# Uso: ./scripts/publicar.sh   (requiere haber hecho antes: npx wrangler login)
set -euo pipefail

cd "$(dirname "$0")/.."

# 1. Los tests deben pasar antes de publicar (validación de data/ en Python y Worker/front en JS)
python3 -m pytest -q
npm ci
npm test

# 2. Construir el front en dist/
npm run build

# 3. Desplegar Worker + assets con el wrangler del package-lock (configuración en wrangler.jsonc)
npx wrangler deploy
