// CSP violation reports (BOLO-98): reduced to a minimal record with no personal data.
export const MAX_REPORT_BYTES = 8 * 1024;

const str = (v) => (typeof v === "string" ? v : "");

// Origin only (no path, query or hash); special values (inline, eval, data...) are kept
function origin(value) {
  const s = str(value);
  if (!s) return "";
  try {
    const u = new URL(s);
    return u.protocol === "https:" || u.protocol === "http:" ? u.origin : u.protocol.replace(":", "");
  } catch {
    return s.slice(0, 20).replace(/[^a-z-]/gi, "");
  }
}

// Origin + path, no query or hash
function originPath(value) {
  try {
    const u = new URL(str(value));
    return u.origin + u.pathname;
  } catch {
    return "";
  }
}

// Only the pathname of the document is kept
function pathOf(value) {
  try {
    return new URL(str(value)).pathname;
  } catch {
    return "";
  }
}

function one(r) {
  const legacy = r["effective-directive"] !== undefined || r["violated-directive"] !== undefined || r["document-uri"] !== undefined;
  const get = (a, b) => (legacy ? r[a] : r[b]);
  const out = {
    documentPath: pathOf(get("document-uri", "documentURL")),
    directive: str(get("effective-directive", "effectiveDirective") || get("violated-directive", "violatedDirective")).slice(0, 40),
    blocked: origin(get("blocked-uri", "blockedURL")),
    disposition: str(r.disposition).slice(0, 10),
    statusCode: Number.isInteger(get("status-code", "statusCode")) ? get("status-code", "statusCode") : null,
  };
  const src = originPath(get("source-file", "sourceFile"));
  if (src) out.sourceFile = src;
  return out;
}

// Accepts {"csp-report": {...}} (report-uri) and [{type, body}] (report-to)
export function normalizeReport(payload) {
  if (Array.isArray(payload)) return payload.filter((x) => x && typeof x.body === "object" && x.body).map((x) => one(x.body)).slice(0, 10);
  if (payload && typeof payload === "object" && payload["csp-report"] && typeof payload["csp-report"] === "object") return [one(payload["csp-report"])];
  return [];
}
