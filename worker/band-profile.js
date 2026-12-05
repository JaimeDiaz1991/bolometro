// Public profile of a band (website, social links and bio). Pure: filters instead of throwing.
// Must match the validation in src/concerts.py (SOCIAL_HOSTS, BIO_MAX_LENGTH).
import { isHttps } from "./concerts.js";

export const SOCIAL_HOSTS = {
  spotify: ["open.spotify.com"],
  youtube: ["youtube.com", "youtu.be"],
  instagram: ["instagram.com"],
  bandcamp: ["bandcamp.com"],
  x: ["x.com", "twitter.com"],
  facebook: ["facebook.com"],
};
export const BIO_MAX_LENGTH = 200;
const BIO_LANGUAGES = ["es", "en"];

function hostOk(key, url) {
  let host;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return false;
  }
  return SOCIAL_HOSTS[key].some((h) => host === h || host.endsWith(`.${h}`));
}

function cleanBio(bio) {
  if (!bio || typeof bio !== "object" || Array.isArray(bio)) return null;
  const out = {};
  for (const lang of BIO_LANGUAGES) {
    const text = bio[lang];
    if (typeof text === "string" && text.trim() && text.length <= BIO_MAX_LENGTH && !/[<>]/.test(text)) out[lang] = text;
  }
  return Object.keys(out).length ? out : null;
}

/** { website, social, bio } with stable defaults (null, {}, null). */
export function sanitizeProfile(band) {
  const social = {};
  const raw = band?.social && typeof band.social === "object" ? band.social : {};
  for (const [key, url] of Object.entries(raw)) {
    if (Object.hasOwn(SOCIAL_HOSTS, key) && isHttps(url) && hostOk(key, url)) social[key] = url;
  }
  return { website: isHttps(band?.website) ? band.website : null, social, bio: cleanBio(band?.bio) };
}
