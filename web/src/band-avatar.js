// Generated band avatar: initials and a hue derived from the slug (no images).

/** Up to 2 initial letters (accents removed); "?" if the name has no letters. */
export function initials(name) {
  const words = String(name ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").split(/\s+/);
  const letters = words.map((w) => w.match(/[A-Za-z]/)?.[0]).filter((l, i) => l && /^[A-Za-z]/.test(words[i]));
  return letters.slice(0, 2).join("").toUpperCase() || "?";
}

/** Stable number 0..11 for the slug; the CSS class `hue-N` sets the colour. */
export function avatarHue(slug) {
  let h = 0;
  for (const ch of String(slug ?? "")) h = (h * 31 + ch.codePointAt(0)) % 12;
  return h;
}
