// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { feedbackApi, paintSuggest, renderFeedbackForm, renderReportDialog } from "../web/src/feedback-form.js";
import * as turnstile from "../web/src/turnstile.js";
import { setLanguage } from "../web/src/i18n.js";
import { parseRoute } from "../web/src/router.js";

const flush = () => new Promise((r) => setTimeout(r, 0));
const submit = (form) => form.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));

beforeEach(() => {
  setLanguage("es", { storage: null });
  document.body.innerHTML = "";
});

describe("feedback form", () => {
  it("sends the suggestion payload and says thanks", async () => {
    const send = vi.spyOn(feedbackApi, "send").mockResolvedValue({ status: 204 });
    const onDone = vi.fn();
    const form = renderFeedbackForm({ type: "suggest_band", onDone });
    document.body.append(form);
    form.querySelector("[name=name]").value = "Grupo";
    form.querySelector("[name=url]").value = "https://example.com";
    submit(form);
    await flush();
    expect(send).toHaveBeenCalledWith({ type: "suggest_band", token: "none", website_hp: "", name: "Grupo", url: "https://example.com" });
    expect(form.querySelector("[role=status]").textContent).toContain("Gracias");
    expect(onDone).toHaveBeenCalled();
  });
  it("el reporte lleva el slug y el campo; muestra errores", async () => {
    const send = vi.spyOn(feedbackApi, "send").mockResolvedValue({ status: 503 });
    const form = renderFeedbackForm({ type: "report_error", slug: "a-b" });
    document.body.append(form);
    form.querySelector("[name=field]").value = "price";
    submit(form);
    await flush();
    expect(send.mock.calls.at(-1)[0]).toMatchObject({ type: "report_error", slug: "a-b", field: "price" });
    expect(send.mock.calls.at(-1)[0]).not.toHaveProperty("text");
    expect(form.querySelector("[role=status]").textContent).toContain("no está disponible");
    expect(form.querySelector("[role=status]").textContent).not.toContain("Inténtalo más tarde");
    send.mockRejectedValue(new Error("red"));
    submit(form);
    await flush();
    expect(form.querySelector("[role=status]").textContent).toContain("No se ha podido");
  });
  it("no monta Turnstile al pintar tarjetas; una vez al abrir", () => {
    const mount = vi.spyOn(turnstile, "mountTurnstile");
    const items = Array.from({ length: 5 }, (_, i) => renderReportDialog({ id: `c${i}-reportar`, slug: "a-b", buttonLabel: "x" }));
    expect(mount).not.toHaveBeenCalled();
    items[0].button.click();
    items[0].dialog.dispatchEvent(new Event("toggle"));
    expect(mount).toHaveBeenCalledTimes(1);
  });
  it("400 con campo marca aria-invalid; honeypot en contenedor aria-hidden", async () => {
    vi.spyOn(feedbackApi, "send").mockResolvedValue({ status: 400, json: async () => ({ error: "Invalid url" }) });
    const form = renderFeedbackForm({ type: "suggest_band" });
    document.body.append(form);
    expect(form.querySelector(".feedback-hp").getAttribute("aria-hidden")).toBe("true");
    submit(form);
    await flush();
    expect(form.querySelector("[name=url]").getAttribute("aria-invalid")).toBe("true");
    expect(form.querySelector("[name=url]").getAttribute("aria-describedby")).toBe(form.querySelector("[role=status]").id);
  });
  it("the dialog opens from a button con command=show-modal", () => {
    const { button, dialog } = renderReportDialog({ id: "x-reportar", slug: "a-b", buttonLabel: "Reportar error de A" });
    expect(button.getAttribute("command")).toBe("show-modal");
    expect(button.getAttribute("commandfor")).toBe(dialog.id);
    expect(dialog.querySelector("form")).not.toBeNull();
  });
  it("/sugerir precarga el nombre y es una ruta", () => {
    expect(parseRoute("/sugerir")).toEqual({ name: "suggest" });
    expect(parseRoute("/en/sugerir")).toEqual({ name: "suggest" });
    history.replaceState(null, "", "/sugerir?name=Foo");
    const box = document.createElement("div");
    paintSuggest(box);
    expect(box.querySelector("[name=name]").value).toBe("Foo");
  });
});
