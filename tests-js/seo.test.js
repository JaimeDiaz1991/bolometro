// worker/seo.js: pure functions (escape, per-page meta, head rewrite, sitemap, robots).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SITE_ORIGIN } from "../web/src/site.js";
import { buildRobots, buildSitemap, escapeHtml, pageMeta, renderHead } from "../worker/seo.js";

const html = readFileSync("web/index.html", "utf8");
const es = JSON.parse(readFileSync("web/src/locales/es.json", "utf8"));
const fill = (tpl, vars) => tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k]);
const count = (s, sub) => s.split(sub).length - 1;

describe("escapeHtml", () => {
  it("escapes & < > \" '", () => {
    expect(escapeHtml(`Guns "N" <Roses> & O'Co`)).toBe("Guns &quot;N&quot; &lt;Roses&gt; &amp; O&#39;Co");
  });
});

describe("pageMeta", () => {
  it("band texts match es.json and differ per band", () => {
    const a = pageMeta({ route: "band", name: "Alfa" });
    const b = pageMeta({ route: "band", name: "Beta" });
    expect(a.title).toBe(fill(es.bandTitle, { band: "Alfa" }));
    expect(a.description).toBe(fill(es.bandDescription, { band: "Alfa" }));
    expect(a.title).not.toBe(b.title);
    expect(a.description.length).toBeLessThanOrEqual(160);
  });

  it("style texts match es.json", () => {
    const s = pageMeta({ route: "style", name: "Punk" });
    expect(s.title).toBe(fill(es.styleTitle, { style: "Punk" }));
    expect(s.description).toBe(fill(es.styleDescription, { style: "Punk" }));
  });

  it("builds the absolute url with the shared origin and an encoded slug", () => {
    expect(pageMeta({ route: "band", name: "A", slug: "a b" }).url).toBe(`${SITE_ORIGIN}/bands/a%20b`);
    expect(pageMeta({ route: "style", name: "A", slug: "punk" }).url).toBe(`${SITE_ORIGIN}/styles/punk`);
  });
});

describe("renderHead on the real index.html", () => {
  const meta = pageMeta({ route: "band", name: `Guns "N" <Roses>`, slug: "guns" });
  const out = renderHead(html, meta);

  it("replaces title, description, og, twitter and canonical", () => {
    expect(out).toContain("Guns &quot;N&quot; &lt;Roses&gt;");
    expect(out).not.toContain("<Roses>");
    expect(out).toMatch(/<link rel="canonical" href="[^"]*\/bands\/guns">/);
    expect(out).toMatch(/<meta property="og:url" content="[^"]*\/bands\/guns">/);
    for (const key of ["description", "twitter:title", "twitter:description"]) {
      expect(out).toMatch(new RegExp(`name="${key}" content="[^"]*Roses`));
    }
    for (const key of ["og:title", "og:description"]) {
      expect(out).toMatch(new RegExp(`property="${key}" content="[^"]*Roses`));
    }
    expect(out).toMatch(/<title[^>]*>[^<]*Roses/);
  });

  it("keeps the rest untouched and does not duplicate tags", () => {
    for (const keep of ['property="og:image"', 'property="og:locale"', 'property="og:site_name"', 'name="twitter:card"']) {
      expect(out).toContain(keep);
    }
    expect(count(out, "<title")).toBe(1);
    expect(count(out, 'rel="canonical"')).toBe(1);
    expect(count(out, 'property="og:url"')).toBe(1);
  });

  it("is idempotent", () => {
    expect(renderHead(out, meta)).toBe(out);
  });

  it("adds noindex only when asked", () => {
    expect(out).not.toContain("noindex");
    const n = renderHead(html, { ...meta, noindex: true });
    expect(count(n, 'name="robots" content="noindex"')).toBe(1);
    expect(count(renderHead(n, { ...meta, noindex: true }), "noindex")).toBe(1);
  });

  it("index.html has a canonical link to the shared origin", () => {
    expect(html).toContain(`<link rel="canonical" href="${SITE_ORIGIN}/">`);
  });
});

describe("buildSitemap", () => {
  const bands = [{ slug: "a", updated_on: "2026-12-01" }, { slug: "b&c", updated_on: "2026-12-02" }, { slug: "d" }];
  const styles = [{ slug: "rock" }, { slug: "punk" }];
  const xml = buildSitemap({ bands, styles });

  it("lists home, bands and styles with absolute https urls", () => {
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    for (const p of ["/", "/bands/a", "/bands/b%26c", "/bands/d", "/styles/rock", "/styles/punk"]) {
      expect(xml).toContain(`<loc>${SITE_ORIGIN}${p}</loc>`);
    }
    expect(xml).not.toContain("b&c");
    expect(count(xml, "<url>")).toBe(6);
  });

  it("uses updated_on as lastmod (home: the latest)", () => {
    const lastmods = [...xml.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((m) => m[1]);
    expect(lastmods.every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))).toBe(true);
    expect(xml).toMatch(/<loc>[^<]+\/<\/loc>\s*<lastmod>2026-12-02<\/lastmod>/);
  });
});

describe("buildRobots", () => {
  it("points to the sitemap and blocks /api/", () => {
    const txt = buildRobots();
    expect(txt).toContain(`Sitemap: ${SITE_ORIGIN}/sitemap.xml`);
    expect(txt).toContain("Disallow: /api/");
    expect(txt).toContain("Allow: /");
  });
});

describe("shared origin", () => {
  it("head.js uses the shared constant instead of its own literal", () => {
    const head = readFileSync("web/src/head.js", "utf8");
    expect(head).toContain("SITE_ORIGIN");
    expect(head).not.toMatch(/https:\/\/bolometro/);
  });

  it("wrangler runs the Worker first for sitemap and robots", () => {
    const cfg = readFileSync("wrangler.jsonc", "utf8");
    expect(cfg).toContain('"/sitemap.xml"');
    expect(cfg).toContain('"/robots.txt"');
  });
});

import { bandNoscript as _bn, renderHead as _rh } from "../worker/seo.js";
describe("noscript de grupo (BOLO-86)", () => {
  it("escapa y sustituye el noscript", () => {
    const html = _rh("<noscript>x</noscript>", { noscript: _bn({ name: "A<b>", concerts: [{ date: "2027-01-01", city: "Madrid", venue: "Sala & Co" }] }) });
    expect(html).toContain("A&lt;b&gt;");
    expect(html).toContain("Sala &amp; Co");
    expect(html).not.toContain("<b>");
  });
  it("sin conciertos muestra aviso", () => {
    expect(_bn({ name: "A", concerts: [] })).toContain("No hay conciertos");
  });
});
