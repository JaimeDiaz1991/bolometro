"""The recheck workflow is weekly and proposes the data changes as a PR on its own branch (BOLO-62, BOLO-102)."""
import re
import subprocess
from pathlib import Path

WORKFLOW = Path(__file__).resolve().parent.parent / ".github" / "workflows" / "recomprobar-entradas.yml"


def text():
    return WORKFLOW.read_text(encoding="utf-8")


def code():
    return "\n".join(l for l in text().splitlines() if not l.strip().startswith("#"))


def test_scheduled_and_manual():
    t = text()
    assert "schedule:" in t and "cron:" in t and "workflow_dispatch:" in t


def test_exact_permissions():
    c = code()
    block = re.search(r"^permissions:\n((?:  .+\n)+)", c, re.M).group(1)
    perms = dict(line.strip().split(": ") for line in block.splitlines())
    assert perms == {"contents": "write", "pull-requests": "write", "issues": "write"}


def test_runs_monitor_online_with_write_and_report():
    assert "python3 -m src.ticket_monitor --online --write --report" in code()


def test_opens_a_pr_from_its_own_branch_and_never_pushes_to_main():
    c = code()
    assert "bot/recomprobar-entradas" in c
    assert "git checkout -B bot/recomprobar-entradas" in c
    assert "git push --force-with-lease" in c and "gh pr create" in c and "gh pr edit" in c
    assert "git diff --quiet" in c
    # every push goes to the bot branch, never to main
    for line in (l for l in c.splitlines() if "git push" in l):
        assert "bot/recomprobar-entradas" in line and "main" not in line.replace("bot/recomprobar-entradas", "")
    assert "gh pr merge" not in c and "--auto" not in c
    assert "--base main" in c


def test_keeps_report_artifact_and_issue():
    c = code()
    assert "upload-artifact" in c and "gh issue" in c


def test_actions_pinned_by_sha():
    for line in (l for l in text().splitlines() if "uses:" in l):
        assert re.search(r"@[0-9a-f]{40} # v", line)


def test_checkout_does_not_persist_credentials():
    assert "persist-credentials: false" in code()
    assert "persist-credentials: true" not in code()


def test_has_concurrency_and_timeout():
    c = code()
    assert re.search(r"^concurrency:\n  group: ", c, re.M) and "timeout-minutes:" in c


def test_runs_pytest_before_pushing():
    c = code()
    assert "pytest" in c and c.index("pytest") < c.index("git push")


def test_looks_up_the_pr_with_pr_list_not_pr_view():
    c = code()
    assert "gh pr list --head bot/recomprobar-entradas" in c and "--state open" in c
    assert "gh pr view" not in c


def test_token_only_in_the_push_step():
    steps = re.split(r"^      - ", code(), flags=re.M)
    with_token = [s for s in steps if "x-access-token" in s]
    assert len(with_token) == 1 and "git push" in with_token[0]


def test_run_blocks_are_valid_bash():
    """Extracts every `run:` (inline or block) and checks it with `bash -n`."""
    lines = text().splitlines()
    scripts = []
    for n, line in enumerate(lines):
        m = re.match(r"^(\s*)(?:- )?run:\s*(.*)$", line)
        if not m:
            continue
        indent, rest = len(m.group(1)), m.group(2)
        if rest in ("|", ">", "|-"):
            block = []
            for nxt in lines[n + 1:]:
                if nxt.strip() and len(nxt) - len(nxt.lstrip()) <= indent + 1:
                    break
                block.append(nxt)
            scripts.append("\n".join(block))
        else:
            scripts.append(rest)
    assert len(scripts) >= 4
    for script in scripts:
        result = subprocess.run(["bash", "-n"], input=script, text=True, capture_output=True)
        assert result.returncode == 0, f"{result.stderr}\n---\n{script}"


def test_pr_body_keeps_the_issue_title_in_quotes():
    # bash -n accepts a badly nested quote ("...."x"...") but it silently drops the quotes: check the real value
    import shlex
    line = next(l.strip() for l in code().splitlines() if l.strip().startswith("body="))
    assert '"Informe de entradas"' in shlex.split(line)[0]


def test_daily_hot_run_has_its_own_cron_and_the_weekly_one_stays_full():
    c = code()
    crons = re.findall(r'cron: "([^"]+)"', c)
    assert len(crons) == 2 and len(set(crons)) == 2
    assert crons[0].endswith("* * 1")  # Monday, full
    assert "--online --only-hot --write --report" in c
    assert "python3 -m src.ticket_monitor --online --write --report" in c
    assert f"github.event.schedule == '{crons[1]}'" in c


RUMORS_WORKFLOW = WORKFLOW.parent / "rumores-del-dia.yml"


def rumors_code():
    return "\n".join(l for l in RUMORS_WORKFLOW.read_text(encoding="utf-8").splitlines() if not l.strip().startswith("#"))


def test_rumors_workflow_is_daily_and_proposes_by_pr_only():
    c = rumors_code()
    assert "cron:" in c and "workflow_dispatch:" in c
    assert "python3 -m src.rumor_collector" in c
    assert "gh pr create" in c and "gh pr edit" in c and "bot/rumores-del-dia" in c
    for line in (l for l in c.splitlines() if "git push" in l):
        assert "bot/rumores-del-dia" in line and "main" not in line
    assert "gh pr merge" not in c


def test_rumors_workflow_gives_the_api_key_only_to_the_collector():
    c = rumors_code()
    assert c.count("ANTHROPIC_API_KEY") == 2  # env name + secret reference, in one step
    assert c.index("ANTHROPIC_API_KEY") < c.index("rumor_collector") < c.index("pytest")
