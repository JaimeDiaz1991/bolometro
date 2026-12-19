// @vitest-environment happy-dom
// Sales calendar subscription (BOLO-186): links and city selector.
import { beforeAll, describe, expect, it } from "vitest";
import { initI18n } from "../web/src/i18n.js";
import { googleCalendarSubscribeUrl, salesFeedUrl } from "../web/src/shared/ical.js";
import { cityOptions, renderSalesSubscribe } from "../web/src/sales-subscribe.js";

beforeAll(async () => {
  await initI18n();
});

describe("subscription links", () => {
  it("webcal, https and Google cid", () => {
    expect(salesFeedUrl()).toBe("webcal://bolometro.agentes-lab.workers.dev/ical/entradas.ics");
    expect(salesFeedUrl({ city: "A Coru\u00f1a", https: true })).toContain("/ical/entradas.ics?city=A%20Coru%C3%B1a");
    expect(googleCalendarSubscribeUrl("webcal://x/y.ics?city=a")).toBe("https://calendar.google.com/calendar/u/0/r?cid=webcal%3A%2F%2Fx%2Fy.ics%3Fcity%3Da");
  });
  it("renders links and a labelled city selector that changes the URL", () => {
    const list = [{ city: "Malaga" }, { city: "Getafe", area: "Madrid" }, { city: "Madrid" }];
    expect(cityOptions(list)).toEqual(["Madrid", "Malaga"]);
    const box = renderSalesSubscribe(list);
    const [link, google] = box.querySelectorAll("a");
    expect(link.href).toMatch(/^webcal:\/\/.*\/ical\/entradas\.ics$/);
    expect(google.href).toContain("calendar.google.com");
    const select = box.querySelector("select");
    expect(box.querySelector(`label[for="${select.id}"]`)).toBeTruthy();
    select.value = "Malaga";
    select.dispatchEvent(new Event("change"));
    expect(link.href).toContain("?city=Malaga");
    expect(decodeURIComponent(google.href)).toContain("?city=Malaga");
    select.value = "";
    select.dispatchEvent(new Event("change"));
  });
});
