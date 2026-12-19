# Radar de anuncios y ventas: workflow propuesto (BOLO-183)

Propuesta, no instalada: los agentes no tocan `.github/`. Copiar a `.github/workflows/radar-anuncios.yml`.

```yaml
name: Radar de anuncios
on:
  schedule:
    - cron: "15 6 * * *"   # diario, 06:15 UTC
  workflow_dispatch:
permissions:
  contents: write
  pull-requests: write
jobs:
  radar:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with: { python-version: "3.12" }
      - name: Radar
        env:
          TICKETMASTER_API_KEY: ${{ secrets.TICKETMASTER_API_KEY }}  # opcional; sin clave sigue con el resto
        run: python3 -m src.radar --write --out radar.json --md radar.md
      - name: PR en la rama del bot
        env: { GH_TOKEN: "${{ github.token }}" }
        run: |
          git config user.name "bolometro-bot" && git config user.email "bot@users.noreply.github.com"
          git checkout -B bot/radar-anuncios
          git add data
          git diff --cached --quiet && exit 0
          git commit -m "Radar: altas y fechas de venta propuestas"
          # solo a bot/radar-anuncios, nunca a main
          git push -f origin bot/radar-anuncios
          gh pr create --base main --head bot/radar-anuncios --title "Radar de anuncios" --body-file radar.md || true
```

Un PR lo revisa una persona: el estilo del grupo nuevo se escribe con un valor provisional y hay que corregirlo.

## Paso manual

Crear la clave gratuita en developer.ticketmaster.com y guardarla como secreto `TICKETMASTER_API_KEY` del repo.
Sin ella el radar avisa en el informe y sigue con las páginas oficiales de `data/radar-sources.json`.
