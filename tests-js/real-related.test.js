// Con los datos reales: los grupos nuevos tienen relacionados (ginebras comparte estilo punk).
import { describe, expect, it } from "vitest";
import { defaultRepository as repo } from "../worker/repository.js";

describe("related con datos reales", () => {
  it.each(["talco", "lagwagon"])("%s tiene al menos un relacionado", async (slug) => {
    const rel = await repo.related(slug, { today: "2026-01-01" });
    expect(rel.length).toBeGreaterThan(0);
  });
  it("talco y lagwagon relacionan con ginebras (estilo punk)", async () => {
    for (const slug of ["talco", "lagwagon"]) {
      const rel = await repo.related(slug, { today: "2026-01-01" });
      expect(JSON.stringify(rel)).toContain("ginebras");
    }
  });
});
