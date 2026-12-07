import { describe, expect, it } from "vitest";
import { createStorageNotice, NOTICE_KEY } from "../web/src/storage-notice.js";

const memory = () => {
  const data = new Map();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
};
const fail = () => { throw new Error("blocked"); };

describe("storage notice", () => {
  it("is remembered across instances", () => {
    const storage = memory();
    const first = createStorageNotice({ storage });
    expect(first.hasSeen()).toBe(false);
    first.markSeen();
    expect(storage.getItem(NOTICE_KEY)).toBe("1");
    expect(createStorageNotice({ storage }).hasSeen()).toBe(true);
  });

  it.each([
    ["missing", null],
    ["throwing", { getItem: fail, setItem: fail }],
  ])("falls back to memory when storage is %s", (_, storage) => {
    const notice = createStorageNotice({ storage });
    expect(notice.hasSeen()).toBe(false);
    notice.markSeen();
    expect(notice.hasSeen()).toBe(true);
  });
});
