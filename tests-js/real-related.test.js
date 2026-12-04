// Con los datos reales: los grupos nuevos tienen relacionados (BOLO-64: ginebras ya no es punk).
import { describe, expect, it } from "vitest";
import { defaultRepository as repo } from "../worker/repository.js";

describe("related con datos reales", () => {
  it.each(["talco", "lagwagon"])("%s tiene al menos un relacionado", async (slug) => {
    const rel = await repo.related(slug, { today: "2026-01-01" });
    expect(rel.length).toBeGreaterThan(0);
  });
  it("ginebras es indie/pop (BOLO-64): is not related to lagwagon but is related to viva-suecia", async () => {
    const lag = await repo.related("lagwagon", { today: "2026-01-01" });
    expect(JSON.stringify(lag)).not.toContain("ginebras");
    const viva = await repo.related("viva-suecia", { today: "2026-01-01" });
    expect(JSON.stringify(viva)).toContain("ginebras");
  });
});
