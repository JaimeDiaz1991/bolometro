// String templates: `html` escapes every interpolation except values that are already SafeHtml
class SafeHtml {
  constructor(value) { this.value = value; }
  toString() { return this.value; }
}
const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const render = (v) => {
  if (v instanceof SafeHtml) return v.value;
  if (Array.isArray(v)) return v.map(render).join("");
  if (v === null || v === undefined || v === false) return "";
  return String(v).replace(/[&<>"']/g, (ch) => ENTITIES[ch]);
};
// Interpolated attributes must always be quoted
export const html = (parts, ...values) => new SafeHtml(parts.reduce((out, part, i) => out + render(values[i - 1]) + part));

export const httpsUrl = (value) => (typeof value === "string" && /^https:\/\/[^\s]+$/i.test(value) ? value : null);
