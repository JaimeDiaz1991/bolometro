// Site footer: build date, deployed version (text only) and the link to the accessibility statement.
import { BUILD_INFO } from "./build-info.js";
import { t } from "./i18n.js";
import { ACCESSIBILITY_PATH } from "./shared/paths.js";

export function renderSiteFooter(container, info = BUILD_INFO) {
  container.replaceChildren();
  const lines = [];
  if (info.date) lines.push(t("updated", { date: info.date }));
  if (info.version) lines.push(t("version", { version: info.version }));
  for (const text of lines) {
    const p = document.createElement("p");
    p.textContent = text;
    container.append(p);
  }
  const link = document.createElement("a");
  link.href = ACCESSIBILITY_PATH;
  link.setAttribute("data-link", "");
  link.textContent = t("accessibilityLink");
  const p = document.createElement("p");
  p.append(link);
  container.append(p);
}
