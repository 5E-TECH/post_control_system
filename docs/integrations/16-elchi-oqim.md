# Rizo ↔ Elchi — ishlab turgan oqim

> Sana: 2026-12-08 · Til: O'zbek · Holat: **ishlab turgan kod hujjati** (reja emas).
> [`05-elchi.md`](05-elchi.md) — implementatsiyadan oldingi reja. Bu hujjat esa
> hozir kodda qanday ishlashini va ma'lum muammolarni yozadi.
> Kod: `server/src/api/elchi-cargo/`.

---

## 1. Model (30 soniyada)

- Elchi Rizoda **virtual kuryer**: `users.external_provider = 'elchi'`, sozlamada
  `elchi_courier_user_id`.
- Operator pochtani shu kuryerga jo'natsa, har bir buyurtma Elchi'da posilka
  bo'lib yaratiladi (Elchi **Partner API**, `X-Api-Key`).
- Jo'natish muvaffaqiyatli bo'lsa `order.control_owner = 'elchi'`. Shundan keyin
  buyurtma holatini **Elchi boshqaradi**: Rizo'da qo'lda sotish yoki bekor qilish
  yopiq (`assertControlAllowed`).
- Elchi holatni ikki yo'l bilan qaytaradi. Ikkalasi ham **bitta mantiq**ni
  ishlatadi (`ElchiWebhookService.applyStatusUpdate`):
  1. **webhook** — `POST /elchi/webhook`, HMAC-SHA256 imzo;
  2. **reconcile** — har 15 daqiqada ochiq posilkalarni Elchi'dan so'rash.
     Webhook yo'qolsa ham holat yetib keladi.

```
Rizo operator ──pochta──▶ sendPost ──▶ darvoza (tuman ruxsati)
                                         │
                                         ▼
                          ElchiShipmentService.createShipmentForOrder
                                         │  POST /partner/shipments (idempotent: external_order_id)
                                         ▼
                                  Elchi posilkasi
                                         │
            ┌────────────── webhook ─────┴───── reconcile (15 daq) ──────────────┐
            ▼                                                                     ▼
                     applyStatusUpdate → mapper → markXxxByElchi (order.service)
```

## 2. Sozlash (Integratsiyalar → Elchi → Sozlamalar)

| Narsa | Nima uchun |
|---|---|
| API manzili + kalit | Partner API. Sir hech qachon UI'ga qaytmaydi (`*_set` bayroqlari) |
| Webhook sekreti (+ oldingisi) | Imzo tekshiruvi; almashtirish paytida ikkalasi qabul qilinadi |
| Market akkaunti | `elchi_market_id` bo'lmasa posilka umuman yaratilmaydi |
| Vakil-kuryer | Tarifi Elchi market tarifiga **teng** bo'lishi shart ("Tayyorlik" tekshiradi) |
| Tuman moslamasi | `elchi_district_map`: Rizo tumani → Elchi tumani (SOATO bo'yicha) |
| Darvoza | Faqat `is_enabled = true` tumanlarga jo'natiladi; viloyat bo'yicha ham yoqiladi |
| **SOATO tekshiruvi** | Ikki tomon viloyat/tuman kodlari bir xilmi — §6 |

## 3. Jo'natish

1. `sendPost`: pochta kuryeri Elchi kuryeri bo'lsa, darvoza tekshiriladi. Ruxsatsiz
   tumandagi bitta buyurtma ham butun pochtani to'xtatadi (aniq ro'yxat bilan).
2. `createShipmentForOrder` har buyurtma uchun:
   - mijoz, manzil, summa, Elchi tuman id'si;
   - `external_order_id = order.id` — Elchi shu kalit bo'yicha **idempotent**
     (qayta yuborilsa mavjudini qaytaradi, yangi qiymatlarni qo'llamaydi).
3. Javob kelmasa yoki xato bo'lsa — **auto-retry** cron (har 2 daqiqa,
   ko'pi bilan 6 urinish). Operator "Qayta yuborish" ham qila oladi.
4. Muvaffaqiyatda: `elchi_shipment.elchi_shipment_id`, `order.control_owner='elchi'`.

## 4. Statuslar

Elchi status → Rizo amali (`utils/elchi-status.mapper.ts`):

| Elchi | Rizo amali | Izoh |
|---|---|---|
| `created`, `new`, `received` | — | faqat posilkada qayd |
| `on the road`, `waiting_customer` | — | faqat qayd |
| `waiting` | `markRolledBackByElchi` | ikki ma'noli: oldinga (oddiy) yoki **rollback** (sotuv bekor). Faqat bizda sotilgan bo'lsa qaytariladi |
| `sold`, `paid`, `partly_paid` | `markDeliveredByElchi` | kassaga pul tushadi |
| `cancelled` | `markCancelledByElchi` | |
| `cancelled (sent)`, `returned_to_market` | `markReturnedByElchi` | CANCELLED → **CANCELLED_SENT**: posilka qaytish yo'lida, skaner qabul qiladi |
| `closed` | oldingi statusga qarab | sotuvdan keyin — tegilmaydi (hisob yopildi); bekor qilingandan keyin — **qaytish** (`markReturnedByElchi`) |

**Tartib himoyasi.** Elchi webhooklari tartibni kafolatlamaydi.
- Hodisa vaqti (`occurred_at`) posilkadagi oxirgi o'zgarishdan eski bo'lsa,
  hodisa faqat jurnalda qoladi.
- Sotilgan posilkaga `waiting` (rollback) kelsa, pul kassadan chiqishidan oldin
  Elchi'dan joriy holat so'raladi. Faqat u ham `waiting` bo'lsa qo'llanadi;
  so'rov xato bersa webhook 500 qaytaradi va Elchi qayta yuboradi.
- Reconcile statusni Elchi'ning o'zidan olgani uchun qayta so'ramaydi.

**Invariant:** hech bir Elchi statusi Rizo buyurtmasini `CLOSED` qilmaydi. `CLOSED`
faqat Rizo skaneridan qo'yiladi (mapper modul yuklanishida tekshiradi).

### Pul maydonlari

`elchi_shipment` da Elchi'ning summalari snapshot sifatida saqlanadi:
`collected_from_customer_reported`, `elchi_fee_reported`, `extra_cost_reported`,
`cod_collected_reported`.

- Sotuv statuslarida (`sold`, `paid`, `partly_paid`) payload bo'yicha yoziladi:
  son — yoziladi, `null` — tozalanadi, maydon yo'q — tegilmaydi.
- **Sotuv bo'lmagan statuslarda** (`waiting`, `cancelled`, …) mijozdan yig'ilgan
  pul va Elchi tarifi **har doim NULL**. Elchi rollback webhookida sotuvdagi eski
  summani yuboradi; unga ishonilmaydi. Kuryer haqqi (`extra_cost`) saqlanadi.
- Reconcile bizdagi summani Elchi'dagi **kutilgan** qiymat bilan solishtiradi
  (sotuv bo'lmagan statusda kutilgani — null). Farq bo'lsa, status o'zgarmagan
  bo'lsa ham qayta qo'llaydi.

## 5. Reconcile (`elchi-reconcile.service.ts`)

- Har 15 daqiqada, bir tikda 300 tagacha posilka, `last_synced_at ASC NULLS
  FIRST` (aylanish kafolati). Faqat `control_owner = 'elchi'` buyurtmalar.
- Holatlar `POST /partner/shipments/status` orqali 100 tadan bitta so'rovda
  olinadi. Batch ishlamasa — eski yo'l: bittalab `GET`, tikda 40 tagacha.
- So'ralmaydigan (terminal) Elchi statuslari: `paid`, `cancelled (sent)`,
  `returned_to_market`, `closed`.
- `sold`, `partly_paid` va **`cancelled`** ataylab terminal emas: keyin `paid`
  (pul) yoki `closed` (marketga qaytdi) kelishi kutiladi.
- Sotilgan posilkada pul tekshiruvi (tarif, narx) — nomuvofiqlik `mismatch_at`
  ga yoziladi va admin panelda ko'rinadi.

## 6. SOATO va tuman moslamasi

- Ikkala tizim kodlarni rasmiy SOATO'dan olgan: tuman kodi viloyat kodi bilan
  boshlanadi (`1708` → `1708204`).
- "SOATO bo'yicha moslash" (`syncDistricts`) qoidalari:
  - `is_enabled` hech qachon o'zgartirilmaydi; qo'lda moslamalarga tegilmaydi;
  - kod bir xil, lekin viloyat boshqa bo'lsa — moslanmaydi;
  - kodi yo'qolgan avtomatik moslama bekor qilinadi (darvoza yopiladi);
  - Elchi bo'sh ro'yxat qaytarsa yoki ko'p moslama birdan yo'qolsa — hech narsa
    saqlanmaydi.
- Darvoza: avtomatik moslama yaratilgandan keyin Rizo'da tuman kodi o'zgargan
  bo'lsa, o'sha tumanga jo'natish to'xtaydi.
- **SOATO tekshiruvi** kartasi (`GET elchi/soato-check`) farqlarni ko'rsatadi:
  - yo'q kodlar;
  - dublikatlar;
  - boshqa viloyatdagi kodlar;
  - noto'g'ri prefiks;
  - eskirgan moslamalar.

## 7. Boshqaruvni qaytarib olish

`reclaimControl` — operator Elchi'dagi buyurtmani Rizo boshqaruviga qaytaradi:
Elchi posilkasi bekor qilinadi va `control_owner = null` bo'ladi.

Shundan keyin:
- Elchi'dan kelgan holat (masalan o'z bekorining aks-sadosi `cancelled`)
  posilkada **qayd etiladi**, lekin buyurtmaga **qo'llanmaydi**;
- reconcile bu posilkani so'ramaydi (faqat `control_owner = 'elchi'`).

## 8. Ma'lum muammolar va holati

Rizo tomoni:

| # | Muammo (foydalanuvchi ko'zi bilan) | Holat |
|---|---|---|
| 1 | Elchi bekor qilib marketga qaytargan posilka Rizoda CANCELLED da qotib qolardi va skanerdan o'tmasdi | ✅ shu hujjat bilan birga tuzatildi (`cancelled` terminal emas, `closed` → qaytish) |
| 2 | Kechikib kelgan `waiting` webhooki sotilgan buyurtmani orqaga qaytarishi mumkin | ✅ tuzatildi: eskirgan hodisa qo'llanmaydi, rollback Elchi'dan tasdiqlanadi |
| 3 | Boshqaruv qaytarib olingandan keyin Elchi'ning `cancelled` xabari buyurtmani bekor qiladi | ✅ tuzatildi: boshqaruv Rizo'da bo'lsa Elchi amali qo'llanmaydi |
| 4 | Pochtani Elchi kuryeridan boshqasiga (yoki aksincha) o'tkazish himoyasiz | ✅ #1139: Elchi'ga o'tkazish yopiq; Elchi'dan — faqat Elchi boshqaruvida buyurtma qolmaganda; auto-retry pochta kuryerini tekshiradi |
| 5 | Jo'natishda Elchi'ga tumanning geografik viloyati yuboriladi (xizmat viloyati emas) | ✅ #1139: `region_id` yuborilmaydi, Elchi tumandan aniqlaydi |
| 6 | Rollbackdan keyin eski summa qolib, soxta qarz ko'rsatardi | ✅ shu hujjat bilan birga tuzatildi |
| 7 | Reconcile 15 daqiqada faqat 40 ta posilkani tekshiradi | ✅ batch so'rov: tikda 300 ta (3 so'rov) |
| 8 | Admin "yetkazilgan" filtri `paid`/`partly_paid` ni ko'rmaydi | ✅ tuzatildi |
| — | SOATO kodlari jimgina ajralib ketishi | ✅ SOATO tekshiruvi + himoyalar |

Elchi tomoni (Elchi jamoasi bilan kelishiladi):
- Rollback webhooki eski pul summalarini yuboradi (Rizo endi ularga ishonmaydi).
- Hamkor geo-ro'yxatlarida o'chirilgan viloyat/tumanlar ham qaytadi.
- Webhook bizdan 4xx olsa hodisa butunlay tashlab yuboriladi. Shuning uchun
  reconcile majburiy.
- Webhooklar tartibi kafolatlanmagan.
