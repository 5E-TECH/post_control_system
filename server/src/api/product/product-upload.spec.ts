import { Roles } from 'src/common/enums';
import { JwtPayload } from 'src/common/utils/types/user.type';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { OrderService } from '../order/order.service';
import { OrderController } from '../order/order.controller';
import { JwtGuard } from 'src/common/guards/jwt-auth.guard';
import {
  PRODUCT_IMAGE_MAX_BYTES,
  productImageUpload,
} from './product.controller';

/**
 * 2026-12-03 audit:
 *  - security-8: mahsulot rasmi o'rniga istalgan fayl (HTML, katta fayl)
 *    qabul qilinardi va sayt manzilida berilardi.
 *  - security-7: `GET /order/qr-code/:token` tokensiz ochiq edi — QR'ni
 *    ko'rgan har kim mijoz ma'lumoti va maxfiy tariflarni olardi.
 */

const filter = (mimetype: string) =>
  new Promise<{ err: Error | null; ok: boolean }>((resolve) =>
    productImageUpload.fileFilter(
      {},
      { mimetype } as Express.Multer.File,
      (err, ok) => resolve({ err, ok }),
    ),
  );

describe('Mahsulot rasmi yuklash', () => {
  it.each(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])(
    '%s qabul qilinadi',
    async (m) => {
      await expect(filter(m)).resolves.toEqual({ err: null, ok: true });
    },
  );

  it.each([
    'text/html',
    'application/javascript',
    'image/svg+xml',
    'application/pdf',
  ])('%s rad etiladi', async (m) => {
    const r = await filter(m);
    expect(r.ok).toBe(false);
    expect(r.err?.message).toMatch(/Faqat rasm/);
  });

  it('hajm chegarasi bor (10 MB) va bitta fayl', () => {
    expect(productImageUpload.limits).toEqual({
      fileSize: PRODUCT_IMAGE_MAX_BYTES,
      files: 1,
    });
  });
});

describe('GET /order/qr-code/:token', () => {
  it('JwtGuard bilan himoyalangan', () => {
    const guards = Reflect.getMetadata(
      GUARDS_METADATA,
      OrderController.prototype.findByQR,
    );
    expect(guards).toContain(JwtGuard);
  });

  function makeSvc(order: Record<string, unknown>) {
    const svc = Object.create(OrderService.prototype) as OrderService;
    Object.assign(svc as unknown as Record<string, unknown>, {
      orderRepo: {
        findOne: jest.fn().mockResolvedValue(order),
        find: jest.fn().mockResolvedValue([order]),
      },
      userRepo: {
        findOne: jest
          .fn()
          .mockResolvedValue({ id: 'op-1', market_id: 'm-own' }),
      },
    });
    return svc;
  }
  const ORDER = {
    id: 'o-1',
    user_id: 'm-other',
    market_tariff: 30000,
    courier_tariff: 20000,
  };

  it.each([
    ['market', { id: 'm-own', role: Roles.MARKET }],
    ['operator', { id: 'op-1', role: Roles.OPERATOR }],
  ])("%s begona do'kon buyurtmasini ko'rmaydi", async (_n, user) => {
    await expect(
      makeSvc(ORDER).findByQrCode('t', user as JwtPayload),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("kuryer market tarifini, registrator ikkala tarifni ham ko'rmaydi", async () => {
    const courier = (await makeSvc(ORDER).findByQrCode('t', {
      id: 'c-1',
      role: Roles.COURIER,
    } as JwtPayload)) as { data: Record<string, unknown> };
    expect(courier.data.market_tariff).toBeUndefined();
    expect(courier.data.courier_tariff).toBe(20000);

    const reg = (await makeSvc(ORDER).findByQrCode('t', {
      id: 'r-1',
      role: Roles.REGISTRATOR,
    } as JwtPayload)) as { data: Record<string, unknown> };
    expect(reg.data.market_tariff).toBeUndefined();
    expect(reg.data.courier_tariff).toBeUndefined();
  });
});
