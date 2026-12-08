# 17 — Rizo pochtasini Elchi'ga qop bilan topshirish (bitta skan)

> Sana: 2026-12-08 · Ega qarori: Rizo **barcha** pochtasini Elchi'ga topshiradi.
> Holat: Rizo tomoni — shu hujjat bilan birga kelgan PR. Elchi tomoni — 5-bo'limdagi ro'yxat (alohida Elchi sessiyasi bajaradi).

## 1. Oqim

1. Rizo operatori pochtani Elchi kuryeriga jo'natadi (oddiy «Kuryerga jo'natish»).
2. Rizo har bir buyurtmani Elchi'ga posilka qilib yuboradi (`POST /partner/shipments`). Har posilka bilan birga quyidagilar ketadi:
   - posilka yorlig'idagi QR (`label_token`);
   - pochta id'si (`batch_ref`);
   - **pochta QR'i** (`batch_label_token`);
   - pochtadagi posilka soni (`batch_size`).
3. Rizo **Elchi qop yorlig'ini** chop etadi. Yorliqda katta QR bor, uning ichida pochta tokeni yozilgan.
4. Pochta o'raladi va yorliq ustiga yopishtiriladi. Qop Elchi'ga olib boriladi.
5. Elchi operatori «Kiruvchi posilkalar» ekranida qop yorlig'ini **bir marta** skanerlaydi. Qopdagi barcha posilka `new` holatidan `received` ga o'tadi. Ekranda «12/12 keldi» ko'rinadi.
6. Keyin Elchi posilkalarni o'z kuryerlariga beradi. Oqim hozirgidek davom etadi: Elchi har bir o'zgarish haqida Rizo'ga webhook yuboradi, Rizo holat va pulni yangilaydi.

## 2. Hozir nima bor (2026-12-08 holati)

| Qism | Holat |
|---|---|
| Rizo qop maydonlarini yuboradi | ✅ bor: `elchi-shipment.service.ts`, `batch_label_token = post.qr_code_token` |
| Elchi qop QR'i bo'yicha qabul qiladi | ✅ Elchi `main` kodida bor: `POST /orders/external/receive-by-scan`, `GET /scan/:token` (tashqi qop), «N/M keldi» sonlari |
| Elchi qabul qilganda Rizo'ga `received` webhook | ✅ bor (`receiveNewOrders` orqali) |
| **Qopga yopishtiriladigan yorliq** | ❌ **yo'q edi.** Elchi'ga ketgan pochtaga chek umuman chiqmasdi. Kuryer chekidagi QR esa `post_<token>`, Elchi'ga esa `<token>` yuboriladi. Elchi tokenni aniq solishtiradi, shuning uchun bu chek Elchi'da topilmasdi → shu PR'da tuzatildi |
| **Elchi kunlik qabulni yopganda** (`409 ORDER_INTAKE_CLOSED`) | ❌ **xato edi.** Rizo har 2 daqiqada qayta urinib, 6 urinishni ~12 daqiqada tugatardi. Posilka Elchi'da hech qachon yaratilmay qolardi, ertalab qop skanida u chiqmasdi → shu PR'da tuzatildi |

## 3. Rizo tomonidagi o'zgarishlar (shu PR)

1. **Elchi qop yorlig'i.** Yorliqda quyidagilar bor:
   - katta QR (ichida prefikssiz pochta tokeni — Elchi'ga yuborilgan qiymatning aynan o'zi);
   - «ELCHI» sarlavhasi, viloyat, posilka soni, sana;
   - pochta raqami va tokenning oxirgi belgilari (QR o'qilmasa, qo'lda solishtirish uchun).

   Yorliq uch joyda chop etiladi:
   - pochta Elchi'ga jo'natilganda avtomatik (ikkala jo'natish yo'lida);
   - Elchi jo'natish holati oynasidagi «Qop yorlig'i» tugmasi bilan;
   - «Eski pochtalar» ro'yxatida qayta chop etish orqali (Elchi pochtasi uchun kuryer cheki o'rniga shu yorliq chiqadi).
2. **Qabul yopiq bo'lsa kutish.** Elchi `409 ORDER_INTAKE_CLOSED` qaytarsa, Rizo shunday ishlaydi:
   - urinish sanalmaydi (`send_attempts` oshmaydi);
   - `last_error` ga «Elchi bugungi qabulni yopgan — HH:MM dan keyin avtomatik yuboriladi» yoziladi;
   - `reopens_at` gacha Elchi'ga yangi posilka so'rovi yuborilmaydi: auto-retry ham, yangi jo'natish ham kutadi;
   - `reopens_at` o'tgach auto-retry o'zi yuboradi.

## 4. Relizdan oldin sozlash (ega / admin)

1. **Elchi vakil-kuryeri barcha viloyatda chiqishi kerak.** Kuryerda «Super kuryer» va «Barcha viloyatlar» belgilari yoqilgan bo'lishi shart (`is_super_courier = true`, `serves_all_regions = true`). Aks holda u faqat o'z viloyati pochtasida ko'rinadi.
2. **SOATO mosligi.** Integratsiyalar → Elchi → «SOATO tekshiruvi» (#1136) tugmasini bosing. Mos kelmagan tuman bo'lsa, o'sha tumandagi buyurtma tufayli **butun pochta** Elchi'ga jo'natilmaydi (darvoza «hammasi yoki hech biri»).
3. **Webhook.** Elchi adminida Rizo hamkori uchun webhook manzili o'rnatilgan bo'lishi kerak: `https://<rizo-server>/api/v1/elchi/webhook`. Secret Rizo sozlamasidagi bilan bir xil bo'lishi shart. Webhook bo'lmasa o'zgarishlar faqat reconcile orqali keladi (har 15 daqiqada).
4. **Printer.** Yorliq brauzerning chop etish oynasi orqali chiqadi. O'lchami 100×60 mm — kuryer cheki bilan bir xil printer va qog'oz. Brauzer yangi oynani to'ssa, holat oynasidagi «Qop yorlig'i» tugmasini bosing.

## 5. Elchi tomonida qilinadigan ishlar (Elchi sessiyasi uchun)

Muhimlik: **P0** — relizgacha shart, **P1** — tez orada, **P2** — keyinroq.

### 5.1 Relizgacha (P0)

1. **Rizo qop yorlig'ini skanerlashni sinab ko'rish (kod emas, tekshiruv).** Staging'da Rizo test pochtasini Elchi kuryeriga jo'nating. Keyin «Kiruvchi posilkalar» ekranida qop yorlig'ini skanerlang. Kutilgan natija:
   - pochtadagi hamma posilka `received` ga o'tadi;
   - ekranda «N/N keldi» chiqadi;
   - Rizo'ga `received` webhook keladi.

   Rizo tokeni 24 belgili kichik hex (`0-9a-f`), prefikssiz. Elchi gateway tokenni faqat `trim` qiladi, katta-kichik harfni o'zgartirmaydi. **Skaner kirillcha klaviatura tartibida yozsa** `a–f` harflari buziladi. Elchi frontendi tokenni normallashtiradimi — shuni tekshiring. Normallashtirmasa, Rizo'dagidek RU→EN almashtirish qo'shing.
2. **Bir marta yiqilgan posilka abadiy yaratilmay qoladi (audit E1).** `order.create` ichida bir marta xato bo'lsa, `external_order_id` idempotency kaliti `failed` holatida qotib qoladi (`reclaimFailed` yo'q). Shundan keyin shu posilkaning har qayta yuborilishi 502 oladi. Qop oqimida bu shunday ko'rinadi: posilka qopda jismonan bor, lekin Elchi tizimida yo'q — ekranda «11/12 keldi» chiqadi. Tuzatish: hamkor posilka yaratish kalitida xatodan keyin qayta urinishga ruxsat bering (`failed` → qayta egallash), xuddi `ORDER_INTAKE_CLOSED` kalitni band qilmagani kabi.
3. **Kunlik qabul chegarasi (qaror, kod emas).** Hamkor uchun `ORDER_INTAKE_CLOSED` yoqilgan bo'lsa, Rizo chegaradan keyin jo'natgan pochta posilkalari keyingi ish kuni ochilguncha Elchi'da yaratilmaydi. Rizo endi buni kutib, ochilgach o'zi yuboradi. Lekin qop shu orada Elchi'ga yetib borsa, skan hech narsa topmaydi. Qaror kerak: yo Rizo hamkori uchun chegara yo'q, yo Rizo pochtani chegaragacha topshiradi.

### 5.2 Tez orada (P1)

4. **Webhook dedup hodisani yo'qotadi (E7).** Bir xil status uchun kutayotgan qator bo'lsa, yangi hodisa tashlab yuboriladi. Masalan, `waiting → sold → waiting` (rollback) ketma-ketligida oxirgi `waiting` yo'qoladi. Tuzatish: dedup kalitiga hodisa tartibi yoki vaqti qo'shilsin, yoki faqat ketma-ket takror tashlansin.
5. **Hamkor 4xx qaytarsa hodisa darhol `permanently_failed` bo'ladi (E5).** Hujjatda «har qanday non-2xx qayta urinadi» deyilgan. Xatti-harakat va hujjat bir xil bo'lsin: yo 4xx ham qayta urinilsin (masalan 409/423/429), yo hujjat tuzatilsin.
6. **`/partner/districts` va `/partner/regions` o'chirilgan qatorlarni ham qaytaradi (E4).** Takroriy SOATO kodida Rizo o'chirilgan tumanga moslanib qolishi mumkin. Tuzatish: `is_deleted = false` filtri. Rizo tomonda himoya bor (#1136), lekin manba Elchi'da.
7. **Bekor qilish kaliti ham qotib qoladi (E2).** Birinchi bekor qilish urinishi 400 olsa, keyin posilkani bekor qilib bo'lmaydi. Rollbackdan keyin esa yolg'on 200 qaytadi. Tuzatish: E1 bilan bir xil.

### 5.3 Keyinroq (P2)

8. **Rollback webhookida eski pul maydonlari (E3).** Sotuv qaytarilganda (`waiting`) `collected_from_customer`, `elchi_fee` va `market_amount` eski qiymatda keladi. Rizo buni o'zi tozalaydi (#1137), lekin to'g'ri manba — `null` yuborish.
9. **Qisman sotuvdan qolgan mol hamkorga bildirilmaydi (E6).** Bola buyurtmada `external_id` yo'q, shuning uchun Rizo qaytgan qism haqida bilmaydi.
10. **Qopdan keyin yaratilgan posilka (taklif).** Qop skanerlangandan keyin shu `batch_label_token` bilan yangi posilka yaratilsa (Rizo qayta urinishi kech yetgan bo'lsa), u `new` da qoladi. Operator qopni qayta skanerlashi kerak bo'ladi. Taklif: «chala keldi» ro'yxatida buni alohida ko'rsatish.

## 6. Sinov ssenariysi (staging)

1. Rizo: 3 buyurtmali pochtani Elchi kuryeriga jo'nating → qop yorlig'i chiqadi, holat oynasida «3/3 yuborildi».
2. Elchi: «Kiruvchi posilkalar» → qop QR'ini skanerlang → «3/3 keldi», 3 ta posilka `received`.
3. Rizo: buyurtmalar «Yo'lda»da qoladi. Elchi kuryeriga berilgach «Kutilmoqda»ga o'tadi.
4. Qabul yopiq holat: Elchi'da chegarani yoping, Rizo'dan pochta jo'nating. Kutilgan natija:
   - holat oynasida «Elchi bugungi qabulni yopgan — … dan keyin avtomatik yuboriladi»;
   - urinishlar soni oshmaydi;
   - ochilgach posilkalar o'zi yaratiladi.
