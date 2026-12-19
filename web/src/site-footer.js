// Site footer: build date, deployed version (text only) and the link to the accessibility statement.
import { BUILD_INFO } from "./build-info.js";
import { localHref, t } from "./i18n.js";
import { openConsentSettings } from "./consent-banner.js";
import { ACCESSIBILITY_PATH, RUMORS_PATH, PRIVACY_PATH, SUGGEST_PATH } from "./shared/paths.ts";

export function renderSiteFooter(container, info = BUILD_INFO, data = null) {
  container.replaceChildren();
  const colophon = document.createElement("p");
  colophon.className = "colophon";
  colophon.textContent = t("colophon");
  container.append(colophon);
  const lines = [];
  const hosts = [...new Set((data?.sources ?? []).map((u) => { try { return new URL(u).hostname; } catch { return null; } }).filter(Boolean))];
  if (hosts.length) lines.push(t("footerSources", { hosts: hosts.join(", ") }));
  if (data?.updated_on) lines.push(t("dataUpdated", { date: data.updated_on }));
  if (info.date) lines.push(t("updated", { date: info.date }));
  if (info.version) lines.push(t("version", { version: info.version }));
  for (const text of lines) {
    const p = document.createElement("p");
    p.textContent = text;
    container.append(p);
  }
  const link = document.createElement("a");
  link.href = localHref(ACCESSIBILITY_PATH);
  link.setAttribute("data-link", "");
  link.textContent = t("accessibilityLink");
  const privacy = document.createElement("a");
  privacy.href = localHref(PRIVACY_PATH);
  privacy.setAttribute("data-link", "");
  privacy.textContent = t("privacyFooterLink");
  const suggest = document.createElement("a");
  suggest.href = localHref(SUGGEST_PATH);
  suggest.setAttribute("data-link", "");
  suggest.textContent = t("suggestBand");
  const rumors = document.createElement("a");
  rumors.href = localHref(RUMORS_PATH);
  rumors.setAttribute("data-link", "");
  rumors.textContent = t("navRumors");
  const prefs = document.createElement("button");
  prefs.type = "button";
  prefs.className = "link-button";
  prefs.textContent = t("consentSettings");
  prefs.addEventListener("click", () => openConsentSettings(prefs));
  const p = document.createElement("p");
  p.append(rumors, " · ", link, " · ", privacy, " · ", suggest, " · ", prefs);
  container.append(p);
}
