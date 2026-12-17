"""Bolometro agent contract with the ARQ-186 dispatcher."""
import json
from fnmatch import fnmatchcase
from pathlib import Path

import pytest

AGENTS = Path(__file__).resolve().parents[1] / ".opencode" / "agent"


@pytest.mark.parametrize("role", ["planificador", "programador", "revisor"])
def test_opencode_contract(role):
    content = (AGENTS / f"{role}.md").read_text(encoding="utf-8")
    _, header, instructions = content.split("---", 2)
    assert "mode: primary" in header.splitlines()
    permissions = json.loads(header.split("permission: ", 1)[1])
    assert permissions["external_directory"] == permissions["task"] == "deny"
    assert permissions["read"]["*.env*"] == "deny"

    def allows(command):
        return next(effect for rule, effect in reversed(permissions["shell"].items())
                    if fnmatchcase(command, rule)) == "allow"

    for command in ("git push origin main", "jira issue list", "gh pr create",
                    "security find-generic-password", "cat .env", "git add VERSION",
                    "git add data", "git add ./", "git add tests/../data/x.py",
                    "git add tests/test_a.py data/x.py", "git add web/",
                    "git commit -m message VERSION", "git commit -m 'BOLO-2: a' VERSION",
                    "git commit -m 'BOLO-2: a' 'VERSION'", "git status && git push", "npx wrangler deploy"):
        assert not allows(command)
    assert allows("git commit -m 'BOLO-1: example'") == (role == "programador")
    if role == "programador":
        assert permissions["edit"]["VERSION"] == permissions["edit"]["data/*"] == "deny"
        assert allows("git add tests/test_example.py")
        assert allows("git add web/src/components/modal.js")
        assert "al inicio de una l\u00ednea" in instructions
    else:
        assert permissions["edit"] == "deny"
    assert "mensaje" in instructions and "notas/plan.md" not in instructions
    if role == "revisor":
        assert allows("git diff origin/main...HEAD")
        for verdict in ("APROBADO", "CAMBIOS NECESARIOS", "BLOQUEADO"):
            assert verdict in instructions
