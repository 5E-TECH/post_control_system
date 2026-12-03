import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import axios from "axios";
import { api, LOGIN_URL } from ".";

/**
 * 2026-12-03 audit:
 *  - client-6: `user/telegram/signin` ning 401 javobi refresh + `/login` ga
 *    yo'naltirishga tushib, bot ichidagi "telefon + parol" formasi chiqmasdi.
 *  - client-8: sessiya tugaganda `/login` ga (ilovadan tashqariga) otardi,
 *    holbuki ilova `/admin/` ostida ishlaydi.
 */

const unauthorized = (url: string) =>
  Promise.reject({
    config: { url, headers: {} },
    response: { status: 401, data: { message: "Unauthorized" } },
    isAxiosError: true,
  });

describe("api interceptor", () => {
  const original = window.location;
  let href = "";

  beforeEach(() => {
    href = "";
    Object.defineProperty(window, "location", {
      configurable: true,
      value: {
        ...original,
        set href(v: string) {
          href = v;
        },
        get href() {
          return href;
        },
      },
    });
  });

  afterEach(() => {
    Object.defineProperty(window, "location", { configurable: true, value: original });
    vi.restoreAllMocks();
  });

  it("Telegram kirishining 401 javobi chaqiruvchiga qaytadi — refresh va yo'naltirish yo'q", async () => {
    const refresh = vi.spyOn(axios, "post");
    api.defaults.adapter = () => unauthorized("user/telegram/signin");
    await expect(api.post("user/telegram/signin", { data: "x" })).rejects.toMatchObject({
      response: { status: 401 },
    });
    expect(refresh).not.toHaveBeenCalled();
    expect(href).toBe("");
  });

  it("refresh muvaffaqiyatsiz bo'lsa ilova ichidagi kirish sahifasiga yuboradi", async () => {
    vi.spyOn(axios, "post").mockRejectedValue(new Error("refresh failed"));
    api.defaults.adapter = () => unauthorized("order");
    await expect(api.get("order")).rejects.toBeTruthy();
    expect(href).toBe(LOGIN_URL);
    expect(LOGIN_URL.endsWith("/login")).toBe(true);
    expect(LOGIN_URL).toBe(`${import.meta.env.BASE_URL}login`);
  });
});
