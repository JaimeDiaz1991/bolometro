"""The recheck workflow is weekly, report-only and never pushes (BOLO-62)."""
from pathlib import Path

WORKFLOW = Path(__file__).resolve().parent.parent / ".github" / "workflows" / "recomprobar-entradas.yml"


def text():
    return WORKFLOW.read_text(encoding="utf-8")


def test_scheduled_and_manual():
    t = text()
    assert "schedule:" in t and "cron:" in t and "workflow_dispatch:" in t


def test_minimal_permissions():
    t = text()
    assert "contents: read" in t and "issues: write" in t
    assert "contents: write" not in t and "pull-requests: write" not in t


def test_only_reports_never_pushes_or_writes_data():
    code = "\n".join(l for l in text().splitlines() if not l.strip().startswith("#"))
    assert "git push" not in code and "git commit" not in code
    assert "--write" not in code
    assert "python3 -m src.ticket_monitor --online --report" in code
    assert "upload-artifact" in code and "gh issue" in code


def test_actions_pinned_by_sha():
    import re
    for line in (l for l in text().splitlines() if "uses:" in l):
        assert re.search(r"@[0-9a-f]{40} # v", line)
