/**
 * Buyurtma tarkibini (mahsulotlar, narx, izoh, yetkazish turi) kim va
 * qachon tahrirlay oladi — server `OrderService.updateOrder` qoidasi bilan
 * AYNAN bir xil.
 *
 * - Admin, superadmin, registrator: yangi VA omborda turgan («qabul
 *   qilingan») buyurtma. Masalan Elchi'ga yetmay omborga qaytgan buyurtma
 *   — uning izohini qayta jo'natishdan oldin tuzatish kerak bo'ladi.
 * - Market va operator: faqat yangi buyurtma.
 * - Kuryer: hech qachon.
 * - Elchi boshqaruvidagi buyurtma: yopiq (o'zgarish Elchi'ga bormaydi).
 */
export const ORDER_STAFF_EDIT_ROLES: readonly string[] = [
  "superadmin",
  "admin",
  "registrator",
];

export function canEditOrderContents(args: {
  status?: string | null;
  role?: string | null;
  elchiLocked?: boolean;
}): boolean {
  const { status, role, elchiLocked } = args;
  if (elchiLocked || !role || role === "courier") return false;
  if (status === "new") return true;
  return status === "received" && ORDER_STAFF_EDIT_ROLES.includes(role);
}
