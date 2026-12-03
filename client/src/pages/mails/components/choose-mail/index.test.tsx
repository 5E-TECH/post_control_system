import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ChooseMail from "./index";

/**
 * Pochtalar tablari rolga qarab.
 *
 * ⚠️ Avval layout har bir xodimga `role="superadmin"` berardi: registrator
 * va logist «Qaytarish» tabini ko'rib, `RequireRole` (faqat superadmin/
 * admin) bloklagan sahifaga tushardi.
 */
const renderFor = (role: string) =>
  render(
    <MemoryRouter initialEntries={["/mails"]}>
      <ChooseMail role={role} />
    </MemoryRouter>,
  );

const hrefs = () =>
  screen.queryAllByRole("link").map((a) => a.getAttribute("href"));

describe("ChooseMail — rol bo'yicha tablar", () => {
  it.each(["superadmin", "admin"])(
    "%s «Qaytarish» tabini ko'radi",
    (role) => {
      renderFor(role);
      expect(hrefs()).toEqual([
        "/mails",
        "/mails/return-requests",
        "/mails/refused",
        "/mails/old",
      ]);
      // Yorliq tarjimadan (avval qotib yozilgan edi).
      expect(screen.getByText("Qaytarish")).toBeInTheDocument();
    },
  );

  it.each(["registrator", "logist"])(
    "%s «Qaytarish» tabini ko'rmaydi, qolgan uchtasi bor",
    (role) => {
      renderFor(role);
      expect(hrefs()).toEqual(["/mails", "/mails/refused", "/mails/old"]);
    },
  );

  it("kuryer o'z tablarini ko'radi", () => {
    renderFor("courier");
    expect(hrefs()).toEqual([
      "/courier-mails",
      "/courier-mails/refused",
      "/courier-mails/old",
    ]);
  });
});
