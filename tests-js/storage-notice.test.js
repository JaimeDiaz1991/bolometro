import { describe, expect, it } from "vitest";
import { createStorageNotice, NOTICE_KEY } from "../web/src/storage-notice.js";

const memoryStorage = () => {
  const data = new Map();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
};

describe("storage notice", () => {
  it("is not seen at first and persists once marked", () => {
    const storage = memoryStorage();
    const notice = createStorageNotice({ storage });
    expect(notice.hasSeen()).toBe(false);
    notice.markSeen();
    expect(notice.hasSeen()).toBe(true);
    expect(storage.getItem(NOTICE_KEY)).toBe("1");
  });

  it("another instance with the same storage sees it (simulated reload)", () => {
    const storage = memoryStorage();
    createStorageNotice({ storage }).markSeen();
    expect(createStorageNotice({ storage }).hasSeen()).toBe(true);
  });

  it("falls back to memory when storage is null", () => {
    const notice = createStorageNotice({ storage: null });
    expect(notice.hasSeen()).toBe(false);
    notice.markSeen();
    expect(notice.hasSeen()).toBe(true);
  });

  it("does not throw when getItem or setItem throw, and keeps it in memory", () => {
    const boom = () => { throw new Error("denied"); };
    const notice = createStorageNotice({ storage: { getItem: boom, setItem: boom } });
    expect(notice.hasSeen()).toBe(false);
    expect(() => notice.markSeen()).not.toThrow();
    expect(notice.hasSeen()).toBe(true);
  });
});
