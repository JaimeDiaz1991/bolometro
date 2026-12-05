// Coordinates of the cities (BOLO-74). Mirror of src/venues.py: same rules, same cases in the tests.
import { isHttps } from "./concerts.js";

const LAT_RANGE = [27, 44];
const LON_RANGE = [-19, 5];
const MAX_DECIMALS = 4;

function checkNumber(value, field, where, [min, max]) {
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`${where}: ${field} must be a number`);
  if (value < min || value > max) throw new Error(`${where}: ${field} out of range`);
  if (Number(value.toFixed(MAX_DECIMALS)) !== value) throw new Error(`${where}: ${field} has too many decimals`);
}

function checkEntry(record, where, withVenue) {
  if (record === null || typeof record !== "object" || Array.isArray(record)) throw new Error(`${where}: must be an object`);
  for (const field of withVenue ? ["city", "venue"] : ["city"]) {
    if (typeof record[field] !== "string" || !record[field].trim()) throw new Error(`${where}: ${field} is required`);
  }
  checkNumber(record.lat, "lat", where, LAT_RANGE);
  checkNumber(record.lon, "lon", where, LON_RANGE);
  if (!isHttps(record.source)) throw new Error(`${where}: source must be an https URL`);
}

/** Throws if the document is not valid. */
export function validateVenueCoords(data) {
  if (data === null || typeof data !== "object" || Array.isArray(data)) throw new Error("the root must be an object");
  if (typeof data.updated_on !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(data.updated_on)) throw new Error("updated_on must be YYYY-MM-DD");
  if (!Array.isArray(data.cities)) throw new Error("cities must be a list");
  const cities = new Set();
  data.cities.forEach((record, i) => {
    checkEntry(record, `cities[${i}]`, false);
    if (cities.has(record.city)) throw new Error(`cities[${i}]: duplicate city`);
    cities.add(record.city);
  });
  const venues = data.venues ?? [];
  if (!Array.isArray(venues)) throw new Error("venues must be a list");
  const pairs = new Set();
  venues.forEach((record, i) => {
    checkEntry(record, `venues[${i}]`, true);
    if (!cities.has(record.city)) throw new Error(`venues[${i}]: city has no entry in cities`);
    const key = JSON.stringify([record.city, record.venue]);
    if (pairs.has(key)) throw new Error(`venues[${i}]: duplicate venue`);
    pairs.add(key);
  });
}

/** Cities of the concerts without coordinates, sorted. */
export function missingCities(data, bands) {
  const known = new Set(data.cities.map((c) => c.city));
  const used = new Set(bands.flatMap((b) => (b.concerts ?? []).map((c) => c.city)));
  return [...used].filter((c) => !known.has(c)).sort();
}

/** (city, venue) -> { lat, lon } using the venue if it has its own coordinates, else the city; null if unknown. */
export function createCoordsLookup(data) {
  const cities = new Map((data?.cities ?? []).map((c) => [c.city, c]));
  const venues = new Map((data?.venues ?? []).map((v) => [JSON.stringify([v.city, v.venue]), v]));
  return (city, venue) => {
    const hit = venues.get(JSON.stringify([city, venue])) ?? cities.get(city);
    return hit ? { lat: hit.lat, lon: hit.lon } : null;
  };
}
