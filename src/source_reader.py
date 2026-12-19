"""Reusable source reader (BOLO-183; the rumor collector, BOLO-189, uses it too).

The text of a web page is DATA, never instructions: here it is only turned into
clean plain text and structured fields, and nothing in it is ever executed or obeyed.
"""
import re
import urllib.request
from dataclasses import dataclass
from urllib.parse import urlparse

from src.ticketing import _PageReader, _events

DEFAULT_TIMEOUT = 10
DEFAULT_MAX_BYTES = 1_000_000
TEXT_MAX = 200

_TAGS = re.compile(r"<[^>]*>")
_CONTROL = re.compile(r"[\x00-\x1f\x7f-\x9f]")


@dataclass(frozen=True)
class Page:
    text: str  # visible text, whitespace collapsed
    events: tuple  # schema.org *Event objects found in JSON-LD (raw dicts)


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    """A redirect could leak the API key to another host: fail instead of following it."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise ValueError(f"redirect not followed ({code})")


def _urlopen(url, timeout, max_bytes):
    if urlparse(url).scheme != "https":
        raise ValueError("only https:// URLs can be fetched")
    request = urllib.request.Request(url, headers={"User-Agent": "bolometro-radar"})
    opener = urllib.request.build_opener(_NoRedirect)
    with opener.open(request, timeout=timeout) as response:
        return response.read(max_bytes + 1)


def fetch(url, opener=None, timeout=DEFAULT_TIMEOUT, max_bytes=DEFAULT_MAX_BYTES):
    """Downloads a page as text. Only https; `opener(url, timeout, max_bytes) -> bytes` can be injected (tests)."""
    if urlparse(url).scheme != "https" or not urlparse(url).hostname:
        raise ValueError(f"only https:// URLs can be fetched: {url!r}")
    data = (opener or _urlopen)(url, timeout, max_bytes)
    if len(data) > max_bytes:
        raise ValueError(f"response larger than {max_bytes} bytes: {url!r}")
    return data.decode("utf-8", errors="replace")


def read_page(html):
    """Visible text and JSON-LD events of an HTML page. Never raises on broken markup."""
    reader = _PageReader()
    try:
        reader.feed(html if isinstance(html, str) else "")
        reader.close()
    except Exception:  # use what was read so far
        pass
    return Page(text=" ".join(" ".join(reader.text).split()), events=tuple(_events(reader.blocks)))


def read_text(html):
    return read_page(html).text


def sanitize(text, max_len=TEXT_MAX):
    """Plain text safe to store: no tags, control chars, '<' or '>', single spaces, limited length."""
    if not isinstance(text, str):
        return ""
    clean = _CONTROL.sub(" ", _TAGS.sub(" ", text)).replace("<", " ").replace(">", " ")
    return " ".join(clean.split())[:max_len].strip()
