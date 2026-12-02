#!/bin/zsh
# Publishes Bolometro to Cloudflare Workers (https://bolometro.agentes-lab.workers.dev):
# the Worker (worker/, with the /api/concerts API) and the front built with Vite (dist/).
# Usage: ./scripts/publish.sh   (requires having run first: npx wrangler login)
set -euo pipefail

cd "$(dirname "$0")/.."

# 1. Tests must pass before publishing (data/ validation in Python, Worker/front in JS)
python3 -m pytest -q
npm ci
npm test

# 2. Build the front into dist/
npm run build

# 3. Deploy Worker + assets with the wrangler from package-lock (config in wrangler.jsonc)
npx wrangler deploy
