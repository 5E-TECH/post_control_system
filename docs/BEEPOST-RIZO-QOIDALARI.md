# Beepost va Rizo — bitta kod, ikki loyiha

Ega qarori (2026-12-09). Bu repo ikki loyihaga xizmat qiladi:

| | Beepost | Rizo |
|---|---|---|
| Frontend | `client/` — eski dizayn | `client-rizo/` — yangi «Okean» dizayn |
| Backend | `server/` — **umumiy** | `server/` — **umumiy** |
| Server | Beepost prod (`deploy.yml`, `main` ga push) | alohida server (`deploy-rizo.yml`, qo'lda) |
| Brend nomi | `BRAND_NAME` bo'sh → `BeePost` | `BRAND_NAME=Rizo` |

Bitta `dev`, bitta `main`. Loyiha uchun alohida branch (`dev-rizo` va h.k.)
**ochilmaydi**: backend ikki nusxaga bo'linib, tuzatishlar biridan
ikkinchisiga yetmay qoladi.

## 1. Umumiy funksiya

Ikkala loyihaga kerak bo'lgan yangi backend funksiyasi:

- server kodi — bitta;
- UI — **ikkala** klientda: `client/` da eski dizayn komponentlari bilan,
  `client-rizo/` da Okean komponentlari bilan;
- bitta PR'da kelgani ma'qul (API va ikkala ekran birga).

## 2. Faqat bitta loyihaga kerak bo'lgan o'zgarish — FLAG

Mijoz (masalan, Rizo) o'ziga xos qoida so'rasa va ikkinchi loyiha buni
xohlamasa, o'zgarish **flag orqasida** qo'shiladi.

### Qoidalar

1. **Sukut — Beepost'ning hozirgi xatti-harakati.** Flag sukut bo'yicha
   O'CHIQ. Kerakli serverda `.env` orqali yoqiladi. O'chiq flag bilan
   tizim aynan avvalgidek ishlashi shart.
2. **Flag funksiya nomi bilan ataladi, brend nomi bilan emas.**
   `FEATURE_PREPAID_DELIVERY=true` — to'g'ri. `IS_RIZO` — noto'g'ri:
   ertaga xuddi shu funksiyani Beepost ham xohlashi mumkin.
3. **`BRAND_NAME` faqat ko'rinadigan nom uchun.** Kodda
   `if (BRAND_NAME === 'Rizo')` kabi xatti-harakat tarmog'i **taqiqlanadi** —
   buning uchun flag ochiladi. Yagona istisno — nom bilan birga ko'rinadigan
   brend belgisi: chekdagi logotip `BRAND_MARK` (`server/src/config/brand.ts`)
   orqali tanlanadi (Rizo — «Marka bloki», boshqa — BeePost belgisi).
4. **Flag bitta joyda e'lon qilinadi:** `server/src/config/index.ts` da
   `flagEnv('FEATURE_…')` bilan, izohi bilan birga. Shuningdek
   `server/.env.example` da (bo'sh qiymat bilan) va pastdagi
   «Flaglar ro'yxati» jadvalida.
5. **Migratsiyalar faqat qo'shimcha.** Yangi ustun `NULL` yoki sukut qiymat
   bilan; mavjud ma'lumot o'zgarmaydi, ustun o'chirilmaydi yoki ma'nosi
   almashmaydi. Migratsiya Beepost bazasida ham ishlaydi — u yerda zararsiz
   bo'lishi kerak.
6. **Testlar ikkala holatni tekshiradi:** flag yoqiq va o'chiq. O'chiq
   holat testi «Beepost'da hech narsa o'zgarmadi» degan kafolat.
7. **UI ham flagga bo'ysunadi.** Faqat bitta loyihaning funksiyasi bo'lsa,
   UI faqat o'sha klientda bo'ladi. Server flag holatini klientga aytadi va
   klient flag o'chiq bo'lsa ekranni yashiradi.
8. **PR tavsifida yoziladi:** `Flag: FEATURE_… (sukut o'chiq) — kimda
   yoqiladi`.

### Flaglarni ko'rib chiqish

Har chorakda (yoki flaglar soni 5 dan oshsa):

- ikkala serverda ham yoqiq flag — doimiy qilinadi, flag olib tashlanadi;
- hech qayerda yoqilmagan flag — kodi bilan birga o'chiriladi.

### Flaglar ro'yxati

| Flag | Nima qiladi | Sukut | Qayerda yoqiq | Qo'shilgan |
|---|---|---|---|---|
| `FEATURE_EXPENSE_CATEGORIES` | Kassadan qo'lda chiqimda xarajat kategoriyasi majburiy (ro'yxatni superadmin «Sozlamalar → Xarajat kategoriyalari»da boshqaradi, standartlari qulflangan); moliyaviy tahlil va AI xarajat hisobotida chiqimlar kategoriya bo'yicha, kategoriyasiz eskilari — «Kategoriyasiz». UI faqat `client-rizo/` da. | o'chiq | Rizo | 2026-12-09 |
| `FEATURE_ELCHI_AUTO_REVERSAL` | Elchi o'z qarorini o'zgartirsa Rizo avtomatik qo'llaydi (Elchi'dan GET bilan tasdiqlab). Sotuv → bekor/qaytish: Rizo sotuvni qaytaradi, keyin bekor qiladi (qaytishda CANCELLED_SENT, skaner). Bekor (yoki `closed`) → waiting/sotuv: CANCELLED → WAITING. Posilka markazga qabul qilingan yoki qaytish yo'lida bo'lsa — faqat nomuvofiqlik. Sotuvdan keyingi `closed` — sotuv qaytarilmaydi, nomuvofiqlik. O'chiq: avvalgidek. UI yo'q. | o'chiq | Rizo | 2026-12-09 |
| `FEATURE_ELCHI_CANCEL_EXTRA_COST` | Elchi bekor/qaytishda yozgan qo'shimcha xarajatni sotuvchi to'laydi: sotuvchi kassasidan yechiladi, Elchi vakil-kuryeriga yoziladi. Keyin oshgan farq (keyingi status hodisasi yoki solishtiruv) ham — faqat farq, takror hodisa ikki marta yechmaydi. Status o'zgarmay kamaysa — nomuvofiqlik; orqaga qaytarishda xarajatni rollback amali qaytaradi. O'chiq: summa faqat qayd etiladi. UI yo'q. | o'chiq | Rizo | 2026-12-09 |
| `FEATURE_HIDE_AI_PRICING` | AI narxi, balansi va real xarajati hech bir foydalanuvchiga (superadmin ham) ko'rinmaydi: `ai-usage/*` va `ai-balance/*` marshrutlari 404, AI buyurtma javoblari (`order/ai-availability`, tahlil, yaratish) `balance`/`price` maydonlarisiz, Telegram bot so'm yozmaydi. Hisob-kitob mantig'i o'zgarmaydi. `client-rizo/` da «AI xarajat» bo'limi, «AI balans» sahifasi va market AI sozlamalari olib tashlangan. O'chiq: avvalgidek. | o'chiq | Rizo | 2026-12-11 |
| `FEATURE_FORCE_PASSWORD_CHANGE` | Parolni boshqa odam qo'ysa (admin xodim/market/kuryer yaratdi yoki parolini almashtirdi, market operator ochdi, bot vaqtinchalik parol berdi) — foydalanuvchi parol bilan birinchi kirishda yangi parol o'rnatmaguncha boshqa API 403 (`JwtGuard`). Telegram orqali (parolsiz) kirish cheklanmaydi; `.env` superadmini majburlanmaydi. UI faqat `client-rizo/` da. | o'chiq | Rizo | 2026-12-09 |

## 3. Qachon backendni ajratish kerak

Flaglar arzon, lekin to'planadi. Quyidagilardan biri bo'lsa, Rizo
backendini alohida repoga ajratish masalasi egaga qo'yiladi:

- bitta funksiya ichida flag tarmoqlari ko'payib, kodni o'qish qiyinlashdi;
- bir loyiha bazaning tuzilishini ikkinchisiga zid o'zgartirishni so'radi
  (masalan, boshqa pul hisoblash modeli);
- ikki loyihaning talablari bir-biriga doimiy to'sqinlik qila boshladi.

Ajratish — repo o'sha paytdagi holatdan tarixi bilan nusxalanadi. Undan
keyin umumiy tuzatishlar ikki joyga qo'lda olib o'tiladi.

## 4. Reliz

- **Beepost:** `dev` → `main` (ega qiladi). `deploy.yml` `client/` va
  `server/` ni Beepost serveriga chiqaradi. `client-rizo/` o'zgarishlari
  bu deploy'ni ishga tushirmaydi.
- **Rizo:** alohida deploy (`client-rizo/` + `server/`, `BRAND_NAME=Rizo`).
  U Beepost relizidan mustaqil, o'z vaqtida chiqariladi: Actions →
  «Rizo deploy (qo'lda)». Server o'rnatish va reliz tartibi:
  [`deploy/rizo/README.md`](../deploy/rizo/README.md).
