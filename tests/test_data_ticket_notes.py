"""BOLO-102: every upcoming concert in data/bands has an official ticket_url or a ticket_note."""
import datetime as dt

import pytest

from src.concerts import check_ticket_notes, load_bands


def test_every_upcoming_concert_has_ticket_url_or_note():
    # Real date: a concert that becomes past never fails this rule
    bands = load_bands()
    check_ticket_notes(((slug, c) for slug, (_, concerts) in bands.items() for c in concerts), dt.date.today())


def test_rule_with_injected_date():
    bands = load_bands()
    pairs = [(slug, c) for slug, (_, concerts) in bands.items() for c in concerts]
    check_ticket_notes(pairs, dt.date(2026, 12, 4))
    # In the far future every concert is past: nothing is required
    check_ticket_notes(pairs, dt.date(2100, 1, 1))
    # A concert without url or note is detected while upcoming
    c = next(c for _, c in pairs if c.ticket_url)
    from dataclasses import replace
    bare = replace(c, ticket_url=None, ticket_note=None)
    with pytest.raises(ValueError):
        check_ticket_notes([("x", bare)], c.date)
    check_ticket_notes([("x", bare)], c.date + dt.timedelta(days=1))


def test_no_affiliate_links_in_data():
    from src.ticketing import unwrap_affiliate
    for slug, (_, concerts) in load_bands().items():
        for c in concerts:
            if c.ticket_url:
                assert unwrap_affiliate(c.ticket_url) == c.ticket_url, f"{slug} {c.date}: affiliate/tracking link"
