/**
 * BO'SH BAZANI NOLDAN KO'TARISH — yangi server uchun (masalan, Rizo).
 *
 * NEGA KERAK. Asosiy jadvallar tarixan `synchronize` bilan yaratilgan,
 * migratsiyalar esa MAVJUD bazani nazarda tutadi (birinchisi ham
 * `ALTER TABLE` bilan boshlanadi). Shuning uchun toza bazada
 * `npm run migration:run` yiqiladi.
 *
 * TARTIB (har biri muhim):
 *   1. `uuid-ossp` kengaytmasi va `order_number_seq` ketma-ketligi —
 *      entity'lar ularga tayanadi, `synchronize` ularni yaratmaydi.
 *   2. Sxema entity'lardan (`synchronize`) — kodning joriy holati.
 *   3. Viloyat va tumanlar — RASMIY SOATO tasnifidan (`data/sato-codes`:
 *      14 viloyat, 206 tuman/shahar), nomi va kodi BIRGA. Ilovaning
 *      `onModuleInit` dagi eski ro'yxati (`data/district`) ishlatilmaydi:
 *      unda kod yo'q, «Qo'llash» tugmasining moslashtiruvchisi esa
 *      «Baliqchi»ni «Baliqchi tumani» bilan ATAYIN moslamaydi — natijada
 *      191 tumanning 75 tasi SOATOsiz qolardi (Elchi va marketplace
 *      buyurtmalari SOATO bo'yicha tuman topadi). Baza bo'sh bo'lmagani
 *      uchun ilova o'z ro'yxatini keyin qo'shmaydi. AI buyurtma boti
 *      «tumani/shahri/viloyati» qo'shimchalarini o'zi olib tashlaydi.
 *   4. Barcha migratsiyalar. Ular sxema ustida idempotent ishlaydi va
 *      `synchronize` bermaydigan narsalarni qo'shadi: qisman (partial)
 *      unique indekslar, triggerlar, boshlang'ich ma'lumot (shtraf
 *      qoidalari, kassa kartasi va h.k.). ⚠️ SOATO migratsiyasi
 *      (`SoatoDistrictsBackfill`) yetishmayotgan 26 ta tumanni viloyat
 *      `sato_code` i bo'yicha qo'shadi — shuning uchun 3-qadam undan OLDIN.
 *
 * Superadmin va asosiy kassani bu skript YARATMAYDI: ilova birinchi
 * ishga tushganda `.env` dagi `SUPERADMIN_*` bilan o'zi yaratadi.
 *
 * XAVFSIZLIK: `public` sxemada bitta ham jadval bo'lsa — hech narsa
 * qilmaydi va chiqadi. Ishlayotgan bazaga tasodifan qo'llab bo'lmaydi.
 * Yarim yo'lda yiqilsa: bazani o'chirib, qayta yarating va qayta
 * ishga tushiring.
 *
 * Ishlatish (`server/` ichida, `.env` dagi `DB_URL` bo'sh bazaga qaraydi):
 *   npm run db:init-fresh
 */
import 'reflect-metadata';
import { DataSource } from 'typeorm';
import config from '../src/config';
import { satoRegions } from '../src/infrastructure/lib/data/sato-codes';
import { RegionEntity } from '../src/core/entity/region.entity';
import { DistrictEntity } from '../src/core/entity/district.entity';

async function main() {
  const ds = new DataSource({
    type: 'postgres',
    url: config.DB_URL,
    entities: [__dirname + '/../src/core/entity/*.entity{.ts,.js}'],
    migrations: [__dirname + '/../src/migrations/*{.ts,.js}'],
    migrationsTableName: 'typeorm_migrations',
    synchronize: false,
    logging: ['error', 'warn', 'migration'],
  });
  await ds.initialize();

  try {
    const [{ n }] = await ds.query(
      `SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public'`,
    );
    if (n > 0) {
      console.error(
        `✖ Bazada allaqachon ${n} ta jadval bor — bu skript faqat BO'SH baza uchun. Hech narsa o'zgartirilmadi.`,
      );
      process.exitCode = 1;
      return;
    }

    console.log('1/4 Kengaytma va ketma-ketlik...');
    await ds.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);
    await ds.query(`CREATE SEQUENCE IF NOT EXISTS order_number_seq`);

    console.log('2/4 Sxema (entity → synchronize)...');
    await ds.synchronize();

    console.log('3/4 Viloyat, tuman va SOATO kodlari...');
    const regionRepo = ds.getRepository(RegionEntity);
    const districtRepo = ds.getRepository(DistrictEntity);
    for (const r of satoRegions) {
      const region = await regionRepo.save(
        regionRepo.create({ name: r.name, sato_code: r.sato_code }),
      );
      await districtRepo.save(
        r.districts.map((d) =>
          districtRepo.create({
            name: d.name,
            sato_code: d.sato_code,
            region_id: region.id,
            assigned_region: region.id,
          }),
        ),
      );
    }

    console.log('4/4 Migratsiyalar...');
    const ran = await ds.runMigrations();

    const [stats] = await ds.query(`
      SELECT
        (SELECT count(*)::int FROM region) AS regions,
        (SELECT count(sato_code)::int FROM region) AS regions_soato,
        (SELECT count(*)::int FROM district) AS districts,
        (SELECT count(sato_code)::int FROM district) AS districts_soato,
        (SELECT count(*)::int FROM typeorm_migrations) AS migrations
    `);
    console.log(
      `✅ Tayyor. Migratsiyalar: ${ran.length} ta qo'llandi (jami ${stats.migrations}).`,
    );
    console.log(
      `   Viloyat: ${stats.regions} (SOATO: ${stats.regions_soato}), tuman: ${stats.districts} (SOATO: ${stats.districts_soato}).`,
    );
    if (
      stats.regions_soato !== stats.regions ||
      stats.districts_soato !== stats.districts
    ) {
      console.log(
        '⚠️ SOATO kodisiz yozuv bor — ilovada Sozlamalar → «SATO kodlari» dan tekshiring.',
      );
    }
    console.log(
      "Keyingi qadam: ilovani ishga tushiring — superadmin (.env SUPERADMIN_*) va asosiy kassa o'zi yaratiladi.",
    );
  } finally {
    await ds.destroy();
  }
}

main().catch((e) => {
  console.error('✖ Yiqildi:', e instanceof Error ? e.message : e);
  console.error(
    "  Bazani o'chirib, qayta yarating va skriptni qayta ishga tushiring.",
  );
  process.exit(1);
});
