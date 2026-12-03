// Site footer: build date and deployed version (text only).
import { BUILD_INFO } from "./build-info.js";
import { t } from "./i18n.js";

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
}
