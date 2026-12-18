// BOLO-233: known slugs of e2e/fixtures/data (the specs no longer discover them from the API).
export const FIXTURE_TARGETS = {
  band: "grupo-alfa",
  style: "punk",
  concert: "grupo-alfa-madrid-sala-ejemplo-centro-2026-12-10",
  city: "Barcelona", // an area that groups two municipalities
  emptyStyle: "metal", // no upcoming concerts
  pastConcert: "grupo-epsilon-madrid-sala-ejemplo-norte-2026-11-20",
};

/** Every band of the fixture, sorted by slug. */
export const FIXTURE_BANDS = ["grupo-alfa", "grupo-beta", "grupo-delta", "grupo-epsilon", "grupo-gamma"];
