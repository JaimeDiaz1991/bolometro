// Feedback forms (BOLO-79): «Suggest a band» and «Report an error». DOM API only, text nodes only.
import { t } from "./i18n.js";
import { mountTurnstile } from "./turnstile.js";

export const feedbackApi = { send: (payload) => fetch("/api/feedback", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) }) };
const FIELDS = ["date", "venue", "price", "tickets", "cancelled"];

function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

function labelled(id, text, control) {
  return el("div", { class: "feedback-field" }, el("label", { for: id }, text), control);
}

/** type: "suggest_band" | "report_error". `slug` for the report, `name` to prefill the band. `onDone` after sending. */
export function renderFeedbackForm({ type, slug = "", name = "", idPrefix = "feedback", onDone = () => {} }) {
  const status = el("p", { id: `${idPrefix}-status`, class: "feedback-status", role: "status", "aria-live": "polite" });
  const fields = [];
  const read = {};
  const input = (key, attrs) => {
    const control = el("input", { id: `${idPrefix}-${key}`, name: key, ...attrs });
    read[key] = () => control.value;
    return control;
  };
  if (type === "suggest_band") {
    const nameInput = input("name", { type: "text", required: "", maxlength: "80", autocomplete: "off" });
    nameInput.value = name;
    fields.push(labelled(`${idPrefix}-name`, t("feedbackBandName"), nameInput));
    fields.push(labelled(`${idPrefix}-url`, t("feedbackBandUrl"), input("url", { type: "url", required: "", maxlength: "300", placeholder: "https://" })));
  } else {
    const select = el("select", { id: `${idPrefix}-field`, name: "field", required: "" }, ...FIELDS.map((f) => el("option", { value: f }, t(`feedbackField_${f}`))));
    read.field = () => select.value;
    const text = el("textarea", { id: `${idPrefix}-text`, name: "text", maxlength: "300", rows: "3" });
    read.text = () => text.value;
    fields.push(labelled(`${idPrefix}-field`, t("feedbackField"), select), labelled(`${idPrefix}-text`, t("feedbackText"), text));
  }
  // Honeypot: hidden from people (and from assistive tech) by CSS class; bots fill it in
  const hp = el("input", { type: "text", name: "website_hp", tabindex: "-1", autocomplete: "off" });
  const hpBox = el("div", { class: "feedback-hp", "aria-hidden": "true" }, hp);
  const widget = el("div", { class: "feedback-widget" });
  const submit = el("button", { type: "submit" }, t("feedbackSend"));
  const form = el("form", { class: "feedback-form", novalidate: "" }, ...fields, hpBox, widget, el("p", { class: "feedback-privacy" }, t("feedbackPrivacy")), submit, status);
  // Turnstile mounts once, on first use of the form (not when the list is painted)
  let turnstile = null;
  const ensureMounted = () => { turnstile ??= mountTurnstile(widget); return turnstile; };
  form.addEventListener("focusin", ensureMounted);
  form.ensureMounted = ensureMounted;
  const fieldErrors = () => form.querySelectorAll("[aria-invalid]").forEach((n) => { n.removeAttribute("aria-invalid"); n.removeAttribute("aria-describedby"); });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = { type, token: ensureMounted().getToken() || "none", website_hp: hp.value };
    if (type === "report_error") payload.slug = slug;
    for (const key of Object.keys(read)) payload[key] = read[key]();
    if (payload.text === "") delete payload.text;
    fieldErrors();
    submit.disabled = true;
    status.textContent = t("feedbackSending");
    let res;
    try {
      res = await feedbackApi.send(payload);
    } catch {
      res = null;
    }
    submit.disabled = false;
    if (res?.status === 204) {
      status.textContent = t("feedbackThanks");
      form.reset();
      ensureMounted().reset();
      onDone();
      return;
    }
    status.textContent = res?.status === 400 ? t("feedbackInvalid") : res?.status === 503 ? t("feedbackUnavailable") : t("feedbackError");
    if (res?.status === 400) {
      // If the server names the field ("Invalid name"), mark it; otherwise the generic message stays
      const info = await res.json().catch(() => null);
      const control = form.querySelector(`[name="${String(info?.error ?? "").match(/^Invalid (\w+)$/)?.[1]}"]`);
      if (control) { control.setAttribute("aria-invalid", "true"); control.setAttribute("aria-describedby", status.id); }
    }
    ensureMounted().reset();
  });
  return form;
}

/** «Report an error» of a concert card: button that opens a <dialog> (same pattern as Share, command="show-modal"). */
export function renderReportDialog({ id, slug, buttonLabel }) {
  const button = el("button", { type: "button", class: "report-error", command: "show-modal", commandfor: id, "aria-label": buttonLabel }, t("reportError"));
  const close = el("button", { type: "button", class: "share-close", command: "close", commandfor: id }, t("close"));
  const form = renderFeedbackForm({ type: "report_error", slug, idPrefix: id });
  const dialog = el("dialog", { id, class: "share-dialog report-dialog", "aria-labelledby": `${id}-titulo` },
    el("p", { id: `${id}-titulo`, class: "share-dialog-title" }, t("reportError")), form, close);
  // Mount Turnstile on open (invoker click or dialog toggle event)
  button.addEventListener("click", () => form.ensureMounted());
  dialog.addEventListener("toggle", () => form.ensureMounted());
  return { button, dialog };
}

/** /sugerir page body. */
export function paintSuggest(container) {
  const name = new URLSearchParams(location.search).get("name") ?? "";
  container.replaceChildren(el("div", { class: "prose" }, el("p", {}, t("suggestIntro"))), renderFeedbackForm({ type: "suggest_band", name: name.slice(0, 80) }));
}
