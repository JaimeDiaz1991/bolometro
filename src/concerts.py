"""Modelo y validación de los datos de conciertos de data/*.json (solo biblioteca estándar).

El filtrado y la presentación viven en el Worker (worker/) y en el front (web/src/); aquí solo se
comprueba que los JSON que deja el investigador son válidos, para que el CI lo vigile.
"""
import json
import re
from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Optional

CAMPOS_OBLIGATORIOS = ("fecha", "ciudad", "recinto", "fuente", "comprobado_el")

PATRON_FECHA = re.compile(r"\d{4}-\d{2}-\d{2}")
PATRON_HORA = re.compile(r"([01]\d|2[0-3]):[0-5]\d")


@dataclass(frozen=True)
class Concierto:
    fecha: date
    ciudad: str
    recinto: str
    url_entradas: Optional[str]
    fuente: str
    comprobado_el: date
    hora: Optional[str] = None


def es_https(url):
    return isinstance(url, str) and url.startswith("https://")


def _fecha_iso(valor, campo, posicion):
    if not isinstance(valor, str) or not PATRON_FECHA.fullmatch(valor):
        raise ValueError(f"Concierto {posicion}: '{campo}' no es una fecha ISO AAAA-MM-DD: {valor!r}")
    try:
        return date.fromisoformat(valor)
    except ValueError:
        raise ValueError(f"Concierto {posicion}: '{campo}' no es una fecha válida: {valor!r}") from None


def _concierto_desde_dict(registro, posicion):
    if not isinstance(registro, dict):
        raise ValueError(f"Concierto {posicion}: debe ser un objeto JSON, no {type(registro).__name__}")
    for campo in CAMPOS_OBLIGATORIOS:
        if not registro.get(campo):
            raise ValueError(f"Concierto {posicion}: falta el campo obligatorio '{campo}'")
    for campo in ("ciudad", "recinto"):
        if not isinstance(registro[campo], str):
            raise ValueError(f"Concierto {posicion}: '{campo}' debe ser texto: {registro[campo]!r}")

    hora = registro.get("hora") or None
    if hora is not None and not (isinstance(hora, str) and PATRON_HORA.fullmatch(hora)):
        raise ValueError(f"Concierto {posicion}: 'hora' debe ser HH:MM o null: {hora!r}")

    url_entradas = registro.get("url_entradas") or None
    if url_entradas is not None and not es_https(url_entradas):
        raise ValueError(f"Concierto {posicion}: 'url_entradas' debe ser https:// o null: {url_entradas!r}")
    if not es_https(registro["fuente"]):
        raise ValueError(f"Concierto {posicion}: 'fuente' debe ser una URL https://: {registro['fuente']!r}")

    return Concierto(
        fecha=_fecha_iso(registro["fecha"], "fecha", posicion),
        ciudad=registro["ciudad"],
        recinto=registro["recinto"],
        url_entradas=url_entradas,
        fuente=registro["fuente"],
        comprobado_el=_fecha_iso(registro["comprobado_el"], "comprobado_el", posicion),
        hora=hora,
    )


def cargar_conciertos(ruta):
    """Lee y valida el JSON de datos. Devuelve (metadatos sin 'conciertos', lista de Concierto)."""
    datos = json.loads(Path(ruta).read_text(encoding="utf-8"))
    if not isinstance(datos, dict):
        raise ValueError(f"{ruta}: el JSON de nivel superior debe ser un objeto, no {type(datos).__name__}")
    fuentes = datos.get("fuentes", [])
    if not isinstance(fuentes, list) or not all(isinstance(f, str) for f in fuentes):
        raise ValueError(f"{ruta}: 'fuentes' debe ser una lista de cadenas: {fuentes!r}")
    inseguras = [f for f in fuentes if not es_https(f)]
    if inseguras:
        raise ValueError(f"{ruta}: todas las 'fuentes' deben ser https://: {inseguras!r}")
    registros = datos.get("conciertos")
    if not isinstance(registros, list):
        raise ValueError(f"{ruta}: falta la lista 'conciertos'")
    metadatos = {k: v for k, v in datos.items() if k != "conciertos"}
    conciertos = [_concierto_desde_dict(r, i + 1) for i, r in enumerate(registros)]
    return metadatos, conciertos
