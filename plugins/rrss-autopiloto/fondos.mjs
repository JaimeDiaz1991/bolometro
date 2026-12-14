// Text-free backgrounds from Cloudflare Workers AI, with a daily neuron budget. See CONTRATOS.md.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

export const DRAFT_MODEL = "@cf/black-forest-labs/flux-2-klein-4b";
export const FINAL_MODEL = "@cf/black-forest-labs/flux-2-klein-9b";
// Estimated neurons per 1080x1350 image.
export const NEURONS = { [DRAFT_MODEL]: 230, [FINAL_MODEL]: 1450 };
export const DAILY_LIMIT = 9000;
const SIZE = { width: 1088, height: 1360 };

export async function generateBackgrounds({
  slides, outDir, model = DRAFT_MODEL, references = [], dryRun = false,
  transport = fetch, env = process.env, now = () => new Date(),
}) {
  const neurons = NEURONS[model];
  if (!neurons) throw new Error(`Unknown model: ${model}`);
  if (references.length > 4) throw new Error("At most 4 reference images");
  for (const { id } of slides) if (!/^[\w-]+$/.test(id)) throw new Error(`Invalid slide id: ${id}`);
  const plan = slides.map(({ id, prompt, seed }) => ({ id, prompt, seed, model, neurons, ...SIZE }));
  if (dryRun) return plan;

  const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token } = env;
  if (!account || !token) throw new Error("Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN (or use --dry-run)");
  const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(account)}/ai/run/${model}`;
  mkdirSync(outDir, { recursive: true });
  const ledgerFile = join(outDir, "neuronas.json");

  for (const item of plan) {
    const date = now().toISOString();
    const day = date.slice(0, 10); // the free allowance resets at 00:00 UTC
    const ledger = existsSync(ledgerFile) ? JSON.parse(readFileSync(ledgerFile, "utf8")) : {};
    const used = ledger[day] ?? 0;
    if (used + neurons > DAILY_LIMIT) {
      throw new Error(`Daily neuron budget reached: ${used} used, ${neurons} needed, limit ${DAILY_LIMIT}`);
    }
    // Recorded before the call: a failed request may still be billed.
    writeFileSync(ledgerFile, JSON.stringify({ ...ledger, [day]: used + neurons }, null, 2));

    const form = new FormData();
    for (const key of ["prompt", "width", "height", "seed"]) form.append(key, String(item[key]));
    references.forEach((png, i) => form.append(`input_image_${i}`, new Blob([png], { type: "image/png" }), `ref-${i}.png`));
    let image;
    try {
      const response = await transport(url, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form });
      const body = await response.json();
      image = body?.result?.image;
      if (!response.ok || !image) throw new Error(`HTTP ${response.status} ${JSON.stringify(body?.errors ?? [])}`);
    } catch (error) {
      // No `cause`: the original error could carry the request headers.
      // oxlint-disable-next-line preserve-caught-error
      throw new Error(`Workers AI failed for ${item.id}: ${String(error.message).replaceAll(token, "***")}`);
    }
    const bytes = Buffer.from(image, "base64");
    for (const ext of ["jpg", "png"]) rmSync(join(outDir, `${item.id}.${ext}`), { force: true });
    writeFileSync(join(outDir, `${item.id}.${bytes[0] === 0x89 ? "png" : "jpg"}`), bytes);
    writeFileSync(join(outDir, `${item.id}.json`), JSON.stringify({ ...item, date }, null, 2));
  }
  return plan;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({
    options: { prompts: { type: "string" }, out: { type: "string" }, final: { type: "boolean" }, "dry-run": { type: "boolean" } },
  });
  if (!values.prompts || !values.out) throw new Error("Usage: fondos.mjs --prompts file.json --out dir [--final] [--dry-run]");
  const { slides } = JSON.parse(readFileSync(values.prompts, "utf8"));
  const plan = await generateBackgrounds({
    slides, outDir: values.out, model: values.final ? FINAL_MODEL : DRAFT_MODEL, dryRun: values["dry-run"],
  });
  console.log(JSON.stringify(plan, null, 2));
}
