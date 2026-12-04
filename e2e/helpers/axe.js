// Ejecuta axe con las etiquetas WCAG 2.2 AA y falla con violaciones serious/critical.
import AxeBuilder from "@axe-core/playwright";
import { expect } from "@playwright/test";

export const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const BLOCKING = new Set(["serious", "critical"]);

const summary = (violations) =>
  violations.map((v) => `${v.impact} ${v.id}: ${v.help}\n${v.nodes.slice(0, 3).map((n) => `    ${n.target.join(" ")}`).join("\n")}`).join("\n");

/** Analiza la página. Las violaciones moderate/minor se anotan en el informe; serious/critical rompen el test. */
export async function expectNoSeriousViolations(page, testInfo, selector) {
  let builder = new AxeBuilder({ page }).withTags(WCAG_TAGS);
  if (selector) builder = builder.include(selector);
  const { violations } = await builder.analyze();
  const blocking = violations.filter((v) => BLOCKING.has(v.impact));
  for (const v of violations.filter((v) => !BLOCKING.has(v.impact))) {
    testInfo.annotations.push({ type: `axe-${v.impact}`, description: `${v.id}: ${v.help}` });
  }
  expect(blocking, summary(blocking)).toEqual([]);
}
