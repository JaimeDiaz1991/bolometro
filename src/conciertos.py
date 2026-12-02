"""Modelo, carga, filtrado y render HTML de conciertos (solo biblioteca estándar)."""
import json
import re
from dataclasses import dataclass
from datetime import date
from html import escape
from pathlib import Path
from typing import Optional

CAMPOS_OBLIGATORIOS = ("fecha", "ciudad", "recinto", "fuente", "comprobado_el")

# Tablas propias para no depender del locale del sistema
DIAS = ("lun", "mar", "mié", "jue", "vie", "sáb", "dom")
MESES = ("ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic")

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

    hora = registro.get("hora") or None
    if hora is not None and not (isinstance(hora, str) and PATRON_HORA.fullmatch(hora)):
        raise ValueError(f"Concierto {posicion}: 'hora' debe ser HH:MM o null: {hora!r}")

    return Concierto(
        fecha=_fecha_iso(registro["fecha"], "fecha", posicion),
        ciudad=str(registro["ciudad"]),
        recinto=str(registro["recinto"]),
        url_entradas=registro.get("url_entradas") or None,
        fuente=str(registro["fuente"]),
        comprobado_el=_fecha_iso(registro["comprobado_el"], "comprobado_el", posicion),
        hora=hora,
    )


def cargar_conciertos(ruta):
    """Lee el JSON de datos. Devuelve (metadatos sin 'conciertos', lista de Concierto)."""
    datos = json.loads(Path(ruta).read_text(encoding="utf-8"))
    if not isinstance(datos, dict):
        raise ValueError(f"{ruta}: el JSON de nivel superior debe ser un objeto, no {type(datos).__name__}")
    fuentes = datos.get("fuentes", [])
    if not isinstance(fuentes, list) or not all(isinstance(f, str) for f in fuentes):
        raise ValueError(f"{ruta}: 'fuentes' debe ser una lista de cadenas: {fuentes!r}")
    registros = datos.get("conciertos")
    if not isinstance(registros, list):
        raise ValueError(f"{ruta}: falta la lista 'conciertos'")
    metadatos = {k: v for k, v in datos.items() if k != "conciertos"}
    conciertos = [_concierto_desde_dict(r, i + 1) for i, r in enumerate(registros)]
    return metadatos, conciertos


def proximos(conciertos, hoy):
    """Conciertos con fecha >= hoy, ordenados por (fecha, hora, ciudad); sin hora va al final del día."""
    futuros = [c for c in conciertos if c.fecha >= hoy]
    return sorted(futuros, key=lambda c: (c.fecha, c.hora is None, c.hora or "", c.ciudad))


def fecha_en_espanol(fecha):
    """Ej.: date(2027, 1, 15) -> 'vie 15 ene 2027'."""
    return f"{DIAS[fecha.weekday()]} {fecha.day} {MESES[fecha.month - 1]} {fecha.year}"


def _es_https(url):
    return isinstance(url, str) and url.startswith("https://")


def _enlace(url, texto, clase=None):
    atributo_clase = f'class="{escape(clase)}" ' if clase else ""
    return (f'<a {atributo_clase}href="{escape(url)}" rel="noopener noreferrer" target="_blank">'
            f"{escape(texto)}</a>")


def _item_html(c):
    cuando = fecha_en_espanol(c.fecha)
    if c.hora:
        cuando += f" · {c.hora}"
    partes = [
        f'<li data-fecha="{c.fecha.isoformat()}" class="concierto">',
        f'  <time datetime="{c.fecha.isoformat()}">{escape(cuando)}</time>',
        f'  <span class="lugar"><strong>{escape(c.ciudad)}</strong> · {escape(c.recinto)}</span>',
    ]
    if _es_https(c.url_entradas):
        partes.append("  " + _enlace(c.url_entradas, "Entradas", clase="entradas"))
    partes.append("</li>")
    return "\n".join(partes)


def generar_listado_html(metadatos, conciertos):
    """Fragmento HTML con el listado, el mensaje de vacío y el pie de fuentes."""
    oculto = " hidden" if conciertos else ""
    lineas = [
        '<ul id="conciertos" class="conciertos">',
        *(_item_html(c) for c in conciertos),
        "</ul>",
        f'<p id="sin-conciertos" class="vacio"{oculto}>No hay conciertos anunciados.</p>',
    ]

    fuentes = [f for f in metadatos.get("fuentes", []) if _es_https(f)]
    pie = ['<footer class="fuentes">']
    if fuentes:
        enlaces = ", ".join(_enlace(f, f.removeprefix("https://")) for f in fuentes)
        pie.append(f"  <p>Fuentes: {enlaces}</p>")
    pie.append(f"  <p>Última actualización: {escape(str(metadatos.get('actualizado_el', '')))}</p>")
    pie.append("</footer>")
    return "\n".join(lineas + pie)
