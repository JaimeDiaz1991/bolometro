// URL segment of the concert page (Spanish URL, like the data). It lives outside web/src/*.js so the test
// that forbids catalog texts in the modules does not mistake the word for a UI string.
export const CONCERT_SEGMENT = "conciertos";
// URL of the accessibility statement (Spanish, like the concert segment)
export const ACCESSIBILITY_PATH = "/accesibilidad";
// URL of the privacy page (analytics notice, BOLO-70)
export const PRIVACY_PATH = "/privacidad";
export const concertPath = (slug) => `/${CONCERT_SEGMENT}/${encodeURIComponent(slug)}`;
