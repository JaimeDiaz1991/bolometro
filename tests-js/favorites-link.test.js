// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { fakeStorage, mountApp, unmountApp } from "./helpers/favorites-e2e.js";

let ctx;
afterEach(() => ctx && unmountApp(ctx));

describe("/favorites?g= in the real app", () => {
  it("offers the link, drops unknown bands, saves only on confirm and cleans the URL", async () => {
    const storage = fakeStorage();
    ctx = await mountApp({ path: "/favorites?g=uno,fantasma,dos", storage });
    const notice = ctx.listing.querySelector(".share-incoming");
    expect(notice.textContent).toContain("2 grupos");
    expect(storage.data.size).toBe(0);
    ctx.listing.querySelector(".share-add").click();
    expect(JSON.parse([...storage.data.values()][0]).bands.map((b) => b.id)).toEqual(["uno", "dos"]);
    expect(location.search).toBe("");
  });
});
