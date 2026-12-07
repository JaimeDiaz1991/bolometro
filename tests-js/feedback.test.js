import { describe, expect, it, vi } from "vitest";
import { deliverFeedback, validateFeedback, verifyTurnstile } from "../worker/feedback.js";

const suggest = { type: "suggest_band", name: "  Mi   Grupo ", url: "https://example.com/x", token: "t" };
const report = { type: "report_error", slug: "band-madrid-sala-2027-01-01", field: "date", text: "Fecha mal", token: "t" };

describe("validateFeedback", () => {
  it("acepta sugerencia y reporte, normalizando espacios", () => {
    expect(validateFeedback(suggest).value).toEqual({ type: "suggest_band", name: "Mi Grupo", url: "https://example.com/x" });
    expect(validateFeedback(report).ok).toBe(true);
    expect(validateFeedback({ ...report, text: undefined, website_hp: "" }).ok).toBe(true);
  });
  it.each([
    [null], [[]], [{ ...suggest, type: "x" }], [{ ...suggest, extra: 1 }], [{ ...suggest, website_hp: "bot" }],
    [{ ...suggest, token: "" }], [{ ...suggest, name: "" }], [{ ...suggest, name: "a".repeat(81) }],
    [{ ...suggest, name: "<b>" }], [{ ...suggest, url: "http://example.com" }], [{ ...suggest, url: "no" }],
    [{ ...suggest, name: 5 }], [{ ...report, slug: "Bad Slug" }], [{ ...report, field: "x" }],
    [{ ...report, text: "a".repeat(301) }], [{ ...report, text: "a>b" }],
  ])("rechaza %j", (body) => expect(validateFeedback(body).ok).toBe(false));
});

describe("verifyTurnstile", () => {
  const env = { TURNSTILE_SECRET: "s" };
  it("ok / denied / error", async () => {
    expect(await verifyTurnstile("t", env, async () => Response.json({ success: true }))).toBe("ok");
    expect(await verifyTurnstile("t", env, async () => Response.json({ success: false }))).toBe("denied");
    expect(await verifyTurnstile("t", env, async () => { throw new Error("x"); })).toBe("error");
  });
  it("does not send the IP", async () => {
    const f = vi.fn(async () => Response.json({ success: true }));
    await verifyTurnstile("t", env, f);
    expect(JSON.parse(f.mock.calls[0][1].body)).toEqual({ secret: "s", response: "t" });
  });
  it("sin secreto falla cerrado, salvo modo off", async () => {
    expect(await verifyTurnstile("t", {}, vi.fn())).toBe("unconfigured");
    expect(await verifyTurnstile("t", { TURNSTILE_MODE: "off" }, vi.fn())).toBe("ok");
  });
});

describe("deliverFeedback", () => {
  const value = validateFeedback(suggest).value;
  it("con webhook publica con etiqueta", async () => {
    const f = vi.fn(async () => new Response(null, { status: 200 }));
    expect(await deliverFeedback(value, { FEEDBACK_WEBHOOK_URL: "https://hook.test/x" }, f)).toBe(true);
    expect(JSON.parse(f.mock.calls[0][1].body).labels).toEqual(["feedback-usuario"]);
    expect(await deliverFeedback(value, { FEEDBACK_WEBHOOK_URL: "https://hook.test/x" }, async () => { throw new Error(); })).toBe(false);
  });
  it("envia la cabecera del token solo si hay FEEDBACK_WEBHOOK_TOKEN", async () => {
    const f = vi.fn(async () => new Response(null, { status: 200 }));
    await deliverFeedback(value, { FEEDBACK_WEBHOOK_URL: "https://hook.test/x", FEEDBACK_WEBHOOK_TOKEN: "tok" }, f);
    expect(f.mock.calls[0][1].headers["X-Automation-Webhook-Token"]).toBe("tok");
    await deliverFeedback(value, { FEEDBACK_WEBHOOK_URL: "https://hook.test/x" }, f);
    expect(f.mock.calls[1][1].headers["X-Automation-Webhook-Token"]).toBeUndefined();
  });
  it("sin webhook valido falla y solo registra el tipo", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    expect(await deliverFeedback(value, {}, vi.fn())).toBe(false);
    expect(await deliverFeedback(value, { FEEDBACK_WEBHOOK_URL: "http://x.test" }, vi.fn())).toBe(false);
    expect(log.mock.calls[0][0]).not.toContain("Mi Grupo");
    log.mockRestore();
  });
});
