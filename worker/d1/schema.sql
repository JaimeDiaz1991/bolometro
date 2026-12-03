-- ILLUSTRATIVE ONLY: this file is not executed and is not used at runtime.
-- It documents what a D1 (SQLite) model equivalent to data/*.json could look like (spike BOLO-37).
-- There is no d1_databases binding in wrangler.jsonc.

CREATE TABLE styles (
  slug    TEXT PRIMARY KEY,
  parent  TEXT REFERENCES styles(slug),
  name_es TEXT NOT NULL,
  name_en TEXT NOT NULL
);

CREATE TABLE bands (
  slug       TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  updated_on TEXT NOT NULL -- ISO date YYYY-MM-DD
);

-- is_primary = 1 for the band's primary style, 0 for secondary ones
CREATE TABLE band_styles (
  band_slug  TEXT NOT NULL REFERENCES bands(slug),
  style_slug TEXT NOT NULL REFERENCES styles(slug),
  is_primary INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (band_slug, style_slug)
);

CREATE TABLE band_sources (
  band_slug TEXT NOT NULL REFERENCES bands(slug),
  url       TEXT NOT NULL,
  PRIMARY KEY (band_slug, url)
);

CREATE TABLE concerts (
  id         INTEGER PRIMARY KEY,
  band_slug  TEXT NOT NULL REFERENCES bands(slug),
  date       TEXT NOT NULL, -- ISO date YYYY-MM-DD
  time       TEXT,          -- HH:MM or NULL
  doors      TEXT,          -- HH:MM or NULL
  city       TEXT NOT NULL,
  venue      TEXT NOT NULL,
  ticket_url TEXT,
  source     TEXT NOT NULL,
  checked_on TEXT NOT NULL
);

CREATE TABLE concert_confirmations (
  concert_id INTEGER NOT NULL REFERENCES concerts(id),
  url        TEXT NOT NULL,
  PRIMARY KEY (concert_id, url)
);

CREATE INDEX idx_concerts_date      ON concerts(date);
CREATE INDEX idx_concerts_band_date ON concerts(band_slug, date);
CREATE INDEX idx_band_styles_style  ON band_styles(style_slug);
