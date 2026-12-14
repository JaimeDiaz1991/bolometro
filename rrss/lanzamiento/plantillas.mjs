// The six launch slides. Colors arrive as token values; every text comes from textos.json or data/.
const escape = (value) => String(value).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const text = (tag, cls, value, fit = false) => `<${tag} class="${cls}" data-text${fit ? " data-fit" : ""}>${escape(value)}</${tag}>`;

export const css = ({ paper, ink, red, grain }) => `
:root{--paper:${paper};--ink:${ink};--red:${red}}
.frame{background:url(${grain}),var(--paper);color:var(--ink);font-family:Archivo}
.frame:has(>.dark):not(:has(>.bg)){background:url(${grain}),radial-gradient(circle at 50% 0,var(--red),var(--ink) 70%)}
.frame:has(>.hot):not(:has(>.bg)){background:url(${grain}),var(--red)}
.content{position:absolute;inset:80px;display:flex;flex-direction:column;gap:32px}
.card{background:var(--paper);color:var(--ink);padding:40px;border:6px solid var(--ink);box-shadow:16px 16px 0 var(--red)}
.card,.content>*{flex:none}
.card.fit{align-self:flex-start;padding:20px 32px}
.card{display:flex;flex-direction:column;gap:24px}
h1,h2,li{font-family:Anton;font-weight:400;text-transform:uppercase;list-style:none}
h1{font-size:140px;line-height:1.08;text-wrap:balance}
h2{font-size:92px;line-height:1.12;text-wrap:balance}
.kicker{font-weight:800;font-size:34px;letter-spacing:.14em;text-transform:uppercase}
.note{font-weight:700;font-size:40px;line-height:1.3}
.big li{font-size:130px;line-height:1.2;border-bottom:8px solid var(--ink)}
.rows li{font-size:64px;line-height:1.25;white-space:nowrap;overflow:hidden;border-bottom:4px solid var(--ink)}
.logo{width:220px;height:220px}
.logo svg{display:block;width:100%;height:100%}
.push{margin-top:auto}
.phone{align-self:center;width:390px;height:812px;padding:16px;border-radius:56px;background:var(--ink);box-shadow:16px 16px 0 var(--red)}
.phone img,.phone div{display:block;width:100%;height:100%;border-radius:42px;background:var(--paper);object-fit:cover;object-position:top}`;

const list = (cls, values) => `<ul class="${cls}">${values.map((v) => text("li", "", v, true)).join("")}</ul>`;

export function slides({ texts, data, logo, shot }) {
  const { cover, agenda, filters, cities, bands, end } = texts;
  const head = (t) => text("p", "kicker", t.kicker) + text("h2", "", t.title);
  const more = (t, n) => (n > 0 ? text("p", "note", t.more.replace("{n}", n)) : "");
  // The tone only shows without a generated background, which covers it. Text always sits on paper.
  const page = (id, tone, body) => ({ id, html: `<div class="content ${tone}">${body}</div>` });
  const card = (body, cls = "") => `<div class="card ${cls}">${body}</div>`;
  return [
    page("01-portada", "dark", `<div class="logo">${logo}</div>${card(text("p", "kicker", texts.brand), "fit")}
${card(text("h1", "", cover.title) + text("p", "kicker", cover.kicker), "push")}`),
    page("02-agenda", "", `${card(head(agenda))}${card(list("big", agenda.items))}${card(text("p", "note", agenda.note), "push")}`),
    page("03-filtros", "hot", `${card(head(filters))}<div class="phone">${shot ? `<img alt="" src="${shot}">` : "<div></div>"}</div>`),
    page("04-ciudades", "", card(head(cities) + list("rows", data.cities) + more(cities, data.moreCities))),
    page("05-grupos", "dark", card(`${head(bands)}${list("rows", data.bands)}${more(bands, data.moreBands)}
${text("p", "kicker", bands.styles)}${text("p", "note", data.styles.join(" · "))}`)),
    page("06-cierre", "hot", `<div class="logo">${logo}</div>${card(text("h1", "", end.title) + text("p", "note", end.note), "push")}
${card(text("p", "kicker", end.ai), "fit")}`),
  ];
}
