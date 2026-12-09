"""Diff between two versions of the band files and application to each concert's `history` (BOLO-75).

Pure logic (`diff_band`, `apply_changes`) plus a small CLI. It never runs in CI and never touches
data/ unless `--apply` is given:

    python3 -m src.changes --base <git-ref|directory> [--apply] [--today YYYY-MM-DD]

Without --apply it only prints a report. Ambiguous cases are reported and never applied.
"""
import argparse
import copy
import datetime as dt
import json
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

from src.concerts import DATA_DIR, HISTORY_MAX

ROOT = Path(__file__).resolve().parent.parent

# Fields compared between two versions of the same concert (they match HISTORY_CHANGES)
FIELDS = ("status", "date", "venue", "time", "ticket_url")
# Changes in `sale` (BOLO-144), computed apart in _diff_pair: on_sale_at, presales and channels by name
TEXT_MAX = 100


@dataclass(frozen=True)
class Change:
    slug: str
    kind: str  # "changed" | "added" | "removed" | "ambiguous"
    city: str
    date: str  # date in the new version (old one for "removed"; first old date for "ambiguous")
    venue: str = ""
    field: Optional[str] = None  # one of FIELDS or on_sale/presale/channel, only for "changed"
    from_value: Optional[str] = None
    to: Optional[str] = None
    index: Optional[int] = None  # position of the concert in the new file ("changed" and "added")
    detail: str = ""  # human text for "ambiguous"


def _value(concert, field):
    value = concert.get(field)
    return None if value in (None, "") else value


def _text(field, value):
    """Plain text valid for a history entry: no scheme in URLs, no < >, at most TEXT_MAX chars."""
    if value is None:
        return None
    text = str(value)
    if field == "ticket_url" and text.startswith("https://"):
        text = text[len("https://"):]
    text = text.replace("<", "%3C").replace(">", "%3E")
    return text if len(text) <= TEXT_MAX else text[:TEXT_MAX - 1] + "…"


def _pair_same_key(old, new, old_ids, new_ids):
    """Pairs concerts with the same (city, date): by venue first, then by position if the counts match."""
    pairs = []
    keys = {(old[i]["city"], old[i]["date"]) for i in old_ids}
    for key in sorted(keys):
        olds = [i for i in old_ids if (old[i]["city"], old[i]["date"]) == key]
        news = [j for j in new_ids if (new[j]["city"], new[j]["date"]) == key]
        for i in list(olds):
            match = next((j for j in news if new[j]["venue"] == old[i]["venue"]), None)
            if match is not None:
                pairs.append((i, match))
                olds.remove(i)
                news.remove(match)
        if len(olds) == len(news):  # the rest by position
            pairs.extend(zip(olds, news))
    return pairs


def _sale_names(concert, key):
    """Names of the presales or channels of a concert (BOLO-144), in order and without repeats."""
    items = (concert.get("sale") or {}).get(key) or []
    return list(dict.fromkeys(i.get("name") for i in items if isinstance(i, dict) and i.get("name")))


def _diff_pair(slug, old, new, index):
    make = lambda field, a, b: Change(slug, "changed", new["city"], new["date"], new["venue"], field=field,
                                      from_value=a, to=b, index=index)
    result = [make(f, _value(old, f), _value(new, f)) for f in FIELDS if _value(old, f) != _value(new, f)]
    old_on, new_on = (old.get("sale") or {}).get("on_sale_at"), (new.get("sale") or {}).get("on_sale_at")
    if old_on != new_on:
        result.append(make("on_sale", old_on, new_on))
    # presales and channels: one change per name added or removed
    for field, key in (("presale", "presales"), ("channel", "channels")):
        before, after = _sale_names(old, key), _sale_names(new, key)
        result.extend(make(field, name, None) for name in before if name not in after)
        result.extend(make(field, None, name) for name in after if name not in before)
    return result


def diff_band(old, new):
    """Changes between two versions of a band file (dicts). Does not modify the inputs."""
    slug = new.get("slug") or old.get("slug") or ""
    old_list, new_list = old.get("concerts", []), new.get("concerts", [])
    pairs = _pair_same_key(old_list, new_list, range(len(old_list)), range(len(new_list)))
    old_left = [i for i in range(len(old_list)) if i not in {p[0] for p in pairs}]
    new_left = [j for j in range(len(new_list)) if j not in {p[1] for p in pairs}]

    result = []
    # Leftovers by city: 1 old + 1 new with the same venue = the date changed; more is ambiguous
    for city in sorted({old_list[i]["city"] for i in old_left} | {new_list[j]["city"] for j in new_left}):
        olds = [i for i in old_left if old_list[i]["city"] == city]
        news = [j for j in new_left if new_list[j]["city"] == city]
        if len(olds) == 1 and len(news) == 1 and old_list[olds[0]]["venue"] == new_list[news[0]]["venue"]:
            pairs.append((olds[0], news[0]))
        elif olds and news:
            dates = lambda lst, ids: ", ".join(lst[k]["date"] for k in ids)
            result.append(Change(
                slug, "ambiguous", city, old_list[olds[0]]["date"], index=None,
                detail=f"old dates: {dates(old_list, olds)}; new dates: {dates(new_list, news)}"))
        else:
            result.extend(Change(slug, "removed", city, old_list[i]["date"], old_list[i]["venue"]) for i in olds)
            result.extend(Change(slug, "added", city, new_list[j]["date"], new_list[j]["venue"], index=j) for j in news)

    for i, j in sorted(pairs, key=lambda p: p[1]):
        result = _diff_pair(slug, old_list[i], new_list[j], j) + result
    order = {"changed": 0, "added": 1, "removed": 2, "ambiguous": 3}
    return sorted(result, key=lambda c: (order[c.kind], c.index if c.index is not None else -1, c.date))


def apply_changes(new, found, today):
    """Copy of `new` with the "changed" items added to each concert's history (date = today).

    Idempotent: an entry with the same (change, from, to) is never added twice. Keeps the 10 most recent.
    The "added" concerts get `announced_on` = today (without overwriting an existing one).
    """
    out = copy.deepcopy(new)
    for change in found:
        if change.kind == "added" and change.index is not None:
            out["concerts"][change.index].setdefault("announced_on", today.isoformat())
        if change.kind != "changed":
            continue
        entry = {"on": today.isoformat(), "change": change.field,
                 "from": _text(change.field, change.from_value), "to": _text(change.field, change.to)}
        record = out["concerts"][change.index]
        history = record.get("history") or []
        if any((h["change"], h["from"], h["to"]) == (entry["change"], entry["from"], entry["to"]) for h in history):
            continue
        record["history"] = [entry, *history][:HISTORY_MAX]
    return out


# --- Reading the base version ---

def _git(repo_root, *args):
    return subprocess.run(["git", "-C", str(repo_root), *args], capture_output=True, text=True)


def _read_base(base, data_dir, repo_root):
    """{slug: data} of the base version: a directory with <slug>.json files or a git ref."""
    if Path(base).is_dir():
        return {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in sorted(Path(base).glob("*.json"))}
    rel = Path(data_dir).resolve().relative_to(Path(repo_root).resolve()).as_posix()
    listing = _git(repo_root, "ls-tree", "--name-only", base, f"{rel}/")
    if listing.returncode != 0:
        raise ValueError(f"--base is neither a directory nor a git ref: {base!r}")
    bands = {}
    for line in listing.stdout.split():
        if line.endswith(".json"):
            shown = _git(repo_root, "show", f"{base}:{line}")
            bands[Path(line).stem] = json.loads(shown.stdout)
    return bands


def compute(data_dir, base, repo_root=ROOT):
    """All the changes between `base` and the files in data_dir, band by band."""
    old = _read_base(base, data_dir, repo_root)
    found = []
    for path in sorted(Path(data_dir).glob("*.json")):
        new = json.loads(path.read_text(encoding="utf-8"))
        if path.stem in old:
            found.extend(diff_band(old[path.stem], new))
    return found


def render_text(found):
    if not found:
        return "No changes.\n"
    lines = []
    for c in found:
        where = f"{c.slug} {c.date} {c.city}"
        if c.kind == "changed":
            lines.append(f"[changed] {where}: {c.field}: {c.from_value} -> {c.to}")
        elif c.kind == "ambiguous":
            lines.append(f"[ambiguous, NOT applied] {where}: {c.detail}")
        else:
            lines.append(f"[{c.kind}] {where} ({c.venue}), no history entry")
    return "\n".join(lines) + "\n"


def main(argv=None):
    parser = argparse.ArgumentParser(description="Reports (and optionally records) changes between two versions of data/bands.")
    parser.add_argument("--base", required=True, metavar="REF|DIR", help="git ref or directory with the previous version")
    parser.add_argument("--data-dir", default=str(DATA_DIR / "bands"))
    parser.add_argument("--apply", action="store_true", help="write the changes into each concert's history")
    parser.add_argument("--today", help="YYYY-MM-DD (default: today)")
    args = parser.parse_args(argv)
    today = dt.date.fromisoformat(args.today) if args.today else dt.date.today()
    try:
        found = compute(args.data_dir, args.base)
    except ValueError as error:
        parser.error(str(error))
    sys.stdout.write(render_text(found))
    if args.apply:
        for path in sorted(Path(args.data_dir).glob("*.json")):
            mine = [c for c in found if c.slug == path.stem and c.kind in ("changed", "added")]
            if not mine:
                continue
            data = json.loads(path.read_text(encoding="utf-8"))
            updated = apply_changes(data, mine, today)
            if updated != data:
                path.write_text(json.dumps(updated, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
