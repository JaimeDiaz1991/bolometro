// User feedback (BOLO-79): "Suggest a band" and "Report an error". No account; Turnstile as anti-spam.
export const TURNSTILE_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
export const REPORT_FIELDS = ["date", "venue", "price", "tickets", "cancelled"];
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const KEYS = { suggest_band: ["name", "url"], report_error: ["slug", "field", "text"] };

const clean = (s) => s.trim().replace(/\s+/g, " ");
const bad = (error) => ({ ok: false, error });

function isHttps(text) {
  try {
    const u = new URL(text);
    return u.protocol === "https:" && !u.username && !u.password;
  } catch {
    return false;
  }
}

/** body -> { ok: true, value, token } | { ok: false, error }. Rechaza claves desconocidas y `<`/`>`. */
export function validateFeedback(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return bad("Invalid body");
  const keys = KEYS[body.type];
  if (!keys) return bad("Invalid type");
  const allowed = new Set(["type", "token", "website_hp", ...keys]);
  if (Object.keys(body).some((k) => !allowed.has(k))) return bad("Unknown property");
  if (body.website_hp !== undefined && body.website_hp !== "") return { ok: false, error: "Rejected", honeypot: true };
  if (typeof body.token !== "string" || !body.token || body.token.length > 2048) return bad("Invalid token");
  const value = { type: body.type };
  for (const k of keys) {
    const raw = body[k];
    if (raw === undefined && k === "text") continue;
    if (typeof raw !== "string") return bad(`Invalid ${k}`);
    if (/[<>]/.test(raw)) return bad(`Invalid ${k}`);
    value[k] = clean(raw);
  }
  if (body.type === "suggest_band") {
    if (!value.name || value.name.length > 80) return bad("Invalid name");
    if (value.url.length > 300 || !isHttps(value.url)) return bad("Invalid url");
  } else {
    if (!value.slug || value.slug.length > 200 || !SLUG.test(value.slug)) return bad("Invalid slug");
    if (!REPORT_FIELDS.includes(value.field)) return bad("Invalid field");
    if (value.text !== undefined && value.text.length > 300) return bad("Invalid text");
  }
  return { ok: true, value, token: body.token };
}

/** -> "ok" | "denied" | "unconfigured" | "error". Fails closed without a secret (except TURNSTILE_MODE=off). The IP is not sent. */
export async function verifyTurnstile(token, env, fetchFn = fetch) {
  if (env?.TURNSTILE_MODE === "off") return "ok";
  if (!env?.TURNSTILE_SECRET) return "unconfigured";
  try {
    const res = await fetchFn(TURNSTILE_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ secret: env.TURNSTILE_SECRET, response: token }),
    });
    if (!res.ok) return "error";
    return (await res.json()).success === true ? "ok" : "denied";
  } catch {
    return "error";
  }
}

/** Sends the notice to the https webhook. No valid webhook -> false. */
export async function deliverFeedback(value, env, fetchFn = fetch) {
  const url = env?.FEEDBACK_WEBHOOK_URL;
  if (!url || !isHttps(url)) {
    // Without a valid target the notice would be lost: a failure (503 in the endpoint)
    console.log(JSON.stringify({ feedback: value.type, undelivered: "no-webhook" }));
    return false;
  }
  try {
    const res = await fetchFn(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        // Jira Automation authenticates incoming webhooks with this header (optional secret)
        ...(env.FEEDBACK_WEBHOOK_TOKEN ? { "X-Automation-Webhook-Token": env.FEEDBACK_WEBHOOK_TOKEN } : {}),
      },
      body: JSON.stringify({ labels: ["feedback-usuario"], ...value }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
