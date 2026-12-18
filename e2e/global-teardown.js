// BOLO-233: the e2e mount e2e/fixtures/data in worker/data-index.generated.js; leave the real index (data/) behind.
import { execFileSync } from "node:child_process";

export default function globalTeardown() {
  execFileSync(process.execPath, ["scripts/build-data-index.mjs"], { stdio: "inherit" });
}
