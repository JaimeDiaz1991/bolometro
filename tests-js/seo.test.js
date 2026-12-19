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
    expect(count(xml, "<url>")).toBe(20); // 10 pages x 2 languages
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
    expect(cfg).toContain('"run_worker_first": ["/*"]');
    expect(cfg).toContain('"run_worker_first": ["/*"]');
  });
});


describe("SEO multidioma (BOLO-72)", () => {
  const en = JSON.parse(readFileSync("web/src/locales/en.json", "utf8"));

  it("pageMeta en: texts from en.json, canonical with /en and 3 alternates", () => {
    const m = pageMeta({ route: "band", name: "Alfa", slug: "a", lang: "en" });
    expect(m.title).toBe(fill(en.bandTitle, { band: "Alfa" }));
    expect(m.description).toBe(fill(en.bandDescription, { band: "Alfa" }));
    expect(m.url).toBe(`${SITE_ORIGIN}/en/bands/a`);
    expect(m.lang).toBe("en");
    expect(m.alternates).toEqual([
      { hreflang: "es", href: `${SITE_ORIGIN}/bands/a` },
      { hreflang: "en", href: `${SITE_ORIGIN}/en/bands/a` },
      { hreflang: "x-default", href: `${SITE_ORIGIN}/bands/a` },
    ]);
    const s = pageMeta({ route: "style", name: "Punk", slug: "punk", lang: "en" });
    expect(s.title).toBe(fill(en.styleTitle, { style: "Punk" }));
  });

  it("pageMeta en for the other routes", () => {
    expect(pageMeta({ route: "home", lang: "en" })).toMatchObject({ title: en.pageTitle, description: en.metaDescription, url: `${SITE_ORIGIN}/en` });
    expect(pageMeta({ route: "accessibility", lang: "en" }).title).toBe(en.accessibilityTitle);
    expect(pageMeta({ route: "privacy", lang: "en" }).url).toBe(`${SITE_ORIGIN}/en/privacidad`);
    const c = pageMeta({ route: "concert", name: "Alfa", city: "Madrid", date: "2027-01-01", slug: "s", lang: "en" });
    expect(c.title).toContain("Alfa in Madrid (2027-01-01)");
    expect(c.url).toBe(`${SITE_ORIGIN}/en/conciertos/s`);
  });

  it("noindex routes have no alternates in either language", () => {
    for (const lang of ["es", "en"]) {
      for (const route of ["favorites", "metrics"]) {
        const m = pageMeta({ route, lang });
        expect(m.noindex).toBe(true);
        expect(m.alternates).toBeUndefined();
      }
    }
    expect(pageMeta({ route: "favorites", lang: "en" }).url).toBe(`${SITE_ORIGIN}/en/favorites`);
  });

  it("pageMeta es home carries no texts (index.html keeps its own)", () => {
    const m = pageMeta({ route: "home" });
    expect(m.title).toBeUndefined();
    expect(m.url).toBe(`${SITE_ORIGIN}/`);
  });

  it("renderHead sets <html lang>, og:locale and alternates once, escaped", () => {
    const alternates = [{ hreflang: "es", href: "https://x.test/a?b=1&c=2" }, { hreflang: "en", href: "https://x.test/en/a" }];
    const once = renderHead(html, { lang: "en", alternates });
    expect(once).toContain('<html lang="en">');
    expect(once).toContain('property="og:locale" content="en_GB"');
    expect(count(once, 'rel="alternate" hreflang')).toBe(2);
    expect(once).toContain("b=1&amp;c=2");
    const twice = renderHead(once, { lang: "es", alternates });
    expect(count(twice, 'rel="alternate" hreflang')).toBe(2);
    expect(twice).toContain('<html lang="es">');
    expect(twice).toContain('content="es_ES"');
  });

  it("sitemap: xhtml namespace, one url per language with es/en/x-default, no favorites or metrics", () => {
    const xml = buildSitemap({ bands: [{ slug: "a" }], styles: [{ slug: "rock" }], concerts: [{ slug: "c1", checked_on: "2026-12-01" }] });
    expect(xml).toContain('xmlns:xhtml="http://www.w3.org/1999/xhtml"');
    expect(xml).toContain(`<loc>${SITE_ORIGIN}/en/bands/a</loc>`);
    expect(xml).toContain(`<loc>${SITE_ORIGIN}/en</loc>`);
    expect(xml).toContain(`<xhtml:link rel="alternate" hreflang="x-default" href="${SITE_ORIGIN}/bands/a"/>`);
    expect(xml).toContain(`<xhtml:link rel="alternate" hreflang="en" href="${SITE_ORIGIN}/en/conciertos/c1"/>`);
    expect(count(xml, "<url>") * 3).toBe(count(xml, "<xhtml:link"));
    expect(xml).not.toMatch(/favorites|metrics/);
  });


});
