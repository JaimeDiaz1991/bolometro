// Background generator (BOLO-206): no network, fake transport.
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { FINAL_MODEL, generateBackgrounds } from "../plugins/rrss-autopiloto/fondos.mjs";

const env = { CLOUDFLARE_ACCOUNT_ID: "acc", CLOUDFLARE_API_TOKEN: "secret-token" };
const slide = (id) => ({ id, seed: 1, prompt: "poster" });
const outDir = () => mkdtempSync(join(tmpdir(), "fondos-"));
const ok = async () => Response.json({ result: { image: Buffer.from("jpg").toString("base64") } });

describe("generateBackgrounds", () => {
  it("dry run needs no network and no credentials", async () => {
    const transport = vi.fn();
    const plan = await generateBackgrounds({ slides: [slide("a")], outDir: outDir(), dryRun: true, env: {}, transport });
    expect(plan[0].neurons).toBe(230);
    expect(transport).not.toHaveBeenCalled();
  });

  it("posts a multipart request and saves image and metadata, without the token", async () => {
    const dir = outDir();
    const transport = vi.fn(ok);
    await generateBackgrounds({ slides: [slide("a")], outDir: dir, references: [Buffer.from("png")], env, transport });
    const [url, { body }] = transport.mock.calls[0];
    expect(url).toContain("/accounts/acc/ai/run/@cf/black-forest-labs/flux-2-klein-4b");
    expect(body.get("prompt")).toBe("poster");
    expect(body.get("input_image_0")).toBeInstanceOf(Blob);
    expect(readFileSync(join(dir, "a.jpg"), "utf8")).toBe("jpg");
    const meta = readFileSync(join(dir, "a.json"), "utf8");
    expect(JSON.parse(meta)).toMatchObject({ seed: 1, prompt: "poster" });
    expect(meta).not.toContain("secret-token");
  });

  it("stops before passing 9000 neurons a day, across runs", async () => {
    const options = { outDir: outDir(), model: FINAL_MODEL, env, transport: vi.fn(ok) };
    await generateBackgrounds({ ...options, slides: ["a", "b", "c", "d"].map(slide) });
    await expect(generateBackgrounds({ ...options, slides: ["e", "f", "g"].map(slide) })).rejects.toThrow("budget");
    expect(options.transport).toHaveBeenCalledTimes(6);
  });

  it("hides the token in API errors", async () => {
    const transport = async () => Response.json({ errors: ["bad secret-token"] }, { status: 401 });
    const error = await generateBackgrounds({ slides: [slide("a")], outDir: outDir(), env, transport }).catch((e) => e);
    expect(error.message).toContain("401");
    expect(error.message).not.toContain("secret-token");
  });
});
