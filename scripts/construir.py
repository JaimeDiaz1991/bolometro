#!/usr/bin/env python3
"""Completa dist/index.html con el listado de próximos conciertos.

Uso (desde la raíz, tras `cp -R web/. dist/`):
    python3 scripts/construir.py dist [--datos data/conciertos-itaca-band.json]
"""
import argparse
import sys
from datetime import date
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ))

from src.conciertos import cargar_conciertos, generar_listado_html, proximos  # noqa: E402

MARCADOR = "<!-- CONCIERTOS -->"
DATOS_POR_DEFECTO = RAIZ / "data" / "conciertos-itaca-band.json"


def construir(dist, datos, hoy):
    indice = Path(dist) / "index.html"
    if not indice.is_file():
        raise FileNotFoundError(f"No existe {indice}")
    if not Path(datos).is_file():
        raise FileNotFoundError(f"No existe el archivo de datos {datos}")

    plantilla = indice.read_text(encoding="utf-8")
    if MARCADOR not in plantilla:
        raise ValueError(f"{indice} no contiene el marcador {MARCADOR}")

    metadatos, conciertos = cargar_conciertos(datos)
    listado = generar_listado_html(metadatos, proximos(conciertos, hoy))
    indice.write_text(plantilla.replace(MARCADOR, listado, 1), encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dist", help="directorio con la copia de web/")
    parser.add_argument("--datos", default=str(DATOS_POR_DEFECTO), help="JSON de conciertos")
    args = parser.parse_args()
    try:
        construir(args.dist, args.datos, date.today())
    except (OSError, ValueError) as error:
        print(f"Error: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
