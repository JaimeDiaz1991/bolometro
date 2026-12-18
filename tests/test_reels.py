import csv
import json
import subprocess
import sys
from pathlib import Path

import pytest

CLI = Path(__file__).resolve().parents[1] / "plugins/rrss-autopiloto/reels.py"


def run(root, **changes):
    profile = dict(project="huerto", enabled=True, style="Acuarela", weekdays=[0, 2],
                   pillars=["Cultivo", "Recetas"])
    shot = dict(seconds=4, prompt="Germina", overlay="Day one", sound="Lluvia")
    item = dict(project="huerto", id="semilla", title="Brote", caption="Planta hoy",
                shots=[shot, shot])
    for key, value in changes.items():
        (profile if key in profile else item)[key] = value
    for name, data in [("profile", profile), ("item", item)]:
        (root / name).write_text(json.dumps(data), encoding="utf-8")
    return subprocess.run([sys.executable, CLI, "profile", "item", "out", "--start",
                           "2026-12-16"], cwd=root, capture_output=True)


def test_local_draft(tmp_path):
    out = tmp_path / "out"
    assert run(tmp_path).returncode == 0
    files = {f.name: f.read_text(encoding="utf-8") for f in out.iterdir()}
    assert files["prompts.md"].count("Acuarela") == 2
    assert "00:00:04,000 --> 00:00:08,000" in files["subtitulos.srt"]
    rows = list(csv.reader(files["calendario.csv"].splitlines()))[1:]
    assert rows == [[f"2026-12-{day}", pillar] for day, pillar in
                    [(16, "Cultivo"), (21, "Recetas"), (23, "Cultivo"), (28, "Recetas")]]
    assert json.loads(files["buffer.json"])["status"] == "draft"
    assert run(tmp_path).returncode == 0
    assert files == {f.name: f.read_text(encoding="utf-8") for f in out.iterdir()}


@pytest.mark.parametrize("changes", [dict(enabled=False), dict(enabled="true"),
                         dict(project="otro"), dict(weekdays=[7]), dict(shots=[]),
                         dict(pillars=["=1+2"]), dict(shots=[{"seconds": -1}])])
def test_invalid(tmp_path, changes):
    assert run(tmp_path, **changes).returncode != 0
    assert not (tmp_path / "out").exists()


def test_preserves_previous_draft(tmp_path):
    assert run(tmp_path).returncode == 0
    out = tmp_path / "out"
    original = {f.name: f.read_bytes() for f in out.iterdir()}
    assert run(tmp_path, caption="Another revision").returncode != 0
    assert original == {f.name: f.read_bytes() for f in out.iterdir()}


def test_prompt_handoff(tmp_path):
    shot = dict(seconds=4, still="Semilla intacta", prompt="Germina",
                overlay="Day one", sound="Lluvia")
    assert run(tmp_path, shots=[shot]).returncode == 0
    pack = (tmp_path / "out" / "motores.md").read_text()
    image, video = pack.split("### Google Flow")
    assert "Semilla intacta" in image and "Germina" not in image
    assert "Germina" in video and "Lluvia" in video
    assert "Day one" not in video.split("```")[1]
