"""Contrato de los agentes de Bolómetro con el despachador de ARQ-186."""
import json
from fnmatch import fnmatchcase
from pathlib import Path

import pytest

AGENTES = Path(__file__).resolve().parents[1] / ".opencode" / "agent"


@pytest.mark.parametrize("rol", ["planificador", "programador", "revisor"])
def test_contrato_opencode(rol):
    archivo = (AGENTES / f"{rol}.md").read_text(encoding="utf-8")
    _, cabecera, instrucciones = archivo.split("---", 2)
    assert "mode: primary" in cabecera.splitlines()
    permisos = json.loads(cabecera.split("permission: ", 1)[1])
    assert permisos["external_directory"] == permisos["task"] == "deny"
    assert permisos["read"]["*.env*"] == "deny"

    def permite(comando):
        return next(efecto for regla, efecto in reversed(permisos["shell"].items())
                    if fnmatchcase(comando, regla)) == "allow"

    for comando in ("git push origin main", "jira issue list", "gh pr create",
                    "security find-generic-password", "cat .env", "git add VERSION",
                    "git add data", "git add ./", "git add tests/../data/x.py",
                    "git add tests/test_a.py data/x.py", "git add web/",
                    "git commit -m mensaje VERSION", "git commit -m 'BOLO-2: a' VERSION",
                    "git commit -m 'BOLO-2: a' 'VERSION'", "git status && git push", "npx wrangler deploy"):
        assert not permite(comando)
    assert permite("git commit -m 'BOLO-1: ejemplo'") == (rol == "programador")
    if rol == "programador":
        assert permisos["edit"]["VERSION"] == permisos["edit"]["data/*"] == "deny"
        assert permite("git add tests/test_ejemplo.py")
        assert permite("git add web/src/components/modal.js")
        assert "al inicio de una línea" in instrucciones
    else:
        assert permisos["edit"] == "deny"
    assert "mensaje" in instrucciones and "notas/plan.md" not in instrucciones
    if rol == "revisor":
        assert permite("git diff origin/main...HEAD")
        for estado in ("APROBADO", "CAMBIOS NECESARIOS", "BLOQUEADO"):
            assert estado in instrucciones
