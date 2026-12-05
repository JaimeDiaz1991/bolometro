// Audits the built HTML (dist/index.html, dist/404.html) against the CSP (BOLO-98):
// no inline scripts (except ld+json data blocks), no <style>, no style= or on*= attributes, no javascript:, no <base>.
// Also checks the built JS/CSS for eval, new Function and external @import/url(). Run after `npm run build`.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export function auditHtml(html, name) {
  const problems = [];
  for (const m of html.matchAll(/<script\b([^>]*)>/gi)) {
    const attrs = m[1];
    if (!/\bsrc\s*=/.test(attrs) && !/type\s*=\s*["']application\/ld\+json["']/i.test(attrs)) problems.push(`${name}: inline <script>`);
  }
  if (/<style\b/i.test(html)) problems.push(`${name}: <style>`);
  if (/<[^>]+\sstyle\s*=/i.test(html)) problems.push(`${name}: style= attribute`);
  if (/<[^>]+\son[a-z]+\s*=/i.test(html)) problems.push(`${name}: on*= attribute`);
  if (/javascript:/i.test(html)) problems.push(`${name}: javascript:`);
  if (/<base\b/i.test(html)) problems.push(`${name}: <base>`);
  return problems;
}

export function auditAsset(code, name) {
  const problems = [];
  if (/@import\s+(url\()?["']?https?:/i.test(code) || /url\(\s*["']?https?:/i.test(code)) problems.push(`${name}: external @import/url()`);
  if (/\beval\(|new Function\(/.test(code)) problems.push(`${name}: eval/new Function`);
  return problems;
}

export function auditDist(dist = "dist") {
  const problems = [];
  for (const f of ["index.html", "404.html"]) {
    const p = join(dist, f);
    if (!existsSync(p)) problems.push(`${f}: missing (run npm run build)`);
    else problems.push(...auditHtml(readFileSync(p, "utf8"), f));
  }
  const assets = join(dist, "assets");
  if (existsSync(assets)) {
    for (const f of readdirSync(assets)) {
      if (/\.(js|css)$/.test(f)) problems.push(...auditAsset(readFileSync(join(assets, f), "utf8"), `assets/${f}`));
    }
  }
  return problems;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const problems = auditDist();
  if (problems.length) {
    console.error(problems.join("\n"));
    process.exit(1);
  }
  console.log("check:csp OK");
}
