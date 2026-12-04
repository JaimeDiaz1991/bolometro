// Pure related-bands logic (own fixtures, no data/).
import { describe, expect, it } from "vitest";
import { rankRelated, scoreRelated } from "../worker/related.js";

const TODAY = "2026-12-03";
const c = (date, city) => ({ date, city });
const band = (slug, primary, secondary, concerts, name = slug.toUpperCase()) => ({
  slug, name, styles: { primary, ...(secondary ? { secondary } : {}) }, ...(concerts ? { concerts } : {}),
});
const score = (a, b) => scoreRelated(a, b, { today: TODAY }).score;

describe("scoreRelated", () => {
  it("mismo principal = 3", () => {
    expect(score(band("a", "rock", []), band("b", "rock", []))).toBe(3);
  });
  it("principal en secundarios = 2; cruzado = 4", () => {
    expect(score(band("a", "rock", []), band("b", "jazz", ["rock"]))).toBe(2);
    expect(score(band("a", "rock", ["jazz"]), band("b", "jazz", ["rock"]))).toBe(4);
  });
  it("secundarios compartidos: 1 cada uno, sin duplicar", () => {
    expect(score(band("a", "x", ["p"]), band("b", "y", ["p"]))).toBe(1);
    expect(score(band("a", "x", ["p", "q"]), band("b", "y", ["q", "p"]))).toBe(2);
    expect(score(band("a", "x", ["p", "p"]), band("b", "y", ["p", "p"]))).toBe(1);
  });
  it("suma combinaciones", () => {
    expect(score(band("a", "rock", ["p"]), band("b", "rock", ["p"]))).toBe(4);
  });
  it("bonus ciudad: 90 dias exactos si, 91 no", () => {
    const a = band("a", "x", [], [c("2026-12-10", "Madrid")]);
    expect(score(a, band("b", "y", [], [c("2027-03-10", "Madrid")]))).toBe(1);
    expect(score(a, band("b", "y", [], [c("2027-03-11", "Madrid")]))).toBe(0);
  });
  it("bonus ciudad ignora acentos y mayusculas", () => {
    const a = band("a", "x", [], [c("2026-12-10", "M\u00e1laga")]);
    expect(score(a, band("b", "y", [], [c("2026-12-11", "malaga")]))).toBe(1);
  });
  it("ignora conciertos pasados y suma un unico punto", () => {
    const past = band("a", "x", [], [c("2026-12-01", "Madrid")]);
    expect(score(past, band("b", "y", [], [c("2026-12-01", "Madrid")]))).toBe(0);
    const many = band("a", "x", [], [c("2026-12-10", "Madrid"), c("2026-12-11", "Madrid")]);
    const r = scoreRelated(many, band("b", "y", [], [c("2026-12-10", "Madrid"), c("2026-12-12", "Madrid")]), { today: TODAY });
    expect(r.score).toBe(1);
    expect(r.reasons).toEqual(["same_city:Madrid"]);
  });
  it("reasons estables", () => {
    const r = scoreRelated(band("a", "rock", ["p", "j"]), band("b", "rock", ["p"]), { today: TODAY });
    expect(r.reasons).toEqual(["same_primary", "shared_secondary:p"]);
  });
  it("campos ausentes no rompen", () => {
    expect(score(band("a", "rock"), band("b", "rock"))).toBe(3);
  });
});

describe("rankRelated", () => {
  const base = band("base", "rock", ["p"], [c("2026-12-10", "Madrid")]);
  const rank = (others, opts = {}) => rankRelated(base, others, { today: TODAY, ...opts });

  it("excluye score 0 y el propio grupo", () => {
    const out = rank([base, band("z", "jazz", [])]);
    expect(out).toEqual([]);
  });
  it("umbral: un secundario compartido o solo la ciudad (score 1) no bastan", () => {
    expect(rank([band("s", "jazz", ["p"]), band("c", "jazz", [], [c("2026-12-11", "Madrid")])])).toEqual([]);
    expect(rank([band("s", "jazz", ["p"])], { minScore: 1 })).toHaveLength(1);
    expect(rank([band("ok", "jazz", ["rock"])]).map((r) => r.score)).toEqual([2]);
  });
  it("top 5 con 7 candidatos, por score desc", () => {
    const others = ["a", "b", "c", "d", "e", "f", "g"].map((s, i) =>
      band(s, i === 6 ? "rock" : "jazz", i < 6 ? ["rock"] : []));
    const out = rank(others);
    expect(out).toHaveLength(5);
    expect(out[0].band.slug).toBe("g");
    expect(out.map((r) => r.score)).toEqual([3, 2, 2, 2, 2]);
  });
  it("desempates: mas estilos compartidos, nombre, slug", () => {
        const x = band("x", "j", ["p", "rock"], null, "Zeta"); // shared p (1) + base primary in its secondary (2) = 3
    const sameScoreMoreStyles = band("m", "j", ["p"], [c("2026-12-11", "Madrid")], "Mmm"); // 2: one style + city
    const twoStyles = band("n", "rock", [], null, "Nnn"); // 3: same primary
    const out = rank([sameScoreMoreStyles, twoStyles, x]);
    // n and x score 3; x has 2 style matches vs 1 -> x first
    expect(out.map((r) => r.band.slug)).toEqual(["x", "n", "m"]);
    const t1 = band("s2", "rock", [], null, "Igual");
    const t2 = band("s1", "rock", [], null, "Igual");
    const t3 = band("s0", "rock", [], null, "Abel");
    expect(rank([t1, t2, t3]).map((r) => r.band.slug)).toEqual(["s0", "s1", "s2"]);
  });
  it("independiente del orden de entrada", () => {
    const others = Array.from({ length: 8 }, (_, i) => band(`b${i}`, i % 2 ? "rock" : "jazz", i % 3 ? ["p"] : [], null, `N${i % 3}`));
    const ref = rank(others).map((r) => r.band.slug);
    for (let k = 0; k < 5; k++) {
      const shuffled = [...others].sort((a, b) => ((a.slug.charCodeAt(1) * (k + 3)) % 7) - ((b.slug.charCodeAt(1) * (k + 3)) % 7));
      expect(rank(shuffled).map((r) => r.band.slug)).toEqual(ref);
    }
    expect(rank([...others].reverse()).map((r) => r.band.slug)).toEqual(ref);
  });
});
