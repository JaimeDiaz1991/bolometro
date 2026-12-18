"""Prepara material de producción local. No usa credenciales ni red."""

import argparse
import csv
import json
from datetime import date, timedelta
from io import StringIO
from pathlib import Path


def required(obj, key):
    value = obj.get(key) if isinstance(obj, dict) else None
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"Se necesita texto en {key}")
    return value


def sequence(obj, key):
    values = obj.get(key)
    if not isinstance(values, list) or not values:
        raise ValueError(f"Se necesita una lista no vacía en {key}")
    return values


def timestamp(seconds):
    minutes, s = divmod(seconds, 60)
    h, m = divmod(minutes, 60)
    return f"{h:02}:{m:02}:{s:02},000"


def calendar(profile, start):
    days = sequence(profile, "weekdays")
    pillars = sequence(profile, "pillars")
    if any(type(n) is not int or n not in range(7) for n in days):
        raise ValueError("Los días deben ser enteros entre 0 y 6")
    if any(not isinstance(p, str) or not p.strip() or p.strip()[0] in "=+-@" for p in pillars):
        raise ValueError("Pilar editorial vacío o inseguro para CSV")
    stream = StringIO()
    writer = csv.writer(stream, lineterminator="\n")
    writer.writerow(["fecha", "pilar"])
    index = 0
    for offset in range(14):
        day = start + timedelta(days=offset)
        if day.weekday() in days:
            writer.writerow([day.isoformat(), pillars[index % len(pillars)]])
            index += 1
    return stream.getvalue()


def package(profile, item, start):
    project = required(profile, "project")
    if profile.get("enabled") is not True:
        raise ValueError("Módulo desactivado")
    if required(item, "project") != project:
        raise ValueError("La pieza pertenece a otro proyecto")
    style = required(profile, "style")
    draft = {key: required(item, key) for key in ("project", "id", "title", "caption")}
    draft.update(status="draft", channel="instagram", format="reel")
    prompts = [f"# {draft['title']}\n"]
    handoff = ["# " + draft["title"] + " · Kit de producción",
               "Copia solo un bloque por generación. Adjunta la referencia de marca en Nano Banana. "
               "Aprueba el primer fotograma y úsalo como referencia de identidad en las demás imágenes. "
               "En Flow selecciona vídeo desde fotogramas y carga el PNG indicado como inicio. "
               "Si el motor entrega más segundos, recorta el tramo útil. Añade los rótulos al montar. "
               "Si no hay audio, usa las indicaciones como guía de edición."]
    has_stills = any(isinstance(x, dict) and "still" in x for x in sequence(item, "shots"))
    subtitles = []
    elapsed = 0
    for i, shot in enumerate(sequence(item, "shots"), 1):
        seconds = shot.get("seconds") if isinstance(shot, dict) else None
        if type(seconds) is not int or seconds <= 0:
            raise ValueError(f"Duración inválida en plano {i}")
        end = elapsed + seconds
        overlay = required(shot, "overlay").strip()
        if "\n\n" in overlay or "\r" in overlay:
            raise ValueError(f"Rótulo inválido en plano {i}")
        prompts.append(f"## Plano {i} · {elapsed}–{end} s\n\n"
                       f"Vertical 9:16, {seconds} s. {style}\n\n{required(shot, 'prompt')}\n\n"
                       f"Sonido · {required(shot, 'sound')}\n\nRótulo en edición · {overlay}\n")
        if has_stills:
            still = required(shot, "still")
            handoff.append(
                f"## {i:02} · {elapsed}–{end} s\n\n### Nano Banana · guardar como {i:02}.png\n\n"
                f"```text\nGenera un único fotograma vertical 9:16. Respeta la identidad de la referencia "
                f"adjunta. {style} {still}\n```\n\n"
                f"### Google Flow · adjuntar {i:02}.png\n\n"
                f"```text\nAnima el fotograma inicial adjunto en una toma continua vertical 9:16. "
                f"Conserva el diseño, encuadre y colores de la imagen. "
                f"Completa la acción en {seconds} segundos y mantén la pose final si sobra tiempo. "
                f"{shot['prompt']} Sonido ambiente sincronizado: {shot['sound']} "
                "Sin diálogo, música, textos ni cortes.\n```\n\n"
                f"Rótulo en montaje · {overlay}")
        subtitles.append(f"{i}\n{timestamp(elapsed)} --> {timestamp(end)}\n{overlay}\n")
        elapsed = end
    extra = {"motores.md": "\n\n".join(handoff) + "\n"} if has_stills else {}
    return {**extra, "prompts.md": "\n".join(prompts), "subtitulos.srt": "\n".join(subtitles),
            "buffer.json": json.dumps(draft, ensure_ascii=False, indent=2) + "\n",
            "calendario.csv": calendar(profile, start)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("profile", type=Path)
    parser.add_argument("item", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--start", required=True, type=date.fromisoformat)
    args = parser.parse_args()
    try:
        files = package(json.loads(args.profile.read_text(encoding="utf-8")),
                        json.loads(args.item.read_text(encoding="utf-8")), args.start)
        args.out.mkdir(parents=True, exist_ok=True)
        for name, content in files.items():
            dest = args.out / name
            if dest.is_symlink() or (dest.exists() and dest.read_bytes() != content.encode()):
                raise ValueError(f"Ya existe otra versión de {name}. Usa una carpeta nueva")
        for name, content in files.items():
            dest = args.out / name
            if not dest.exists():
                with dest.open("x", encoding="utf-8", newline="") as output:
                    output.write(content)
    except (OSError, ValueError, OverflowError) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
